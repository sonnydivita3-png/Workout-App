import { describe, expect, it } from 'vitest'
import cut48wkRaw from '../../data/durata-cut-vo2max-spine-48wk.json'
import { makeBackupV2, readBackup } from './backup'
import { buildCoachingSnapshot } from './coachingExport'
import { blueprintToPlan, importProgramJson } from './importer'
import { addDaysIso } from './plan'
import type { BenchmarkLog, DailyCheckin, SetLogEntry, WorkoutLog } from './schema'
import { useStore } from './store'

function loadSeeded() {
  const res = importProgramJson(cut48wkRaw, { status: 'active' })
  if ('errors' in res) throw new Error(res.errors.join('; '))
  return res
}

function makeSet(
  date: string,
  exercise_key: string,
  exercise_name: string,
  set_number: number,
  weight_lb: number,
  reps: number,
  rir = 2,
): SetLogEntry {
  return {
    id: `${date}|${exercise_key}|${set_number}`,
    workout_log_id: date,
    date,
    exercise_key,
    exercise_name,
    set_number,
    weight_lb,
    reps,
    rir,
    completed: true,
    logged_at: `${date}T08:00:00Z`,
  }
}

describe('buildCoachingSnapshot', () => {
  it('handles empty state cleanly without logs, check-ins, or benchmarks', () => {
    const { blueprint, plan, exercises } = loadSeeded()
    const snap = buildCoachingSnapshot({
      exercises,
      blueprint,
      plan,
      workoutLogs: {},
      setLogs: [],
      dailyCheckins: {},
      benchmarkLogs: [],
      asOfDate: '2026-12-14',
      now: new Date('2026-12-14T12:00:00Z'),
    })

    expect(snap.format).toBe('durata-coaching-snapshot')
    expect(snap.version).toBe(1)
    expect(snap.generated_at).toBe('2026-12-14T12:00:00.000Z')
    expect(snap.as_of_date).toBe('2026-12-14')
    expect(snap.active_program).toMatchObject({
      id: 'durata-cut-vo2max-spine-48wk-2026',
      current_week: 1,
      active_adaptations: { exercise_swaps: 0, day_shifts: 0, volume_modifiers: 0 },
    })
    expect(snap.rolling_4_weeks).toHaveLength(4)
    expect(snap.rolling_4_weeks.every((w) => w.checkin_days === 0 && w.avg_weight_lb === null && w.zone2_minutes === 0)).toBe(true)
    expect(snap.weight_trend).toEqual({
      rolling_7d_avg_lb: null,
      prior_7d_avg_lb: null,
      rate_lb_per_week_14d: null,
      loss_rate_lb_per_week: null,
    })
    expect(snap.latest_benchmarks).toEqual({
      cooper_12min: null,
      bike_20min_watts: null,
      inbody: null,
      other: [],
    })
    expect(snap.lift_progression).toEqual([])
    expect(snap.auto_regulation_flags).toEqual([])
  })

  it('summarizes 4 rolling weeks, benchmarks, lift progression, adaptations, and auto-regulation flags', () => {
    const seeded = loadSeeded()
    const blueprint = {
      ...seeded.blueprint,
      adaptations: {
        exercise_swaps: [
          {
            id: 'swap-1',
            scope: 'today' as const,
            from_date: '2027-01-04',
            from_exercise_key: 'bulgarian_split_squat',
            to_exercise_key: 'step_up',
            to_exercise_name: 'DB Step-Up',
            created_at: '2027-01-04T07:00:00Z',
          },
        ],
        day_shifts: [
          {
            id: 'shift-1',
            from_date: '2027-01-05',
            to_date: '2027-01-06',
            mode: 'swap' as const,
            created_at: '2027-01-04T07:00:00Z',
          },
        ],
        volume_modifiers: [
          {
            id: 'vol-1',
            week_start: '2027-01-04',
            week_end: '2027-01-10',
            factor: 0.67,
            reason: 'Spine guardrail',
            created_at: '2027-01-05T07:00:00Z',
          },
        ],
      },
    }
    const plan = blueprintToPlan(blueprint)

    // As of Wed 2027-01-06 (Week 4): seed 4 weeks of check-ins (Dec 14 - Jan 6) + a future check-in on Jan 7 (must be ignored).
    const asOfDate = '2027-01-06'
    const dailyCheckins: Record<string, DailyCheckin> = {}
    for (let i = 0; i < 24; i++) {
      const date = addDaysIso('2026-12-14', i)
      // Slow weight loss (~0.2 lb/wk) to trigger the slow-cut weight guardrail, and elevated back pain on Jan 5-6 for spine guardrail.
      const weight_lb = Math.round((220 - i * 0.03) * 10) / 10
      const back_pain = date === '2027-01-05' || date === '2027-01-06' ? 4 : 1
      dailyCheckins[date] = {
        date,
        weight_lb,
        waist_in: 37.5,
        resting_hr_bpm: 55,
        back_pain,
        shoulder_pain: 1,
        calories_eaten: 2550,
        optional_pm_completed: i % 3 === 0,
        updated_at: `${date}T07:00:00Z`,
      }
    }
    dailyCheckins['2027-01-07'] = {
      date: '2027-01-07',
      weight_lb: 180,
      updated_at: '2027-01-07T07:00:00Z',
    }

    // Zone 2 logged on Week 4 Tuesday (2027-01-05).
    const workoutLogs: Record<string, WorkoutLog> = {
      '2027-01-05': {
        id: '2027-01-05',
        date: '2027-01-05',
        program_id: blueprint.id,
        program_version: blueprint.version,
        status: 'completed',
        items: { 1: { status: 'done', title: 'Zone 2 Aerobic Endurance', minutes: 45 } },
        completed_routines: {},
        ad_hoc_swaps: {},
        updated_at: '2027-01-05T18:00:00Z',
      },
    }

    const benchmarkLogs: BenchmarkLog[] = [
      { id: 'bm-1', date: '2026-12-19', type: 'cooper_12min', metric: 'Cooper 12-min run', value: 1.5, unit: 'miles', secondary: { est_vo2max: 42.7 } },
      { id: 'bm-2', date: '2027-01-02', type: 'cooper_12min', metric: 'Cooper 12-min run', value: 1.6, unit: 'miles', secondary: { est_vo2max: 46.3 } },
      { id: 'bm-3', date: '2026-12-18', type: 'bike_20min_watts', metric: 'Bike 20-min power', value: 215, unit: 'watts', secondary: { avg_hr_bpm: 158 } },
      { id: 'bm-4', date: '2027-01-03', type: 'bike_20min_watts', metric: 'Bike 20-min power', value: 230, unit: 'watts', secondary: { avg_hr_bpm: 160 } },
      { id: 'bm-5', date: '2026-12-14', type: 'inbody', metric: 'InBody', value: 220, unit: 'lb', secondary: { body_fat_pct: 22.1, smm_lb: 96.4, waist_in: 38.0 } },
      { id: 'bm-6', date: '2027-01-04', type: 'pullups_max', metric: 'Max strict neutral-grip pull-ups', value: 11, unit: 'reps' },
      // Future benchmark after asOfDate should be excluded
      { id: 'bm-future', date: '2027-01-10', type: 'pullups_max', metric: 'Max strict neutral-grip pull-ups', value: 20, unit: 'reps' },
    ]

    const setLogs: SetLogEntry[] = [
      // Primary lift progressing: Trap-bar deadlift
      makeSet('2026-12-14', 'trap_bar_deadlift', 'Trap-bar deadlift (high handles)', 1, 225, 6, 2),
      makeSet('2026-12-28', 'trap_bar_deadlift', 'Trap-bar deadlift (high handles)', 1, 245, 6, 2),
      // Accessory lift: Face pull
      makeSet('2026-12-15', 'face_pull', 'Cable face pull', 1, 40, 15, 2),
    ]

    const snap = buildCoachingSnapshot({
      exercises: seeded.exercises,
      blueprint,
      plan,
      workoutLogs,
      setLogs,
      dailyCheckins,
      benchmarkLogs,
      asOfDate,
      now: new Date('2027-01-06T12:00:00Z'),
    })

    expect(snap.active_program).toMatchObject({
      id: blueprint.id,
      current_week: 4,
      active_adaptations: { exercise_swaps: 1, day_shifts: 1, volume_modifiers: 1 },
    })

    // 4 rolling weeks: Dec 14, Dec 21, Dec 28, Jan 4
    expect(snap.rolling_4_weeks).toHaveLength(4)
    expect(snap.rolling_4_weeks.map((w) => w.week_start)).toEqual([
      '2026-12-14',
      '2026-12-21',
      '2026-12-28',
      '2027-01-04',
    ])
    // Week 4 (Jan 4-6) has 3 check-in days (future Jan 7 excluded!) and avg back pain = (1 + 4 + 4) / 3 = 3.0
    const wk4 = snap.rolling_4_weeks[3]
    expect(wk4.checkin_days).toBe(3)
    expect(wk4.avg_back_pain).toBe(3)
    expect(wk4.avg_resting_hr_bpm).toBe(55)
    expect(wk4.avg_calories_eaten).toBe(2550)
    expect(wk4.zone2_minutes).toBeGreaterThanOrEqual(45)

    // Latest benchmarks
    expect(snap.latest_benchmarks.cooper_12min).toMatchObject({
      date: '2027-01-02',
      miles: 1.6,
      est_vo2max: 46.3,
      delta_vo2max: 3.6,
    })
    expect(snap.latest_benchmarks.bike_20min_watts).toMatchObject({
      date: '2027-01-03',
      watts: 230,
      avg_hr_bpm: 160,
      delta_watts: 15,
    })
    expect(snap.latest_benchmarks.bike_20min_watts?.w_per_kg).toBeGreaterThan(2)
    expect(snap.latest_benchmarks.inbody).toEqual({
      date: '2026-12-14',
      weight_lb: 220,
      body_fat_pct: 22.1,
      smm_lb: 96.4,
      waist_in: 38.0,
    })
    expect(snap.latest_benchmarks.other).toEqual([
      { date: '2027-01-04', type: 'pullups_max', metric: 'Max strict neutral-grip pull-ups', value: 11, unit: 'reps' },
    ])

    // Primary lifts ordered before accessories
    expect(snap.lift_progression.map((l) => l.exercise_key)).toEqual(['trap_bar_deadlift', 'face_pull'])
    expect(snap.lift_progression[0]).toMatchObject({
      exercise_key: 'trap_bar_deadlift',
      is_primary: true,
      total_sessions: 2,
      best_e1rm_lb: 294,
      e1rm_delta_lb: 24,
      trend: 'up',
      stalled: false,
      latest_session: {
        date: '2026-12-28',
        top_set: { weight_lb: 245, reps: 6, rir: 2, e1rm: 294 },
        session_volume: 1470,
      },
    })

    // Auto-regulation flags include spine/pain guardrail and weight-rate guardrail
    const ids = snap.auto_regulation_flags.map((f) => f.id)
    expect(ids).toContain('pain_guardrail')
    expect(ids).toContain('weight_guardrail')
  })
})

