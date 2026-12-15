import { beforeEach, describe, expect, it } from 'vitest'
import { blueprintToPlan, resolveExercisesForDay } from './importer'
import { addDaysIso, workoutOn } from './plan'
import {
  analyzeCardioTrends,
  analyzeExerciseProgression,
  analyzeWeightTrend,
  checkDoubleProgression,
  detectLiftPlateau,
  evaluateAutoRegulationAlerts,
  getLastTimePerformance,
  parseRepRange,
  parseTargetRir,
} from './progression'
import type { BenchmarkLog, DailyCheckin, SetLogEntry, WorkoutLog } from './schema'
import { FIXTURE_48WK_ID as DEFAULT_PROGRAM_ID, fixture48wk } from './fixtures/programs'
import { useStore } from './store'

const blueprint = fixture48wk()
const plan = blueprintToPlan(blueprint)

function mkSet(
  date: string,
  exercise_key: string,
  set_number: number,
  weight_lb: number,
  reps: number,
  rir?: number,
  completed = true,
): SetLogEntry {
  return {
    id: `${date}|${exercise_key}|${set_number}`,
    workout_log_id: date,
    date,
    exercise_key,
    exercise_name: exercise_key,
    set_number,
    weight_lb,
    reps,
    rir,
    completed,
    logged_at: `${date}T08:00:00Z`,
  }
}

describe('strength progression: Epley e1RM, volume, Last Time, double progression & plateau', () => {
  it('computes Epley e1RM, top set, session volume, trend, and Last Time performance', () => {
    const logs: SetLogEntry[] = [
      mkSet('2026-12-14', 'trap_bar_deadlift', 1, 225, 5, 2),
      mkSet('2026-12-14', 'trap_bar_deadlift', 2, 225, 5, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 1, 235, 6, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 2, 235, 6, 1.5),
    ]

    const report = analyzeExerciseProgression(logs, 'trap_bar_deadlift')
    expect(report.bestE1rm).toBe(282) // 235 * (1 + 6/30) = 282
    expect(report.latestSession?.topSet).toMatchObject({ weight_lb: 235, reps: 6, rir: 2, e1rm: 282, volume: 1410 })
    expect(report.latestSession?.sessionVolume).toBe(2820)
    expect(report.e1rmDelta).toBe(19.5) // 282 - 262.5
    expect(report.trend).toBe('up')

    const last = getLastTimePerformance(logs, 'trap_bar_deadlift', '2026-12-28')
    expect(last).toMatchObject({ date: '2026-12-21', summary: '235 lb × 6 @ RIR 2' })
    expect(last?.sets).toHaveLength(2)

    const beforeFirst = getLastTimePerformance(logs, 'trap_bar_deadlift', '2026-12-14')
    expect(beforeFirst).toBeNull()
  })

  it('triggers Double Progression only when all prescribed sets hit top reps at/better than target RIR', () => {
    expect(parseRepRange('2 WU + 4 × 5–7')).toEqual({ min: 5, max: 7 })
    expect(parseRepRange('3 × 45 s ea')).toBeNull()
    expect(parseRepRange('3 × 40 yd')).toBeNull()
    expect(parseTargetRir('1-2')).toBe(1)
    expect(parseTargetRir('N/A')).toBeNull()

    // All 4 sets hit 7 reps at RIR >= 2 -> Ready to Progress (+load)!
    const readySets = [1, 2, 3, 4].map((n) => mkSet('2026-12-21', 'trap_bar_deadlift', n, 245, 7, 2))
    const ok = checkDoubleProgression(readySets, {
      exerciseKey: 'trap_bar_deadlift',
      prescribedSets: 4,
      prescription: '2 WU + 4 × 5–7',
      targetRir: '2',
      asOfDate: '2026-12-21',
    })
    expect(ok.ready).toBe(true)
    expect(ok.signal).toBe('Ready to Progress (+load)')
    expect(ok.lastWeightLb).toBe(245)

    // Overshot RIR (set 4 at RIR 0.5 < target 2) -> NOT ready yet.
    const tooHard = [
      mkSet('2026-12-21', 'trap_bar_deadlift', 1, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 2, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 3, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 4, 245, 7, 0.5),
    ]
    expect(checkDoubleProgression(tooHard, {
      exerciseKey: 'trap_bar_deadlift',
      prescribedSets: 4,
      prescription: '2 WU + 4 × 5–7',
      targetRir: '2',
      asOfDate: '2026-12-21',
    }).ready).toBe(false)

    // Set 4 fell short at 6 reps (< 7) -> NOT ready yet.
    const shortReps = [
      mkSet('2026-12-21', 'trap_bar_deadlift', 1, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 2, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 3, 245, 7, 2),
      mkSet('2026-12-21', 'trap_bar_deadlift', 4, 245, 6, 2),
    ]
    expect(checkDoubleProgression(shortReps, {
      exerciseKey: 'trap_bar_deadlift',
      prescribedSets: 4,
      prescription: '2 WU + 4 × 5–7',
      targetRir: '2',
      asOfDate: '2026-12-21',
    }).ready).toBe(false)
  })

  it('flags a primary lift plateau after 3 consecutive stalled weeks and clears when e1RM improves', () => {
    const stalledLogs = [
      mkSet('2027-09-06', 'incline_db_press', 1, 75, 6, 2),
      mkSet('2027-09-13', 'incline_db_press', 1, 75, 6, 2),
      mkSet('2027-09-20', 'incline_db_press', 1, 75, 6, 2),
    ]
    const plateau = detectLiftPlateau(stalledLogs, 'incline_db_press', {
      asOfDate: '2027-09-20',
      stallGuidance: blueprint.auto_regulation_rules.stalled_lift,
    })
    expect(plateau.stalled).toBe(true)
    expect(plateau.weeksStalled).toBe(3)
    expect(plateau.guidance).toContain('add 1 work set or swap')

    const progressedLogs = [
      ...stalledLogs.slice(0, 2),
      mkSet('2027-09-20', 'incline_db_press', 1, 80, 6, 2),
    ]
    expect(detectLiftPlateau(progressedLogs, 'incline_db_press', { asOfDate: '2027-09-20' }).stalled).toBe(false)
  })
})

