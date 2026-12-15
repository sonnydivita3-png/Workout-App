import { addDaysIso, phaseOf, weekOf, type Plan } from './plan'
import {
  analyzeCardioTrends,
  analyzeExerciseProgression,
  analyzeWeightTrend,
  detectLiftPlateau,
  evaluateAutoRegulationAlerts,
  getPrimaryExerciseKeys,
  mondayOf,
} from './progression'
import type {
  BenchmarkLog,
  CanonicalExercise,
  DailyCheckin,
  ProgramBlueprint,
  SetLogEntry,
  WorkoutLog,
} from './schema'

const round1 = (n: number) => Math.round(n * 10) / 10

function avgOrNull(values: number[]): number | null {
  if (!values.length) return null
  return round1(values.reduce((a, b) => a + b, 0) / values.length)
}

export interface CoachingWeekSummary {
  week_start: string
  week_end: string
  week_number: number | null
  goal_weight_lb: number | null
  avg_weight_lb: number | null
  avg_waist_in: number | null
  avg_resting_hr_bpm: number | null
  avg_back_pain: number | null
  avg_shoulder_pain: number | null
  avg_calories_eaten: number | null
  checkin_days: number
  optional_pm_days: number
  zone2_minutes: number
}

export interface CoachingLiftSummary {
  exercise_key: string
  name: string
  is_primary: boolean
  total_sessions: number
  best_e1rm_lb: number | null
  e1rm_delta_lb: number | null
  trend: 'up' | 'flat' | 'down' | 'insufficient'
  latest_session: {
    date: string
    top_set: { weight_lb: number; reps: number; rir?: number; e1rm: number } | null
    session_volume: number
  } | null
  stalled: boolean
  weeks_stalled: number
}

export interface CoachingSnapshot {
  format: 'durata-coaching-snapshot'
  version: 1
  generated_at: string
  as_of_date: string
  active_program: {
    id: string
    name: string
    version: number
    status: string
    start_date: string
    end_date: string
    duration_weeks: number
    current_week: number | null
    current_phase: string | null
    active_adaptations: {
      exercise_swaps: number
      day_shifts: number
      volume_modifiers: number
    }
  }
  weight_trend: {
    rolling_7d_avg_lb: number | null
    prior_7d_avg_lb: number | null
    rate_lb_per_week_14d: number | null
    loss_rate_lb_per_week: number | null
  }
  rolling_4_weeks: CoachingWeekSummary[]
  latest_benchmarks: {
    cooper_12min: { date: string; miles: number; est_vo2max: number; delta_vo2max: number | null } | null
    bike_20min_watts: { date: string; watts: number; w_per_kg: number | null; avg_hr_bpm?: number; delta_watts: number | null } | null
    inbody: { date: string; weight_lb: number; body_fat_pct?: number; smm_lb?: number; waist_in?: number } | null
    other: { date: string; type: string; metric: string; value: number; unit: string }[]
  }
  lift_progression: CoachingLiftSummary[]
  auto_regulation_flags: {
    id: string
    severity: 'warning' | 'caution'
    title: string
    summary: string
    recommendation: string
  }[]
}

/**
 * Build a compact, paste-ready JSON Coaching Snapshot summarizing the active program,
 * last 4 weeks of rolling weight/RHR/pain averages, latest benchmarks, top-set/e1RM
 * progression per canonical lift, and active auto-regulation flags.
 */
