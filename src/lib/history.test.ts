import { beforeEach, describe, expect, it } from 'vitest'
import { makeBackupV2, readBackup } from './backup'
import { normalizeExerciseKey } from './exercises'
import { estimate1_5MileVo2max, estimate1RM, estimateCooperVo2max, formatMmSs, getExerciseHistory, getExercisePR, getLastSetsBefore, parseMmSs } from './history'
import { analyzeCardioTrends } from './progression'
import { FIXTURE_48WK_ID as DEFAULT_PROGRAM_ID, FIXTURE_RECOMP_ID as RECOMP_PROGRAM_ID, fixture48wk, fixtureRecomp, legacyRecomp } from './fixtures/programs'
import { DEFAULT_PROGRAM_ID as BUNDLED_ID, migrateSaved, seededPrograms, useStore, withLatestSeed } from './store'

describe('canonical exercise_key history, PRs, e1RM, and cross-program persistence', () => {
  beforeEach(() => {
    useStore.setState({
      programs: { [DEFAULT_PROGRAM_ID]: fixture48wk(), [RECOMP_PROGRAM_ID]: fixtureRecomp() },
      activeProgramId: DEFAULT_PROGRAM_ID,
      workout_logs: {},
      set_logs: [],
      daily_checkins: {},
      benchmark_logs: [],
      weights: {},
    })
  })

  it('maps equivalent exercise names across plans to the same canonical exercise_key', () => {
    expect(normalizeExerciseKey('Trap-bar deadlift')).toBe('trap_bar_deadlift')
    expect(normalizeExerciseKey('Trap-bar deadlift (high handles)')).toBe('trap_bar_deadlift')
    expect(normalizeExerciseKey('SS-1 · Machine or barbell hip thrust')).toBe('hip_thrust')
    expect(normalizeExerciseKey('Hip thrust')).toBe('hip_thrust')
    expect(normalizeExerciseKey('Rear-foot split squat')).toBe('rear_foot_elevated_split_squat')
    expect(normalizeExerciseKey('Rear-foot elevated split squat (DB)')).toBe('rear_foot_elevated_split_squat')
    expect(normalizeExerciseKey('Pull-up (assist if needed)')).toBe('pull_up_neutral')
    expect(normalizeExerciseKey('Pull-up (neutral grip; assisted or weighted as needed)')).toBe('pull_up_neutral')
  })

  it('computes Epley e1RM, PRs, and Cooper VO2max accurately', () => {
    expect(estimate1RM(225, 1)).toBe(225)
    expect(estimate1RM(225, 6)).toBe(270)
    expect(estimate1RM(0, 5)).toBeNull()
    expect(estimateCooperVo2max(1.55)).toBe(44.5)
    expect(estimateCooperVo2max(0.2)).toBeNull()
  })

  it('counts a set as done once it has both a weight and reps (there is no check box per set)', () => {
    useStore.setState({ set_logs: [] })
    const base = { date: '2026-12-22', exerciseKey: 'bench_press', exerciseName: 'Bench press', setNumber: 1 }
    useStore.getState().logSet({ ...base, weightLb: 225 })
    expect(useStore.getState().set_logs[0]).toMatchObject({ weight_lb: 225, completed: false })
    useStore.getState().logSet({ ...base, reps: 5 })
    expect(useStore.getState().set_logs[0]).toMatchObject({ weight_lb: 225, reps: 5, completed: true })
  })

  it('preserves set history, PRs, and e1RM across program switches and new plan imports', () => {
    const store = useStore.getState()
    // Log Trap-bar deadlift while on the 48-week Cut+VO2max+Spine program.
    store.logSet({
      date: '2026-12-14',
      exerciseKey: 'trap_bar_deadlift',
      exerciseName: 'Trap-bar deadlift (high handles)',
      setNumber: 1,
      weightLb: 245,
      reps: 5,
      completed: true,
    })

    // Switch to archived 50-week Recomp + VO2max program.
    useStore.getState().activateProgram(RECOMP_PROGRAM_ID)
    expect(useStore.getState().activeProgramId).toBe(RECOMP_PROGRAM_ID)
    expect(useStore.getState().programs[DEFAULT_PROGRAM_ID].status).toBe('archived')
    expect(useStore.getState().programs[RECOMP_PROGRAM_ID].status).toBe('active')

    // Log a heavier set on the 50-week program under the same canonical exercise_key.
    useStore.getState().logSet({
      date: '2026-12-21',
      exerciseKey: 'trap_bar_deadlift',
      exerciseName: 'Trap-bar deadlift',
      setNumber: 1,
      weightLb: 265,
      reps: 5,
      completed: true,
    })

    // Import and activate a brand-new custom JSON program — prior history MUST survive!
    const customPlan = {
      format: 'durata-plan',
      version: 1,
      id: 'spring-strength-2027',
      name: 'Spring Strength',
      start: '2027-01-04',
      end: '2027-01-10',
      phases: [],
      weeks: [{ number: 1, start: '2027-01-04' }],
      targets: {},
      workouts: {
        A: {
          name: 'Day A',
          versions: [{ label: 'All', start: '2027-01-04', end: '2027-01-10', exercises: [{ name: 'Trap-bar deadlift', prescription: '3 × 5', sets: 3 }] }],
        },
      },
      days: [{ date: '2027-01-04', items: [{ type: 'strength', title: 'Day A', workout: 'A' }] }],
    }
    const imp = useStore.getState().importProgram(customPlan, 'activate')
    expect(imp.ok).toBe(true)

    const sets = useStore.getState().set_logs
    const history = getExerciseHistory(sets, 'trap_bar_deadlift')
    expect(history).toHaveLength(2)
    expect(history.map((h) => h.date)).toEqual(['2026-12-21', '2026-12-14'])

    const pr = getExercisePR(sets, 'trap_bar_deadlift')
    expect(pr.bestWeight).toBe(265)
    expect(pr.bestE1rm).toBe(309.2)
    expect(pr.bestSet).toMatchObject({ weight_lb: 265, reps: 5, date: '2026-12-21' })

    const prev = getLastSetsBefore(sets, 'trap_bar_deadlift', '2027-01-04')
    expect(prev[0]).toMatchObject({ weight_lb: 265, reps: 5 })
    expect(prev[0].rir).toBeUndefined()
  })

  it('migrates legacy v3 durata-v2 state into the 4-layer v4 store without losing any logs or weights', () => {
    // A v3 save following the Recomp plan as an imported plan file (its logs resolve against that plan).
    const v3 = {
      plan: legacyRecomp,
      weights: { '2026-12-14': 220.4 },
      logs: {
        [`${RECOMP_PROGRAM_ID}|2026-12-14`]: {
          spine: true,
          note: 'Legacy session',
          finished: true,
          items: {
            0: {
              status: 'done',
              ex: {
                0: { done: true, sets: [{ lb: 185, reps: 6 }, { lb: 195, reps: 6 }] },
              },
            },
          },
        },
      },
      theme: 'light',
    }
    const migrated = migrateSaved(v3, 3)
    expect(migrated.daily_checkins?.['2026-12-14']?.weight_lb).toBe(220.4)
    expect(migrated.workout_logs?.['2026-12-14']).toMatchObject({
      program_id: RECOMP_PROGRAM_ID,
      note: 'Legacy session',
      finished: true,
      completed_routines: { 0: true },
    })
    expect(migrated.set_logs).toHaveLength(2)
    expect(migrated.set_logs![0]).toMatchObject({
      date: '2026-12-14',
      exercise_key: 'trap_bar_deadlift',
      weight_lb: 185,
      reps: 6,
      set_number: 1,
    })
    expect(migrated.theme).toBe('light')
  })

  it('round-trips a full 4-layer v2 backup cleanly', () => {
    const s = useStore.getState()
    s.logSet({ date: '2026-12-14', exerciseKey: 'incline_db_press', exerciseName: 'Incline DB press', setNumber: 1, weightLb: 65, reps: 8, completed: true })
    s.upsertCheckin('2026-12-14', { weight_lb: 219.8, waist_in: 36.2, resting_hr_bpm: 54, back_pain: 1, shoulder_pain: 2, calories_eaten: 2640, optional_pm_completed: true })
    s.addBenchmark({ date: '2026-12-19', type: 'cooper_12min', metric: 'Cooper 12-min run', value: 1.55, unit: 'miles', secondary: { est_vo2max: 44.5 } })

    const snap = useStore.getState()
    const raw = JSON.parse(JSON.stringify(makeBackupV2({
      exercises: snap.exercises,
      programs: snap.programs,
      activeProgramId: snap.activeProgramId,
      workout_logs: snap.workout_logs,
      set_logs: snap.set_logs,
      daily_checkins: snap.daily_checkins,
      benchmark_logs: snap.benchmark_logs,
    })))
    const parsed = readBackup(raw)
    expect('backup' in parsed && parsed.backup.version === 2).toBe(true)
    if (!('backup' in parsed) || parsed.backup.version !== 2) return
    expect(parsed.backup.set_logs).toHaveLength(1)
    expect(parsed.backup.daily_checkins['2026-12-14']).toMatchObject({ weight_lb: 219.8, back_pain: 1, shoulder_pain: 2, optional_pm_completed: true })
    expect(parsed.backup.benchmark_logs[0]).toMatchObject({ type: 'cooper_12min', value: 1.55 })
  })
})

