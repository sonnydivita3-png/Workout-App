import type { SetLogEntry } from './schema'

export interface ExerciseSessionSummary {
  date: string
  sets: SetLogEntry[]
  topWeight: number | null
  bestE1rm: number | null
  totalVolume: number
}

export interface ExercisePRSummary {
  exercise_key: string
  bestE1rm: number | null
  bestWeight: number | null
  bestSet: { weight_lb: number; reps: number; date: string; e1rm: number } | null
  lastSession: ExerciseSessionSummary | null
  totalSessions: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Epley estimated 1RM: `weight * (1 + reps / 30)`, returning `weight` for 1RM singles. */
export function estimate1RM(weightLb?: number, reps?: number): number | null {
  if (!weightLb || weightLb <= 0 || !reps || reps <= 0) return null
  if (reps === 1) return round1(weightLb)
  return round1(weightLb * (1 + reps / 30))
}

/**
 * A time as minutes and two-digit seconds -> seconds. A phone's number pad has no colon, so a period or comma works
 * as the divider too: "7:52", "7.52" and "7,52" are all 7 min 52 s. Whole minutes ("8") are fine; anything else
 * (like "7.5", half-typed) is null.
 */
export function parseMmSs(text: string): number | null {
  const t = text.trim()
  const m = /^(\d{1,3})[:.,]([0-5]\d)$/.exec(t)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  return /^\d{1,3}$/.test(t) && Number(t) > 0 ? Number(t) * 60 : null
}

/** Seconds -> "11:42". */
export function formatMmSs(seconds: number): string {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 1.5-mile run VO2max estimate in ml/kg/min (Cooper: 3.5 + 483 / minutes), for times from 6 to 30 minutes. */
export function estimate1_5MileVo2max(seconds: number): number | null {
  const min = seconds / 60
  if (!Number.isFinite(min) || min < 6 || min > 30) return null
  return round1(3.5 + 483 / min)
}

/** Cooper 12-minute run VO2max estimate in ml/kg/min from distance in miles. */
export function estimateCooperVo2max(miles: number): number | null {
  if (!Number.isFinite(miles) || miles <= 0.4) return null
  const meters = miles * 1609.344
  return round1((meters - 504.9) / 44.73)
}

/** Chronological (newest-first) session history for a canonical `exercise_key` across ALL programs. */
export function getExerciseHistory(setLogs: SetLogEntry[], exerciseKey: string): ExerciseSessionSummary[] {
  const byDate = new Map<string, SetLogEntry[]>()
  for (const s of setLogs) {
    if (s.exercise_key !== exerciseKey) continue
    if (!s.completed && s.weight_lb == null && s.reps == null) continue
    const list = byDate.get(s.date) ?? []
    list.push(s)
    byDate.set(s.date, list)
  }

  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, sets]) => {
      const sorted = [...sets].sort((a, b) => a.set_number - b.set_number)
      let topWeight: number | null = null
      let bestE1rm: number | null = null
      let totalVolume = 0
      for (const s of sorted) {
        if (s.weight_lb != null && (topWeight == null || s.weight_lb > topWeight)) topWeight = s.weight_lb
        const e = estimate1RM(s.weight_lb, s.reps)
        if (e != null && (bestE1rm == null || e > bestE1rm)) bestE1rm = e
        if (s.weight_lb != null && s.reps != null) totalVolume += s.weight_lb * s.reps
      }
      return { date, sets: sorted, topWeight, bestE1rm, totalVolume: Math.round(totalVolume) }
    })
}

/** Cross-program PR & e1RM summary for a canonical `exercise_key`. */
export function getExercisePR(setLogs: SetLogEntry[], exerciseKey: string): ExercisePRSummary {
  const sessions = getExerciseHistory(setLogs, exerciseKey)
  let bestE1rm: number | null = null
  let bestWeight: number | null = null
  let bestSet: ExercisePRSummary['bestSet'] = null

  for (const session of sessions) {
    for (const s of session.sets) {
      if (s.weight_lb != null && (bestWeight == null || s.weight_lb > bestWeight)) bestWeight = s.weight_lb
      const e = estimate1RM(s.weight_lb, s.reps)
      if (e != null && (bestE1rm == null || e > bestE1rm)) {
        bestE1rm = e
        bestSet = { weight_lb: s.weight_lb!, reps: s.reps!, date: session.date, e1rm: e }
      }
    }
  }

  return {
    exercise_key: exerciseKey,
    bestE1rm,
    bestWeight,
    bestSet,
    lastSession: sessions[0] ?? null,
    totalSessions: sessions.length,
  }
}

/** Most recent logged sets strictly before `beforeDate` for quick <=2-tap prefill in the gym. */
export function getLastSetsBefore(setLogs: SetLogEntry[], exerciseKey: string, beforeDate: string): SetLogEntry[] {
  const sessions = getExerciseHistory(setLogs, exerciseKey)
  const prev = sessions.find((s) => s.date < beforeDate)
  return prev?.sets ?? []
}