describe('body composition & VO2max / cardio trends', () => {
  it('computes rolling 7-day average weight and 14-day rate of change (lb/wk)', () => {
    const checkins: Record<string, DailyCheckin> = {}
    // Prior 7-day window (Dec 15–21): average 219.0 lb
    for (let i = 0; i < 7; i++) {
      const d = addDaysIso('2026-12-15', i)
      checkins[d] = { date: d, weight_lb: 219, updated_at: `${d}T07:00:00Z` }
    }
    // Current 7-day window (Dec 22–28): average 217.9 lb -> -1.1 lb/wk
    for (let i = 0; i < 7; i++) {
      const d = addDaysIso('2026-12-22', i)
      checkins[d] = { date: d, weight_lb: 217.9, updated_at: `${d}T07:00:00Z` }
    }

    const trend = analyzeWeightTrend(checkins, '2026-12-28')
    expect(trend.rolling7dAvg).toBe(217.9)
    expect(trend.prior7dAvg).toBe(219)
    expect(trend.rateLbPerWeek14d).toBe(-1.1)
    expect(trend.lossRateLbPerWeek).toBe(1.1)
  })

  it('tracks Cooper VO2max, 20-min bike power (watts & W/kg), and weekly Zone 2 minutes', () => {
    const checkins: Record<string, DailyCheckin> = {
      '2026-12-17': { date: '2026-12-17', weight_lb: 220, updated_at: '2026-12-17T07:00:00Z' },
      '2027-03-04': { date: '2027-03-04', weight_lb: 208, updated_at: '2027-03-04T07:00:00Z' },
    }
    const benchmarks: BenchmarkLog[] = [
      { id: 'c1', date: '2026-12-19', type: 'cooper_12min', metric: 'Cooper 12-min run', value: 1.5, unit: 'miles' },
      { id: 'c2', date: '2027-03-06', type: 'cooper_12min', metric: 'Cooper 12-min run', value: 1.65, unit: 'miles' },
      { id: 'b1', date: '2026-12-17', type: 'bike_20min_watts', metric: 'Bike 20-min power test', value: 220, unit: 'watts' },
      { id: 'b2', date: '2027-03-04', type: 'bike_20min_watts', metric: 'Bike 20-min power test', value: 245, unit: 'watts' },
    ]
    const workoutLogs: Record<string, WorkoutLog> = {
      '2026-12-21': {
        id: '2026-12-21', date: '2026-12-21', program_id: DEFAULT_PROGRAM_ID, status: 'completed', completed_routines: {}, ad_hoc_swaps: {}, updated_at: '',
        items: { 1: { status: 'done', title: 'Zone 2 Incline Walk / Bike / Rower', minutes: 30 } },
      },
      '2026-12-23': {
        id: '2026-12-23', date: '2026-12-23', program_id: DEFAULT_PROGRAM_ID, status: 'completed', completed_routines: {}, ad_hoc_swaps: {}, updated_at: '',
        items: { 0: { status: 'done', title: 'Zone 2 Aerobic Endurance', minutes: 50 } },
      },
    }

    const wk2Cardio = analyzeCardioTrends(benchmarks, workoutLogs, checkins, { plan, blueprint, asOfDate: '2026-12-27' })
    expect(wk2Cardio.weeklyZone2Minutes).toBe(80)
    expect(wk2Cardio.cooper.latest?.estVo2max).toBe(42.7) // (1.5*1609.344 - 504.9)/44.73 = 42.68 -> 42.7
    expect(wk2Cardio.bikePower.latest?.watts).toBe(220)
    expect(wk2Cardio.bikePower.latest?.wPerKg).toBe(2.2) // 220 / (220 / 2.2046226) = 2.20

    const wk12Cardio = analyzeCardioTrends(benchmarks, workoutLogs, checkins, { plan, blueprint, asOfDate: '2027-03-07' })
    expect(wk12Cardio.cooper.vo2maxDelta).toBeGreaterThan(5)
    expect(wk12Cardio.bikePower.latest?.watts).toBe(245)
    expect(wk12Cardio.bikePower.latest?.wPerKg).toBe(2.6) // 245 / (208 / 2.2046226) = 2.596 -> 2.6
    expect(wk12Cardio.bikePower.wattsDelta).toBe(25)
  })
})

