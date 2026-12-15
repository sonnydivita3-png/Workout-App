import { beforeEach, describe, expect, it } from 'vitest'
import { makeBackupV2, readBackup } from './backup'
import { normalizeExerciseKey } from './exercises'
import { estimate1RM, estimateCooperVo2max, getExerciseHistory, getExercisePR, getLastSetsBefore } from './history'
import { FIXTURE_48WK_ID as DEFAULT_PROGRAM_ID, FIXTURE_RECOMP_ID as RECOMP_PROGRAM_ID, fixture48wk, fixtureRecomp, legacyRecomp } from './fixtures/programs'
import { migrateSaved, seededPrograms, useStore, withLatestSeed } from './store'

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
      rir: 2,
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
      rir: 1.5,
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
    expect(prev[0]).toMatchObject({ weight_lb: 265, reps: 5, rir: 1.5 })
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
    s.logSet({ date: '2026-12-14', exerciseKey: 'incline_db_press', exerciseName: 'Incline DB press', setNumber: 1, weightLb: 65, reps: 8, rir: 2, completed: true })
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

describe('v4 -> v5: the 36-week Clean-Sheet program replaces the retired bundled programs', () => {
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
    expect(Object.keys(m.programs!).sort()).toEqual(['clean-sheet-36wk-2027', 'my-imported-plan'])
    expect(m.activeProgramId).toBe('clean-sheet-36wk-2027')
    expect(m.programs!['clean-sheet-36wk-2027'].status).toBe('active')
    expect(m.programs!['my-imported-plan'].status).toBe('archived')
    expect(m.workout_logs).toEqual(v4.workout_logs)
    expect(m.set_logs).toEqual(v4.set_logs)
    expect(m.weights).toEqual({ '2026-12-14': 219.8 })
    // Once on v5, a program the owner picks stays picked.
    const again = migrateSaved({ ...v4, programs: m.programs, activeProgramId: 'my-imported-plan' }, 5)
    expect(again.activeProgramId).toBe('my-imported-plan')
  })
})

describe('an updated bundled plan file replaces the saved copy', () => {
  it('swaps in the new plan, keeping status, adaptations and logs, and leaves an unchanged copy alone', () => {
    const seed = seededPrograms()['clean-sheet-36wk-2027']
    const swaps = [{ id: 's1', scope: 'future' as const, from_date: '2027-01-04', from_exercise_key: 'pendulum_squat', to_exercise_key: 'hack_squat', to_exercise_name: 'Hack squat', created_at: '' }]
    const old = { ...seed, seed_rev: 'older', version: 1, status: 'active' as const, adaptations: { exercise_swaps: swaps, day_shifts: [] }, start_date: '2026-12-21' }
    const out = withLatestSeed({ 'clean-sheet-36wk-2027': old, other: fixtureRecomp() })
    expect(out['clean-sheet-36wk-2027']).toMatchObject({ seed_rev: seed.seed_rev, start_date: '2026-12-14', version: 2, status: 'active' })
    expect(out['clean-sheet-36wk-2027'].adaptations.exercise_swaps).toEqual(swaps)
    expect(out.other.id).toBe(RECOMP_PROGRAM_ID)
    const same = { 'clean-sheet-36wk-2027': out['clean-sheet-36wk-2027'] }
    expect(withLatestSeed(same)).toBe(same)
  })
})