describe('a new bundled program replaces the retired ones (v4/v5/v6 -> v7)', () => {
  it('drops the retired programs, activates the new one, and keeps every log, set and weigh-in', () => {
    const custom = { ...fixtureRecomp(), id: 'my-imported-plan', status: 'archived' as const }
    const v4 = {
      programs: { [DEFAULT_PROGRAM_ID]: fixture48wk(), [RECOMP_PROGRAM_ID]: fixtureRecomp(), 'my-imported-plan': custom },
      activeProgramId: DEFAULT_PROGRAM_ID,
      workout_logs: { '2026-12-14': { id: '2026-12-14', date: '2026-12-14', program_id: DEFAULT_PROGRAM_ID, status: 'completed', completed_routines: {}, items: {}, ad_hoc_swaps: {}, updated_at: '' } },
      set_logs: [{ id: 'x', workout_log_id: '2026-12-14', date: '2026-12-14', exercise_key: 'trap_bar_deadlift', exercise_name: 'Trap-bar deadlift', set_number: 1, weight_lb: 245, reps: 5, completed: true, logged_at: '' }],
      daily_checkins: { '2026-12-14': { date: '2026-12-14', weight_lb: 219.8, updated_at: '' } },
      benchmark_logs: [],
      theme: 'dark',
    }
    const m = migrateSaved(v4, 4)
    expect(Object.keys(m.programs!).sort()).toEqual(['my-imported-plan', BUNDLED_ID])
    expect(m.activeProgramId).toBe(BUNDLED_ID)
    expect(m.programs![BUNDLED_ID].status).toBe('active')
    expect(m.programs!['my-imported-plan'].status).toBe('archived')
    expect(m.workout_logs).toEqual(v4.workout_logs)
    expect(m.set_logs).toEqual(v4.set_logs)
    expect(m.weights).toEqual({ '2026-12-14': 219.8 })
        // A v5 save on the Clean-Sheet plan moves to the bundled plan; Clean-Sheet is dropped, its logs kept.
    const v5 = migrateSaved({ ...v4, programs: { 'clean-sheet-36wk-2027': { ...fixtureRecomp(), id: 'clean-sheet-36wk-2027', status: 'active' } }, activeProgramId: 'clean-sheet-36wk-2027' }, 5)
    expect(Object.keys(v5.programs!)).toEqual([BUNDLED_ID])
    expect(v5.activeProgramId).toBe(BUNDLED_ID)
    expect(v5.workout_logs).toEqual(v4.workout_logs)
    // A v6 save on the 12-week plan moves to the weekly plan; the 12-week plan is dropped, its logs and sets kept.
    const v6 = migrateSaved({ ...v4, programs: { 'recomp-strength-vo2-12wk-2027': { ...fixtureRecomp(), id: 'recomp-strength-vo2-12wk-2027', status: 'active' }, 'my-imported-plan': custom }, activeProgramId: 'recomp-strength-vo2-12wk-2027' }, 6)
    expect(Object.keys(v6.programs!).sort()).toEqual(['my-imported-plan', BUNDLED_ID])
    expect(v6.activeProgramId).toBe(BUNDLED_ID)
    expect(v6.workout_logs).toEqual(v4.workout_logs)
    expect(v6.set_logs).toEqual(v4.set_logs)
    const again = migrateSaved({ ...v4, programs: m.programs, activeProgramId: 'my-imported-plan' }, 7)
    expect(again.activeProgramId).toBe('my-imported-plan')
  })
})