describe('auto-regulation alerts & 1-tap modified volume (-1/3 sets)', () => {
  beforeEach(() => {
    const fresh = { [DEFAULT_PROGRAM_ID]: fixture48wk() }
    useStore.setState({
      programs: {
        [DEFAULT_PROGRAM_ID]: { ...fresh[DEFAULT_PROGRAM_ID], adaptations: { exercise_swaps: [], day_shifts: [], volume_modifiers: [] } },
      },
      activeProgramId: DEFAULT_PROGRAM_ID,
    })
  })

  it('triggers Weight Guardrail when cut rate is < 0.6 lb/wk or > 1.5 lb/wk, and stays silent on target', () => {
    const mkWeights = (prev: number, cur: number) => {
      const c: Record<string, DailyCheckin> = {}
      for (let i = 0; i < 7; i++) {
        const d1 = addDaysIso('2026-12-28', i)
        const d2 = addDaysIso('2027-01-04', i)
        c[d1] = { date: d1, weight_lb: prev, updated_at: '' }
        c[d2] = { date: d2, weight_lb: cur, updated_at: '' }
      }
      return c
    }

    // Too slow (-0.3 lb/wk)
    const slow = evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: mkWeights(218, 217.7), blueprint, plan, asOfDate: '2027-01-10' })
    expect(slow).toHaveLength(1)
    expect(slow[0]).toMatchObject({ id: 'weight_guardrail', recommendation: expect.stringContaining('Cut 150 kcal') })
    expect(slow[0].ruleText).toBe(blueprint.auto_regulation_rules.weight_trend_cut)

    // Too fast (-2.0 lb/wk)
    const fast = evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: mkWeights(218, 216), blueprint, plan, asOfDate: '2027-01-10' })
    expect(fast).toHaveLength(1)
    expect(fast[0]).toMatchObject({ id: 'weight_guardrail', recommendation: expect.stringContaining('Add 150–200 kcal carbs') })

    // On track (-1.0 lb/wk)
    const good = evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: mkWeights(218, 217), blueprint, plan, asOfDate: '2027-01-10' })
    expect(good).toHaveLength(0)
  })

  it('triggers Fatigue Guardrail on >= +7 bpm resting HR spike OR >= 10% primary lift drop across 2 weeks', () => {
    // Case A: 7-day resting HR 62 bpm vs 14-day baseline 54 bpm (+8 bpm >= 7)
    const checkins: Record<string, DailyCheckin> = {}
    for (let i = 0; i < 14; i++) {
      const d = addDaysIso('2026-12-14', i)
      checkins[d] = { date: d, resting_hr_bpm: 54, updated_at: '' }
    }
    for (let i = 0; i < 7; i++) {
      const d = addDaysIso('2026-12-28', i)
      checkins[d] = { date: d, resting_hr_bpm: 62, updated_at: '' }
    }
    const rhrAlerts = evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: checkins, blueprint, plan, asOfDate: '2027-01-03' })
    expect(rhrAlerts.find((a) => a.id === 'fatigue_guardrail')).toMatchObject({
      recommendation: expect.stringContaining('Drop all optional PM sessions'),
      ruleText: blueprint.auto_regulation_rules.fatigue,
    })

    // Case B: Primary lift drops >= 10% across 2 consecutive weeks (e1RM 300 -> 260 -> 255)
    const liftDropLogs = [
      mkSet('2026-12-14', 'trap_bar_deadlift', 1, 250, 6, 2), // e1RM 300
      mkSet('2026-12-21', 'trap_bar_deadlift', 1, 220, 5, 2), // e1RM 256.7 (-14.4%)
      mkSet('2026-12-28', 'trap_bar_deadlift', 1, 215, 5, 2), // e1RM 250.8 (-16.4%)
    ]
    const dropAlerts = evaluateAutoRegulationAlerts({ setLogs: liftDropLogs, dailyCheckins: {}, blueprint, plan, asOfDate: '2026-12-28' })
    expect(dropAlerts.find((a) => a.id === 'fatigue_guardrail')).toMatchObject({
      summary: expect.stringContaining('trap_bar_deadlift'),
      recommendation: expect.stringContaining('Drop all optional PM sessions'),
    })
  })

  it('triggers Spine/Pain Guardrail on 2 consecutive days >= +2 pain and applies non-destructive -1/3 sets for the current week', () => {
    const checkins: Record<string, DailyCheckin> = {
      '2026-12-14': { date: '2026-12-14', back_pain: 1, shoulder_pain: 0, updated_at: '' },
      '2026-12-15': { date: '2026-12-15', back_pain: 1, shoulder_pain: 0, updated_at: '' },
      '2026-12-21': { date: '2026-12-21', back_pain: 3, shoulder_pain: 0, updated_at: '' }, // day 1 (+2)
    }
    // Single-day spike does NOT trigger yet.
    expect(evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: checkins, blueprint, plan, asOfDate: '2026-12-21' })).toHaveLength(0)

    // Second consecutive day at >= +2 triggers Spine/Pain Guardrail with 1-tap action!
    checkins['2026-12-22'] = { date: '2026-12-22', back_pain: 4, shoulder_pain: 0, updated_at: '' }
    const alerts = evaluateAutoRegulationAlerts({ setLogs: [], dailyCheckins: checkins, blueprint, plan, asOfDate: '2026-12-22' })
    const painAlert = alerts.find((a) => a.id === 'pain_guardrail')
    expect(painAlert).toBeDefined()
    expect(painAlert?.ruleText).toBe(blueprint.auto_regulation_rules.pain_modification)
    expect(painAlert?.action).toMatchObject({
      type: 'apply_modified_volume',
      label: 'Apply Modified Volume (-1/3 sets)',
      weekStart: '2026-12-21',
    })

    // Apply 1-tap Modified Volume (-1/3 sets) for Week 2 (Dec 21–27).
    useStore.getState().applyModifiedVolume(painAlert!.action!.weekStart, painAlert!.summary, painAlert!.action!.factor)
    const bpAfter = useStore.getState().programs[DEFAULT_PROGRAM_ID]
    const baseEx = workoutOn(plan, 'LA', '2026-12-21')!.version.exercises

    // Week 2 (Dec 21): 4 sets -> 3 sets, 3 sets -> 2 sets!
    const wk2 = resolveExercisesForDay(baseEx, {
      date: '2026-12-21',
      workoutKey: 'LA',
      volumeModifiers: bpAfter.adaptations.volume_modifiers,
    })
    expect(wk2[0].sets).toBe(3)
    expect(wk2[0].volumeModified).toMatchObject({ originalSets: 4 })
    expect(wk2[1].sets).toBe(2)

    // Week 3 (Dec 28): untouched (back to 4 sets and 3 sets)!
    const wk3 = resolveExercisesForDay(baseEx, {
      date: '2026-12-28',
      workoutKey: 'LA',
      volumeModifiers: bpAfter.adaptations.volume_modifiers,
    })
    expect(wk3[0].sets).toBe(4)
    expect(wk3[1].sets).toBe(3)
  })
})
