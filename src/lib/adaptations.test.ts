import { beforeEach, describe, expect, it } from 'vitest'
import { getExerciseHistory } from './history'
import { blueprintToPlan, resolveExercisesForDay } from './importer'
import { dayOf, workoutOn } from './plan'
import { FIXTURE_48WK_ID as DEFAULT_PROGRAM_ID, fixture48wk } from './fixtures/programs'
import { useStore } from './store'

describe('mid-plan adaptability: exercise swaps, day shifts, deload sets, check-ins & benchmarks', () => {
  beforeEach(() => {
    const fresh = { [DEFAULT_PROGRAM_ID]: fixture48wk() }
    useStore.setState({
      programs: {
        [DEFAULT_PROGRAM_ID]: { ...fresh[DEFAULT_PROGRAM_ID], adaptations: { exercise_swaps: [], day_shifts: [] } },
      },
      activeProgramId: DEFAULT_PROGRAM_ID,
      workout_logs: {},
      set_logs: [],
      daily_checkins: {},
      benchmark_logs: [],
      weights: {},
    })
  })

  it('supports today-only exercise swaps without affecting future weeks or past logs', () => {
    const store = useStore.getState()
    // Log Week 1 Monday Trap-bar deadlift first.
    store.logSet({
      date: '2026-12-14',
      exerciseKey: 'trap_bar_deadlift',
      exerciseName: 'Trap-bar deadlift (high handles)',
      setNumber: 1,
      weightLb: 225,
      reps: 6,
      rir: 2,
      completed: true,
    })

    // Swap Trap-bar deadlift -> Belt squat on Week 2 Monday (today only).
    useStore.getState().swapExercise({
      date: '2026-12-21',
      scope: 'today',
      workoutKey: 'LA',
      fromExerciseKey: 'trap_bar_deadlift',
      toExerciseKey: 'belt_hack_leg_press',
      toExerciseName: 'Belt squat, hack squat, or 45-deg leg press',
      sets: 4,
    })

    const bp = useStore.getState().programs[DEFAULT_PROGRAM_ID]
    const plan = blueprintToPlan(bp)
    const baseEx = workoutOn(plan, 'LA', '2026-12-21')!.version.exercises

    // Week 2 Monday shows the swapped exercise.
    const wk2 = resolveExercisesForDay(baseEx, {
      date: '2026-12-21',
      workoutKey: 'LA',
      futureSwaps: bp.adaptations.exercise_swaps,
      adHocSwaps: useStore.getState().workout_logs['2026-12-21']?.ad_hoc_swaps,
    })
    expect(wk2[0].exercise_key).toBe('belt_hack_leg_press')
    expect(wk2[0].swapped?.scope).toBe('today')

    // Week 3 Monday still has the original Trap-bar deadlift.
    const wk3 = resolveExercisesForDay(baseEx, {
      date: '2026-12-28',
      workoutKey: 'LA',
      futureSwaps: bp.adaptations.exercise_swaps,
      adHocSwaps: useStore.getState().workout_logs['2026-12-28']?.ad_hoc_swaps,
    })
    expect(wk3[0].exercise_key).toBe('trap_bar_deadlift')
    expect(wk3[0].swapped).toBeUndefined()

    // Week 1 logged Trap-bar deadlift history is completely untouched.
    expect(getExerciseHistory(useStore.getState().set_logs, 'trap_bar_deadlift')).toHaveLength(1)
  })

  it('supports all-future-weeks exercise swaps without mutating prior dates or logged history', () => {
    useStore.getState().logSet({
      date: '2026-12-14',
      exerciseKey: 'trap_bar_deadlift',
      exerciseName: 'Trap-bar deadlift (high handles)',
      setNumber: 1,
      weightLb: 235,
      reps: 5,
      rir: 2,
      completed: true,
    })

    useStore.getState().swapExercise({
      date: '2026-12-28',
      scope: 'future',
      workoutKey: 'LA',
      fromExerciseKey: 'trap_bar_deadlift',
      toExerciseKey: 'romanian_deadlift',
      toExerciseName: 'Dumbbell or trap-bar Romanian deadlift (RDL)',
      sets: 4,
    })

    const bp = useStore.getState().programs[DEFAULT_PROGRAM_ID]
    const plan = blueprintToPlan(bp)
    const baseEx = workoutOn(plan, 'LA', '2026-12-14')!.version.exercises

    // Past date (Week 1) still shows original Trap-bar deadlift.
    const wk1 = resolveExercisesForDay(baseEx, { date: '2026-12-14', workoutKey: 'LA', futureSwaps: bp.adaptations.exercise_swaps })
    expect(wk1[0].exercise_key).toBe('trap_bar_deadlift')

    // Week 3 (swap start) and Week 4 both show Romanian deadlift.
    const wk3 = resolveExercisesForDay(baseEx, { date: '2026-12-28', workoutKey: 'LA', futureSwaps: bp.adaptations.exercise_swaps })
    const wk4 = resolveExercisesForDay(baseEx, { date: '2027-01-04', workoutKey: 'LA', futureSwaps: bp.adaptations.exercise_swaps })
    expect(wk3[0].exercise_key).toBe('romanian_deadlift')
    expect(wk3[0].swapped?.scope).toBe('future')
    expect(wk4[0].exercise_key).toBe('romanian_deadlift')

    // Deload week reduces sets to deload_sets (2).
    const deload = resolveExercisesForDay(baseEx, { date: '2027-01-18', workoutKey: 'LA', futureSwaps: bp.adaptations.exercise_swaps, isDeload: true })
    expect(deload[0].sets).toBe(2)

    // Prior logged set on Dec 14 remains intact.
    expect(getExerciseHistory(useStore.getState().set_logs, 'trap_bar_deadlift')[0].topWeight).toBe(235)
  })

  it('shifts/swaps scheduled days non-destructively and allows undoing shifts', () => {
    const bpBefore = useStore.getState().programs[DEFAULT_PROGRAM_ID]
    const planBefore = blueprintToPlan(bpBefore)
    const monBefore = dayOf(planBefore, '2026-12-21')!
    const tueBefore = dayOf(planBefore, '2026-12-22')!
    expect(monBefore.items[0].workout).toBe('LA')
    expect(tueBefore.items[0].workout).toBe('UA')

    // Swap Mon Dec 21 and Tue Dec 22.
    useStore.getState().shiftDay({ fromDate: '2026-12-21', toDate: '2026-12-22', mode: 'swap' })
    const bpAfter = useStore.getState().programs[DEFAULT_PROGRAM_ID]
    const planAfter = blueprintToPlan(bpAfter)
    expect(dayOf(planAfter, '2026-12-21')!.items[0].workout).toBe('UA')
    expect(dayOf(planAfter, '2026-12-22')!.items[0].workout).toBe('LA')

    // Undo the shift restores original schedule cleanly.
    const shiftId = bpAfter.adaptations.day_shifts[0].id
    useStore.getState().removeDayShift(shiftId)
    const planRestored = blueprintToPlan(useStore.getState().programs[DEFAULT_PROGRAM_ID])
    expect(dayOf(planRestored, '2026-12-21')!.items[0].workout).toBe('LA')
    expect(dayOf(planRestored, '2026-12-22')!.items[0].workout).toBe('UA')
  })

  it('tracks daily check-ins and benchmark logs independently of programs', () => {
    useStore.getState().upsertCheckin('2026-12-14', {
      weight_lb: 219.5,
      waist_in: 36.4,
      resting_hr_bpm: 55,
      back_pain: 1,
      shoulder_pain: 2,
      calories_eaten: 2630,
      optional_pm_completed: false,
    })
    useStore.getState().addBenchmark({
      date: '2026-12-17',
      type: 'bike_20min_watts',
      metric: 'Bike 20-min power test',
      value: 230,
      unit: 'watts',
      secondary: { avg_hr_bpm: 168 },
    })

    expect(useStore.getState().weights['2026-12-14']).toBe(219.5)
    expect(useStore.getState().daily_checkins['2026-12-14']).toMatchObject({
      waist_in: 36.4,
      resting_hr_bpm: 55,
      back_pain: 1,
      shoulder_pain: 2,
      calories_eaten: 2630,
    })
    expect(useStore.getState().benchmark_logs).toHaveLength(1)
    expect(useStore.getState().benchmark_logs[0]).toMatchObject({ value: 230, unit: 'watts' })
  })
})