export function buildCoachingSnapshot(params: {
  exercises: Record<string, CanonicalExercise>
  blueprint: ProgramBlueprint
  plan: Plan
  workoutLogs: Record<string, WorkoutLog>
  setLogs: SetLogEntry[]
  dailyCheckins: Record<string, DailyCheckin>
  benchmarkLogs: BenchmarkLog[]
  asOfDate: string
  now?: Date
}): CoachingSnapshot {
  const { exercises, blueprint, plan, workoutLogs, setLogs, dailyCheckins, benchmarkLogs, asOfDate, now = new Date() } = params

  const currentWeek = weekOf(plan, asOfDate)
  const currentPhase = phaseOf(plan, asOfDate)
  const weightTrend = analyzeWeightTrend(dailyCheckins, asOfDate)
  const cardio = analyzeCardioTrends(benchmarkLogs, workoutLogs, dailyCheckins, { plan, blueprint, asOfDate })
  const alerts = evaluateAutoRegulationAlerts({ setLogs, dailyCheckins, blueprint, plan, asOfDate })

  // Last 4 weeks (oldest -> newest ending at week containing asOfDate).
  const currentMonday = mondayOf(asOfDate)
  const zone2ByWeek = new Map(cardio.recentZone2Weeks.map((z) => [z.weekStart, z.minutes]))
  const rolling_4_weeks: CoachingWeekSummary[] = []

  for (let offset = 3; offset >= 0; offset--) {
    const ws = addDaysIso(currentMonday, -offset * 7)
    const we = addDaysIso(ws, 6)
    const wkMeta = weekOf(plan, ws)
    const weights: number[] = []
    const waists: number[] = []
    const rhrs: number[] = []
    const backs: number[] = []
    const shoulders: number[] = []
    const kcals: number[] = []
    let checkinDays = 0
    let pmDays = 0

    for (let d = 0; d < 7; d++) {
      const date = addDaysIso(ws, d)
      if (date > asOfDate) continue
      const c = dailyCheckins[date]
      if (!c) continue
      checkinDays++
      if (c.weight_lb != null) weights.push(c.weight_lb)
      if (c.waist_in != null) waists.push(c.waist_in)
      if (c.resting_hr_bpm != null) rhrs.push(c.resting_hr_bpm)
      if (c.back_pain != null) backs.push(c.back_pain)
      if (c.shoulder_pain != null) shoulders.push(c.shoulder_pain)
      if (c.calories_eaten != null) kcals.push(c.calories_eaten)
      if (c.optional_pm_completed) pmDays++
    }

    rolling_4_weeks.push({
      week_start: ws,
      week_end: we,
      week_number: wkMeta?.number ?? null,
      goal_weight_lb: wkMeta?.goalLb ?? null,
      avg_weight_lb: avgOrNull(weights),
      avg_waist_in: avgOrNull(waists),
      avg_resting_hr_bpm: avgOrNull(rhrs),
      avg_back_pain: avgOrNull(backs),
      avg_shoulder_pain: avgOrNull(shoulders),
      avg_calories_eaten: avgOrNull(kcals),
      checkin_days: checkinDays,
      optional_pm_days: pmDays,
      zone2_minutes: zone2ByWeek.get(ws) ?? 0,
    })
  }

  // Latest benchmarks by category.
  const validBenchmarks = benchmarkLogs.filter((b) => b.date <= asOfDate).sort((a, b) => b.date.localeCompare(a.date))
  const latestInbody = validBenchmarks.find((b) => b.type === 'inbody')
  const otherMap = new Map<string, BenchmarkLog>()
  for (const b of validBenchmarks) {
    if (b.type === 'cooper_12min' || b.type === 'bike_20min_watts' || b.type === 'inbody') continue
    const k = `${b.type}|${b.metric}`
    if (!otherMap.has(k)) otherMap.set(k, b)
  }

  // Top-set / e1RM progression per logged canonical exercise_key (primary lifts ordered first).
  const primarySet = new Set(getPrimaryExerciseKeys(blueprint, plan))
  const loggedKeys = [...new Set(setLogs.filter((s) => s.date <= asOfDate).map((s) => s.exercise_key))]
  loggedKeys.sort((a, b) => Number(primarySet.has(b)) - Number(primarySet.has(a)) || a.localeCompare(b))

  const lift_progression: CoachingLiftSummary[] = loggedKeys.map((key) => {
    const rep = analyzeExerciseProgression(setLogs, key, asOfDate)
    const isPrimary = primarySet.has(key)
    const plateau = isPrimary
      ? detectLiftPlateau(setLogs, key, { asOfDate, stallGuidance: blueprint.auto_regulation_rules?.stalled_lift })
      : { stalled: false, weeksStalled: 0 }
    const name = exercises[key]?.name ?? rep.latestSession?.sets[0]?.exercise_name ?? key

    return {
      exercise_key: key,
      name,
      is_primary: isPrimary,
      total_sessions: rep.sessions.length,
      best_e1rm_lb: rep.bestE1rm,
      e1rm_delta_lb: rep.e1rmDelta,
      trend: rep.trend,
      latest_session: rep.latestSession
        ? {
            date: rep.latestSession.date,
            top_set: rep.latestSession.topSet
              ? {
                  weight_lb: rep.latestSession.topSet.weight_lb,
                  reps: rep.latestSession.topSet.reps,
                  ...(rep.latestSession.topSet.rir != null ? { rir: rep.latestSession.topSet.rir } : {}),
                  e1rm: rep.latestSession.topSet.e1rm,
                }
              : null,
            session_volume: rep.latestSession.sessionVolume,
          }
        : null,
      stalled: plateau.stalled,
      weeks_stalled: plateau.weeksStalled,
    }
  })

  return {
    format: 'durata-coaching-snapshot',
    version: 1,
    generated_at: now.toISOString(),
    as_of_date: asOfDate,
    active_program: {
      id: blueprint.id,
      name: blueprint.name,
      version: blueprint.version,
      status: blueprint.status,
      start_date: blueprint.start_date,
      end_date: blueprint.end_date,
      duration_weeks: blueprint.duration_weeks,
      current_week: currentWeek?.number ?? null,
      current_phase: currentPhase?.name ?? null,
      active_adaptations: {
        exercise_swaps: blueprint.adaptations?.exercise_swaps.length ?? 0,
        day_shifts: blueprint.adaptations?.day_shifts.length ?? 0,
        volume_modifiers: blueprint.adaptations?.volume_modifiers?.length ?? 0,
      },
    },
    weight_trend: {
      rolling_7d_avg_lb: weightTrend.rolling7dAvg,
      prior_7d_avg_lb: weightTrend.prior7dAvg,
      rate_lb_per_week_14d: weightTrend.rateLbPerWeek14d,
      loss_rate_lb_per_week: weightTrend.lossRateLbPerWeek,
    },
    rolling_4_weeks,
    latest_benchmarks: {
      cooper_12min: cardio.cooper.latest
        ? {
            date: cardio.cooper.latest.date,
            miles: cardio.cooper.latest.miles,
            est_vo2max: cardio.cooper.latest.estVo2max,
            delta_vo2max: cardio.cooper.vo2maxDelta,
          }
        : null,
      bike_20min_watts: cardio.bikePower.latest
        ? {
            date: cardio.bikePower.latest.date,
            watts: cardio.bikePower.latest.watts,
            w_per_kg: cardio.bikePower.latest.wPerKg,
            ...(cardio.bikePower.latest.avgHrBpm != null ? { avg_hr_bpm: cardio.bikePower.latest.avgHrBpm } : {}),
            delta_watts: cardio.bikePower.wattsDelta,
          }
        : null,
      inbody: latestInbody
        ? {
            date: latestInbody.date,
            weight_lb: latestInbody.value,
            ...(latestInbody.secondary?.body_fat_pct != null ? { body_fat_pct: latestInbody.secondary.body_fat_pct } : {}),
            ...(latestInbody.secondary?.smm_lb != null ? { smm_lb: latestInbody.secondary.smm_lb } : {}),
            ...(latestInbody.secondary?.waist_in != null ? { waist_in: latestInbody.secondary.waist_in } : {}),
          }
        : null,
      other: [...otherMap.values()].map((b) => ({
        date: b.date,
        type: b.type,
        metric: b.metric,
        value: b.value,
        unit: b.unit,
      })),
    },
    lift_progression,
    auto_regulation_flags: alerts.map((a) => ({
      id: a.id,
      severity: a.severity,
      title: a.title,
      summary: a.summary,
      recommendation: a.recommendation,
    })),
  }
}