describe('an updated bundled plan file replaces the saved copy', () => {
  it('swaps in the new plan, keeping status, adaptations and logs, and leaves an unchanged copy alone', () => {
    const seed = seededPrograms()[BUNDLED_ID]
    const swaps = [{ id: 's1', scope: 'future' as const, from_date: '2027-01-04', from_exercise_key: 'pendulum_squat', to_exercise_key: 'hack_squat', to_exercise_name: 'Hack squat', created_at: '' }]
    const old = { ...seed, seed_rev: 'older', version: 1, status: 'active' as const, adaptations: { exercise_swaps: swaps, day_shifts: [] }, start_date: '2026-12-28' }
    const out = withLatestSeed({ [BUNDLED_ID]: old, other: fixtureRecomp() })
    expect(out[BUNDLED_ID]).toMatchObject({ seed_rev: seed.seed_rev, start_date: '2026-12-19', version: 2, status: 'active' })
    expect(out[BUNDLED_ID].adaptations.exercise_swaps).toEqual(swaps)
    expect(out.other.id).toBe(RECOMP_PROGRAM_ID)
    const same = { [BUNDLED_ID]: out[BUNDLED_ID] }
    expect(withLatestSeed(same)).toBe(same)
  })
})

describe('timed tests: 1.5-mile run, 2,000 m row and Murph', () => {
  it('reads and writes m:ss times and estimates VO2max from the 1.5-mile time', () => {
    expect(parseMmSs('11:30')).toBe(690)
    expect(parseMmSs('7:05')).toBe(425)
    // A phone's number pad has no colon: a period or comma is the divider.
    expect(parseMmSs('7.52')).toBe(472)
    expect(parseMmSs('11,30')).toBe(690)
    expect(parseMmSs('8')).toBe(480)
    expect(parseMmSs('7.5')).toBeNull() // half-typed, not 7½ minutes
    expect(parseMmSs('11:75')).toBeNull()
    expect(parseMmSs('')).toBeNull()
    // Murph can take well over an hour.
    expect(parseMmSs('58.45')).toBe(3525)
    expect(parseMmSs('105.10')).toBe(6310)
    expect(parseMmSs('1000.00')).toBeNull()
    expect(formatMmSs(425)).toBe('7:05')
    expect(formatMmSs(6310)).toBe('105:10')
    expect(estimate1_5MileVo2max(690)).toBe(45.5) // 3.5 + 483 / 11.5
    expect(estimate1_5MileVo2max(120)).toBeNull()
  })

  it('saves a time from Today: marks the item done and records one benchmark for that day, replaced on edit', () => {
    useStore.setState({ workout_logs: {}, benchmark_logs: [] })
    const item = { title: '1.5-mile run test', type: 'run' as const, benchmark: 'run_1_5mi' as const }
    useStore.getState().recordTimeTrial('2026-12-19', 0, item, 690)
    useStore.getState().recordTimeTrial('2026-12-19', 0, item, 705)
    const s = useStore.getState()
    expect(s.benchmark_logs).toEqual([{ id: 'bm-2026-12-19-run_1_5mi', date: '2026-12-19', type: 'run_1_5mi', metric: '1.5-mile run', value: 705, unit: 's', secondary: { est_vo2max: 44.6 } }])
    expect(s.workout_logs['2026-12-19'].items[0]).toMatchObject({ status: 'done', minutes: 11.8 })
    useStore.getState().recordTimeTrial('2026-12-16', 0, { title: 'RowErg 2,000 m test', type: 'other', benchmark: 'row_2k' }, 472)
    expect(useStore.getState().benchmark_logs[1]).toEqual({ id: 'bm-2026-12-16-row_2k', date: '2026-12-16', type: 'row_2k', metric: '2,000 m row', value: 472, unit: 's' })
    // Murph is saved the same way, with no VO2max estimate.
    useStore.getState().recordTimeTrial('2026-12-26', 0, { title: 'Murph', type: 'other', benchmark: 'murph' }, 3525)
    expect(useStore.getState().benchmark_logs[0]).toEqual({ id: 'bm-2026-12-26-murph', date: '2026-12-26', type: 'murph', metric: 'Murph', value: 3525, unit: 's' })
    expect(useStore.getState().workout_logs['2026-12-26'].items[0]).toMatchObject({ status: 'done', minutes: 58.8 })
    // The 1.5-mile test feeds the VO2max trend.
    const trend = analyzeCardioTrends(useStore.getState().benchmark_logs, {}, {}, { asOfDate: '2026-12-20' })
    expect(trend.cooper.latest).toEqual({ date: '2026-12-19', miles: 1.5, seconds: 705, estVo2max: 44.6 })
  })
})