describe('Full v2 Backup / Restore round-trip', () => {
  it('preserves 100% of programs (with adaptations), exercises, workout_logs, set_logs, daily_checkins, and benchmark_logs', () => {
    const store = useStore.getState()

    // Add data across all 4 layers + all 3 adaptation types.
    store.logSet({
      date: '2026-12-14',
      exerciseKey: 'trap_bar_deadlift',
      exerciseName: 'Trap-bar deadlift (high handles)',
      setNumber: 1,
      weightLb: 265,
      reps: 5,
      rir: 2,
      completed: true,
    })
    store.upsertCheckin('2026-12-14', {
      weight_lb: 218.6,
      waist_in: 37.8,
      resting_hr_bpm: 52,
      back_pain: 1,
      shoulder_pain: 0,
      calories_eaten: 2600,
      optional_pm_completed: true,
    })
    store.addBenchmark({
      date: '2026-12-14',
      type: 'bike_20min_watts',
      metric: 'Bike 20-min power test',
      value: 235,
      unit: 'watts',
      secondary: { avg_hr_bpm: 159 },
    })
    store.swapExercise({
      date: '2026-12-21',
      scope: 'future',
      fromExerciseKey: 'trap_bar_deadlift',
      toExerciseKey: 'hex_bar_box_squat',
      toExerciseName: 'Hex bar box squat',
    })
    store.shiftDay({ fromDate: '2026-12-21', toDate: '2026-12-22', mode: 'swap' })
    store.applyModifiedVolume('2026-12-14', 'Test volume reduction', 0.67)

    // Snapshot to JSON
    const snapBefore = useStore.getState()
    const rawBackup = makeBackupV2(
      {
        exercises: snapBefore.exercises,
        programs: snapBefore.programs,
        activeProgramId: snapBefore.activeProgramId,
        workout_logs: snapBefore.workout_logs,
        set_logs: snapBefore.set_logs,
        daily_checkins: snapBefore.daily_checkins,
        benchmark_logs: snapBefore.benchmark_logs,
      },
      new Date('2026-12-14T20:00:00Z'),
    )
    const serialized = JSON.stringify(rawBackup)

    // Wipe runtime state to empty logs/checkins/benchmarks before restoring.
    useStore.setState({
      workout_logs: {},
      set_logs: [],
      daily_checkins: {},
      benchmark_logs: [],
      weights: {},
    })
    expect(useStore.getState().set_logs).toHaveLength(0)
    expect(Object.keys(useStore.getState().daily_checkins)).toHaveLength(0)

    // Parse and restore
    const parsed = readBackup(JSON.parse(serialized))
    expect('backup' in parsed).toBe(true)
    if (!('backup' in parsed) || parsed.backup.version !== 2) throw new Error('Expected v2 backup')

    useStore.getState().restoreV2(parsed.backup)
    const after = useStore.getState()

    expect(after.activeProgramId).toBe(snapBefore.activeProgramId)
    expect(Object.keys(after.programs)).toEqual(Object.keys(snapBefore.programs))
    expect(after.programs[after.activeProgramId].adaptations).toEqual(
      snapBefore.programs[snapBefore.activeProgramId].adaptations,
    )
    expect(after.programs[after.activeProgramId].adaptations?.volume_modifiers).toHaveLength(1)
    expect(after.set_logs).toEqual(snapBefore.set_logs)
    expect(after.workout_logs).toEqual(snapBefore.workout_logs)
    expect(after.daily_checkins).toEqual(snapBefore.daily_checkins)
    expect(after.benchmark_logs).toEqual(snapBefore.benchmark_logs)
    expect(after.weights['2026-12-14']).toBe(218.6)
  })

  it('rejects malformed v2 backups with no valid programs and normalizes missing adaptations', () => {
    const empty = readBackup({
      format: 'durata-backup',
      version: 2,
      activeProgramId: 'none',
      programs: {},
    })
    expect('error' in empty).toBe(true)

    const seeded = loadSeeded()
    const { adaptations: _omitted, ...bpWithoutAdapt } = seeded.blueprint

    const normalized = readBackup({
      format: 'durata-backup',
      version: 2,
      activeProgramId: seeded.blueprint.id,
      programs: {
        [seeded.blueprint.id]: bpWithoutAdapt,
        __proto__: { polluted: true },
      },
      exercises: seeded.exercises,
      workout_logs: {},
      set_logs: [],
      daily_checkins: {},
      benchmark_logs: [],
    })
    expect('backup' in normalized).toBe(true)
    if ('backup' in normalized && normalized.backup.version === 2) {
      expect(normalized.backup.programs[seeded.blueprint.id].adaptations).toEqual({
        exercise_swaps: [],
        day_shifts: [],
      })
      expect(Object.keys(normalized.backup.programs)).toEqual([seeded.blueprint.id])
    }
  })
})
