import { normalizeExerciseKey } from './exercises'
import { estimate1RM, estimateCooperVo2max, getExerciseHistory } from './history'
import { addDaysIso, dayOf, weekOf, type Plan } from './plan'
import type {
  BenchmarkLog,
  DailyCheckin,
  ProgramBlueprint,
  SetLogEntry,
  WorkoutLog,
} from './schema'

const LB_PER_KG = 2.2046226218
const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

/** Monday (YYYY-MM-DD) of the ISO week containing `date`. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  const offset = (d.getUTCDay() + 6) % 7
  return addDaysIso(date, -offset)
}

function daysDiff(a: string, b: string): number {
  const ta = Date.parse(`${a}T12:00:00Z`)
  const tb = Date.parse(`${b}T12:00:00Z`)
  return Math.round((tb - ta) / 86_400_000)
}

function mean(values: number[]): number | null {
  if (!values.length) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

// ---------------------------------------------------------------------------
// 1. Strength Progression (cross-program via canonical `exercise_key`)
// ---------------------------------------------------------------------------

export interface TopSetMetrics {
  weight_lb: number
  reps: number
  rir?: number
  e1rm: number
  volume: number
}

export interface ProgressionSession {
  date: string
  weekStart: string
  sets: SetLogEntry[]
  topSet: TopSetMetrics | null
  bestE1rm: number | null
  sessionVolume: number
}

export interface ExerciseProgressionReport {
  exercise_key: string
  sessions: ProgressionSession[]
  bestE1rm: number | null
  latestSession: ProgressionSession | null
  e1rmDelta: number | null
  trend: 'up' | 'flat' | 'down' | 'insufficient'
}

export interface LastTimePerformance {
  date: string
  sets: { set_number: number; weight_lb?: number; reps?: number; rir?: number }[]
  topSet: { weight_lb?: number; reps?: number; rir?: number } | null
  summary: string
}

export interface DoubleProgressionSignal {
  ready: boolean
  signal: 'Ready to Progress (+load)' | null
  lastDate?: string
  lastWeightLb?: number
  targetRepTop?: number
  targetRir?: number | null
  reason?: string
}

export interface PlateauSignal {
  stalled: boolean
  exercise_key: string
  weeksStalled: number
  baselineE1rm?: number
  latestE1rm?: number
  guidance?: string
}

/** Parse a rep target from a prescription string (e.g. "2 WU + 4 × 5–7" -> { min: 5, max: 7 }). Returns null for timed/distance prescriptions. */
export function parseRepRange(prescriptionOrReps: string): { min: number; max: number } | null {
  const clean = prescriptionOrReps.trim()
  if (!clean) return null
  // Ignore time, distance, or breath prescriptions.
  if (/\b(s|sec|min|yd|m|breath|breaths|stretch|hold)\b/i.test(clean)) return null
  // Strip optional warm-up prefix ("2 WU + ") and set count ("4 × ").
  const afterTimes = clean.includes('×') ? clean.split('×').at(-1)!.trim() : clean
  const rangeMatch = /(\d+)\s*[–-]\s*(\d+)/.exec(afterTimes)
  if (rangeMatch) {
    const min = Number(rangeMatch[1])
    const max = Number(rangeMatch[2])
    if (min > 0 && max >= min) return { min, max }
  }
  const singleMatch = /\b(\d+)\b/.exec(afterTimes)
  if (singleMatch) {
    const val = Number(singleMatch[1])
    if (val > 0) return { min: val, max: val }
  }
  return null
}

/** Parse the minimum acceptable RIR from a target RIR string ("2" -> 2, "1-2" -> 1, "N/A" -> null). */
export function parseTargetRir(targetRir?: string | null): number | null {
  if (!targetRir) return null
  const clean = targetRir.trim()
  if (!clean || /^n\/a$/i.test(clean)) return null
  const m = /(\d+(?:\.\d+)?)/.exec(clean)
  return m ? Number(m[1]) : null
}

/** Compute Epley e1RM, top-set metrics, session volume, and trend for a canonical `exercise_key` across all programs. */
export function analyzeExerciseProgression(
  setLogs: SetLogEntry[],
  exerciseKey: string,
  asOfDate?: string,
): ExerciseProgressionReport {
  const rawSessions = getExerciseHistory(setLogs, exerciseKey)
    .filter((s) => !asOfDate || s.date <= asOfDate)

  const sessions: ProgressionSession[] = rawSessions.map((s) => {
    let topSet: TopSetMetrics | null = null
    let sessionVolume = 0
    for (const st of s.sets) {
      if (st.weight_lb != null && st.reps != null) {
        const vol = st.weight_lb * st.reps
        sessionVolume += vol
        const e = estimate1RM(st.weight_lb, st.reps)
        if (e != null && (!topSet || e > topSet.e1rm || (e === topSet.e1rm && st.weight_lb > topSet.weight_lb))) {
          topSet = { weight_lb: st.weight_lb, reps: st.reps, rir: st.rir, e1rm: e, volume: Math.round(vol) }
        }
      }
    }
    return {
      date: s.date,
      weekStart: mondayOf(s.date),
      sets: s.sets,
      topSet,
      bestE1rm: topSet?.e1rm ?? s.bestE1rm,
      sessionVolume: Math.round(sessionVolume),
    }
  })

  const bestE1rm = sessions.reduce<number | null>(
    (best, s) => (s.bestE1rm != null && (best == null || s.bestE1rm > best) ? s.bestE1rm : best),
    null,
  )
  const latestSession = sessions[0] ?? null
  const prevSession = sessions[1] ?? null
  const e1rmDelta = latestSession?.bestE1rm != null && prevSession?.bestE1rm != null
    ? round1(latestSession.bestE1rm - prevSession.bestE1rm)
    : null

  let trend: ExerciseProgressionReport['trend'] = 'insufficient'
  if (e1rmDelta != null) {
    trend = e1rmDelta > 0.5 ? 'up' : e1rmDelta < -0.5 ? 'down' : 'flat'
  }

  return { exercise_key: exerciseKey, sessions, bestE1rm, latestSession, e1rmDelta, trend }
}

/** Return "Last Time" weight, reps, and RIR for a prescribed lift strictly before `beforeDate`. */
export function getLastTimePerformance(
  setLogs: SetLogEntry[],
  exerciseKey: string,
  beforeDate: string,
): LastTimePerformance | null {
  const report = analyzeExerciseProgression(setLogs, exerciseKey)
  const prev = report.sessions.find((s) => s.date < beforeDate)
  if (!prev) return null

  const sets = prev.sets.map((s) => ({
    set_number: s.set_number,
    weight_lb: s.weight_lb,
    reps: s.reps,
    rir: s.rir,
  }))

  const best = prev.topSet
    ? { weight_lb: prev.topSet.weight_lb, reps: prev.topSet.reps, rir: prev.topSet.rir }
    : sets.find((s) => s.weight_lb != null || s.reps != null) ?? null

  const parts: string[] = []
  if (best?.weight_lb != null && best?.reps != null) parts.push(`${best.weight_lb} lb × ${best.reps}`)
  else if (best?.reps != null) parts.push(`${best.reps} reps`)
  else if (best?.weight_lb != null) parts.push(`${best.weight_lb} lb`)
  if (best?.rir != null) parts.push(`@ RIR ${best.rir}`)

  return {
    date: prev.date,
    sets,
    topSet: best,
    summary: parts.join(' '),
  }
}

/**
 * Double Progression detector:
 * When the latest session's prescribed work sets ALL hit the top of the target rep range
 * at or better than target RIR (rir >= minTargetRir), emit "Ready to Progress (+load)".
 */
export function checkDoubleProgression(
  setLogs: SetLogEntry[],
  opts: {
    exerciseKey: string
    prescribedSets: number
    prescription: string
    targetRir?: string | null
    asOfDate?: string
    strictlyBefore?: boolean
  },
): DoubleProgressionSignal {
  const repRange = parseRepRange(opts.prescription)
  if (!repRange || opts.prescribedSets < 1) return { ready: false, signal: null }

  const minRir = parseTargetRir(opts.targetRir)
  const sessions = getExerciseHistory(setLogs, opts.exerciseKey).filter((s) => {
    if (!opts.asOfDate) return true
    return opts.strictlyBefore ? s.date < opts.asOfDate : s.date <= opts.asOfDate
  })
  const latest = sessions[0]
  if (!latest) return { ready: false, signal: null }

  const workSets = latest.sets.filter((s) => s.reps != null && (s.completed || s.weight_lb != null))
  if (workSets.length < opts.prescribedSets) return { ready: false, signal: null }

  const evaluated = workSets.slice(0, opts.prescribedSets)
  const allHitTopReps = evaluated.every((s) => (s.reps ?? 0) >= repRange.max)
  if (!allHitTopReps) return { ready: false, signal: null }

  if (minRir != null) {
    const allMetRir = evaluated.every((s) => s.rir != null && s.rir >= minRir)
    if (!allMetRir) return { ready: false, signal: null }
  }

  const weights = evaluated.map((s) => s.weight_lb).filter((w): w is number => w != null)
  const lastWeightLb = weights.length ? Math.max(...weights) : undefined
  const rirLabel = minRir != null ? ` at ≥${minRir} RIR` : ''

  return {
    ready: true,
    signal: 'Ready to Progress (+load)',
    lastDate: latest.date,
    lastWeightLb,
    targetRepTop: repRange.max,
    targetRir: minRir,
    reason: `Hit ${opts.prescribedSets}×${repRange.max}${rirLabel} on ${latest.date}.`,
  }
}

/** Extract primary lift `exercise_key`s (order 1–2 of strength templates, or first exercise of each strength workout). */
export function getPrimaryExerciseKeys(blueprint?: ProgramBlueprint, plan?: Plan): string[] {
  const keys = new Set<string>()
  if (blueprint && Object.keys(blueprint.workout_templates).length > 0) {
    for (const wt of Object.values(blueprint.workout_templates)) {
      if (wt.category !== 'strength') continue
      for (const ex of wt.exercises) {
        if (ex.order <= 2) keys.add(ex.exercise_key || normalizeExerciseKey(ex.name))
      }
    }
  } else if (plan) {
    for (const w of Object.values(plan.workouts)) {
      const first = w.versions[0]?.exercises[0]
      if (first) keys.add(first.exercise_key || normalizeExerciseKey(first.name))
    }
  }
  return [...keys]
}

/**
 * Plateau detector: flags a lift when 3 consecutive logged weeks show no e1RM increase
 * above the earliest of those 3 weeks, surfacing the active program's stall guidance.
 */
export function detectLiftPlateau(
  setLogs: SetLogEntry[],
  exerciseKey: string,
  opts: { asOfDate?: string; stallGuidance?: string; requiredWeeks?: number } = {},
): PlateauSignal {
  const required = opts.requiredWeeks ?? 3
  const report = analyzeExerciseProgression(setLogs, exerciseKey, opts.asOfDate)

  // Collapse sessions into weekly best e1RM (oldest -> newest).
  const byWeek = new Map<string, number>()
  for (const s of report.sessions) {
    if (s.bestE1rm == null) continue
    const prev = byWeek.get(s.weekStart)
    if (prev == null || s.bestE1rm > prev) byWeek.set(s.weekStart, s.bestE1rm)
  }

  const weeks = [...byWeek.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([weekStart, bestE1rm]) => ({ weekStart, bestE1rm }))

  if (weeks.length < required) {
    return { stalled: false, exercise_key: exerciseKey, weeksStalled: 0 }
  }

  const recent = weeks.slice(-required)
  const baseline = recent[0].bestE1rm
  const latest = recent.at(-1)!.bestE1rm
  const progressed = recent.slice(1).some((w) => w.bestE1rm > baseline)

  if (progressed) {
    return { stalled: false, exercise_key: exerciseKey, weeksStalled: 0 }
  }

  // Count how many trailing weeks did not exceed the stall baseline.
  let weeksStalled = required
  for (let i = weeks.length - required - 1; i >= 0; i--) {
    if (weeks[i].bestE1rm >= latest && weeks[i].bestE1rm <= baseline) weeksStalled++
    else break
  }

  return {
    stalled: true,
    exercise_key: exerciseKey,
    weeksStalled,
    baselineE1rm: baseline,
    latestE1rm: latest,
    guidance: opts.stallGuidance ?? 'Add 1 work set or swap to a close mechanical variation.',
  }
}

// ---------------------------------------------------------------------------
// 2. Body Composition & VO2max / Cardio Trends
// ---------------------------------------------------------------------------

export interface WeightTrendReport {
  asOfDate: string
  rolling7dAvg: number | null
  prior7dAvg: number | null
  count7d: number
  countPrior7d: number
  /** Positive = gaining lb/wk, negative = losing lb/wk over the 14-day window. */
  rateLbPerWeek14d: number | null
  /** Convenience positive rate of weight loss in lb/wk (`-rateLbPerWeek14d`). */
  lossRateLbPerWeek: number | null
}

/** Compute rolling 7-day average weight and 14-day rate of change (lb/wk) from daily_checkins. */
export function analyzeWeightTrend(
  dailyCheckins: Record<string, DailyCheckin>,
  asOfDate: string,
): WeightTrendReport {
  const start7d = addDaysIso(asOfDate, -6)
  const start14d = addDaysIso(asOfDate, -13)
  const endPrior7d = addDaysIso(asOfDate, -7)

  const cur7: number[] = []
  const prev7: number[] = []
  const points14: { dayOffset: number; weight: number }[] = []

  for (const c of Object.values(dailyCheckins)) {
    if (c.weight_lb == null || !Number.isFinite(c.weight_lb)) continue
    if (c.date < start14d || c.date > asOfDate) continue
    points14.push({ dayOffset: daysDiff(start14d, c.date), weight: c.weight_lb })
    if (c.date >= start7d) cur7.push(c.weight_lb)
    else if (c.date <= endPrior7d) prev7.push(c.weight_lb)
  }

  const rawCur = mean(cur7)
  const rawPrev = mean(prev7)
  const rolling7dAvg = rawCur != null ? round1(rawCur) : null
  const prior7dAvg = rawPrev != null ? round1(rawPrev) : null

  let rateLbPerWeek14d: number | null = null
  if (rawCur != null && rawPrev != null) {
    // Difference between consecutive 7-day rolling averages equals the smoothed 14-day rate in lb/wk.
    rateLbPerWeek14d = round2(rawCur - rawPrev)
  } else if (points14.length >= 2) {
    const xs = points14.map((p) => p.dayOffset)
    const span = Math.max(...xs) - Math.min(...xs)
    if (span >= 7) {
      const mx = mean(xs)!
      const my = mean(points14.map((p) => p.weight))!
      const num = points14.reduce((acc, p) => acc + (p.dayOffset - mx) * (p.weight - my), 0)
      const den = points14.reduce((acc, p) => acc + (p.dayOffset - mx) ** 2, 0)
      if (den > 0) rateLbPerWeek14d = round2((num / den) * 7)
    }
  }

  return {
    asOfDate,
    rolling7dAvg,
    prior7dAvg,
    count7d: cur7.length,
    countPrior7d: prev7.length,
    rateLbPerWeek14d,
    lossRateLbPerWeek: rateLbPerWeek14d != null ? round2(-rateLbPerWeek14d) : null,
  }
}

export interface CooperPoint {
  date: string
  miles: number
  estVo2max: number
}

export interface BikePowerPoint {
  date: string
  watts: number
  wPerKg: number | null
  avgHrBpm?: number
}

export interface CardioTrendsReport {
  cooper: {
    entries: CooperPoint[]
    latest: CooperPoint | null
    vo2maxDelta: number | null
  }
  bikePower: {
    entries: BikePowerPoint[]
    latest: BikePowerPoint | null
    wattsDelta: number | null
  }
  weeklyZone2Minutes: number
  recentZone2Weeks: { weekStart: string; minutes: number }[]
}

function nearestWeightLb(
  dailyCheckins: Record<string, DailyCheckin>,
  date: string,
  fallbackLb?: number,
): number | null {
  const dated = Object.values(dailyCheckins)
    .filter((c) => c.weight_lb != null && c.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))
  if (dated[0]?.weight_lb != null) return dated[0].weight_lb
  const any = Object.values(dailyCheckins)
    .filter((c) => c.weight_lb != null)
    .sort((a, b) => Math.abs(daysDiff(a.date, date)) - Math.abs(daysDiff(b.date, date)))
  return any[0]?.weight_lb ?? fallbackLb ?? null
}

function isZone2Item(title?: string, note?: string): boolean {
  const text = `${title ?? ''} ${note ?? ''}`
  return /\b(zone\s*2|z2|aerobic endurance|zone 1-2|easy.*run|easy.*spin)\b/i.test(text) && !/\b(vo2max|intervals?|30\/15|cooper|power test)\b/i.test(text)
}

/** Track Cooper 12-min VO2max, 20-min bike watts (and W/kg), and weekly Zone 2 minutes. */
export function analyzeCardioTrends(
  benchmarkLogs: BenchmarkLog[],
  workoutLogs: Record<string, WorkoutLog>,
  dailyCheckins: Record<string, DailyCheckin>,
  opts: { plan?: Plan; blueprint?: ProgramBlueprint; asOfDate: string },
): CardioTrendsReport {
  const { plan, blueprint, asOfDate } = opts
  const fallbackWeight = blueprint?.athlete_snapshot?.starting_weight_lb

  const cooperEntries: CooperPoint[] = benchmarkLogs
    .filter((b) => b.type === 'cooper_12min' && b.date <= asOfDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => {
      const vo2 = b.secondary?.est_vo2max ?? estimateCooperVo2max(b.value)
      return vo2 != null ? { date: b.date, miles: b.value, estVo2max: vo2 } : null
    })
    .filter((x): x is CooperPoint => x != null)

  const cooperLatest = cooperEntries.at(-1) ?? null
  const cooperDelta = cooperEntries.length >= 2
    ? round1(cooperEntries.at(-1)!.estVo2max - cooperEntries[0].estVo2max)
    : null

  const bikeEntries: BikePowerPoint[] = benchmarkLogs
    .filter((b) => b.type === 'bike_20min_watts' && b.date <= asOfDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => {
      const wtLb = nearestWeightLb(dailyCheckins, b.date, fallbackWeight)
      const wPerKg = wtLb && wtLb > 0 ? round2(b.value / (wtLb / LB_PER_KG)) : null
      return { date: b.date, watts: b.value, wPerKg, avgHrBpm: b.secondary?.avg_hr_bpm }
    })

  const bikeLatest = bikeEntries.at(-1) ?? null
  const wattsDelta = bikeEntries.length >= 2
    ? round1(bikeEntries.at(-1)!.watts - bikeEntries[0].watts)
    : null

  // Compute completed Zone 2 minutes for the current week and prior 3 weeks.
  const currentMonday = mondayOf(asOfDate)
  const recentZone2Weeks: { weekStart: string; minutes: number }[] = []
  for (let w = 3; w >= 0; w--) {
    const ws = addDaysIso(currentMonday, -w * 7)
    let minutes = 0
    for (let d = 0; d < 7; d++) {
      const date = addDaysIso(ws, d)
      if (date > asOfDate) continue
      const wl = workoutLogs[date]
      if (!wl) continue
      const planDay = plan ? dayOf(plan, date) : undefined
      for (const [idxStr, itemLog] of Object.entries(wl.items)) {
        if (itemLog.status !== 'done') continue
        const planned = planDay?.items[Number(idxStr)]
        const title = itemLog.title ?? planned?.title
        const note = planned?.note
        if (isZone2Item(title, note)) {
          minutes += itemLog.minutes ?? planned?.minutes ?? 0
        }
      }
    }
    recentZone2Weeks.push({ weekStart: ws, minutes: Math.round(minutes) })
  }

  return {
    cooper: { entries: cooperEntries, latest: cooperLatest, vo2maxDelta: cooperDelta },
    bikePower: { entries: bikeEntries, latest: bikeLatest, wattsDelta },
    weeklyZone2Minutes: recentZone2Weeks.at(-1)?.minutes ?? 0,
    recentZone2Weeks,
  }
}

// ---------------------------------------------------------------------------
// 3. Auto-Regulation Guardrail Alerts (read dynamically from active program)
// ---------------------------------------------------------------------------

export type AutoRegulationAlertId = 'weight_guardrail' | 'fatigue_guardrail' | 'pain_guardrail'

export interface AutoRegulationAlert {
  id: AutoRegulationAlertId
  severity: 'warning' | 'caution'
  title: string
  summary: string
  recommendation: string
  ruleText?: string
  action?: {
    type: 'apply_modified_volume'
    label: string
    weekStart: string
    factor: number
  }
}

function isCutWeek(blueprint: ProgramBlueprint, plan: Plan, asOfDate: string): boolean {
  const wk = weekOf(plan, asOfDate)
  if (wk?.down) return false
  if (blueprint.weeks.length > 0 && wk) {
    const nw = blueprint.weeks.find((w) => w.week_number === wk.number)
    if (nw) return nw.phase_number < 4
  }
  return (blueprint.goal ?? '').toLowerCase().includes('cut')
}

function checkRestingHrSpike(
  dailyCheckins: Record<string, DailyCheckin>,
  asOfDate: string,
): { spiked: boolean; avg7d: number | null; baseline14d: number | null; delta: number | null } {
  const start7d = addDaysIso(asOfDate, -6)
  const endBase = addDaysIso(asOfDate, -7)
  const startBase = addDaysIso(asOfDate, -20)

  const recent: number[] = []
  const baseline: number[] = []

  for (const c of Object.values(dailyCheckins)) {
    if (c.resting_hr_bpm == null || !Number.isFinite(c.resting_hr_bpm)) continue
    if (c.date >= start7d && c.date <= asOfDate) recent.push(c.resting_hr_bpm)
    else if (c.date >= startBase && c.date <= endBase) baseline.push(c.resting_hr_bpm)
  }

  const avg7 = mean(recent)
  const base14 = mean(baseline)
  if (avg7 == null || base14 == null) return { spiked: false, avg7d: null, baseline14d: null, delta: null }
  const delta = round1(avg7 - base14)
  return { spiked: delta >= 7, avg7d: round1(avg7), baseline14d: round1(base14), delta }
}

function checkPrimaryLiftDrop(
  setLogs: SetLogEntry[],
  primaryKeys: string[],
  asOfDate: string,
): { dropped: boolean; exerciseKey?: string; dropPct?: number } {
  for (const key of primaryKeys) {
    const report = analyzeExerciseProgression(setLogs, key, asOfDate)
    const byWeek = new Map<string, number>()
    for (const s of report.sessions) {
      if (s.bestE1rm == null) continue
      const prev = byWeek.get(s.weekStart)
      if (prev == null || s.bestE1rm > prev) byWeek.set(s.weekStart, s.bestE1rm)
    }
    const weeks = [...byWeek.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, e1rm]) => e1rm)

    if (weeks.length < 3) continue
    const priorPeak = Math.max(...weeks.slice(0, -2))
    const lastTwo = weeks.slice(-2)
    if (priorPeak > 0 && lastTwo.every((v) => v <= priorPeak * 0.9)) {
      const worstDrop = Math.round(((priorPeak - Math.min(...lastTwo)) / priorPeak) * 100)
      return { dropped: true, exerciseKey: key, dropPct: worstDrop }
    }
  }
  return { dropped: false }
}

function checkSpinePainSpike(
  dailyCheckins: Record<string, DailyCheckin>,
  asOfDate: string,
): { triggered: boolean; areas: ('back' | 'shoulder')[]; backDelta?: number; shoulderDelta?: number } {
  const prevDay = addDaysIso(asOfDate, -1)
  const cur = dailyCheckins[asOfDate]
  const prev = dailyCheckins[prevDay]
  if (!cur || !prev) return { triggered: false, areas: [] }

  const priorCheckins = Object.values(dailyCheckins).filter((c) => c.date < prevDay)
  const backBase = mean(priorCheckins.map((c) => c.back_pain).filter((v): v is number => v != null)) ?? 0
  const shoulderBase = mean(priorCheckins.map((c) => c.shoulder_pain).filter((v): v is number => v != null)) ?? 0

  const areas: ('back' | 'shoulder')[] = []
  let backDelta: number | undefined
  let shoulderDelta: number | undefined

  if (cur.back_pain != null && prev.back_pain != null && cur.back_pain >= backBase + 2 && prev.back_pain >= backBase + 2) {
    areas.push('back')
    backDelta = round1(Math.min(cur.back_pain, prev.back_pain) - backBase)
  }
  if (cur.shoulder_pain != null && prev.shoulder_pain != null && cur.shoulder_pain >= shoulderBase + 2 && prev.shoulder_pain >= shoulderBase + 2) {
    areas.push('shoulder')
    shoulderDelta = round1(Math.min(cur.shoulder_pain, prev.shoulder_pain) - shoulderBase)
  }

  return { triggered: areas.length > 0, areas, backDelta, shoulderDelta }
}

/**
 * Evaluate all 3 dynamic Auto-Regulation Guardrails from the active program's `auto_regulation_rules`:
 * 1. Weight guardrail (<0.6 lb/wk or >1.5 lb/wk in cut, or >2 lb recomp drift)
 * 2. Fatigue guardrail (7-day RHR >= +7 bpm above 14-day baseline OR >=10% primary lift drop across 2 weeks)
 * 3. Spine/pain guardrail (back or shoulder pain >= +2 above baseline for 2 consecutive days -> 1-tap -1/3 sets)
 */
export function evaluateAutoRegulationAlerts(params: {
  setLogs: SetLogEntry[]
  dailyCheckins: Record<string, DailyCheckin>
  blueprint: ProgramBlueprint
  plan: Plan
  asOfDate: string
  primaryExerciseKeys?: string[]
}): AutoRegulationAlert[] {
  const { setLogs, dailyCheckins, blueprint, plan, asOfDate } = params
  const rules = blueprint.auto_regulation_rules ?? {}
  const alerts: AutoRegulationAlert[] = []

  // 1. Weight guardrail
  const weightTrend = analyzeWeightTrend(dailyCheckins, asOfDate)
  if (isCutWeek(blueprint, plan, asOfDate)) {
    if (weightTrend.lossRateLbPerWeek != null) {
      if (weightTrend.lossRateLbPerWeek < 0.6) {
        alerts.push({
          id: 'weight_guardrail',
          severity: 'caution',
          title: 'Cut pace below target',
          summary: `14-day trend is ${weightTrend.lossRateLbPerWeek >= 0 ? `-${weightTrend.lossRateLbPerWeek}` : `+${Math.abs(weightTrend.lossRateLbPerWeek)}`} lb/wk (target 0.6–1.5 lb/wk).`,
          recommendation: 'Cut 150 kcal on Mon–Sat or add 2,000 daily steps.',
          ruleText: rules.weight_trend_cut,
        })
      } else if (weightTrend.lossRateLbPerWeek > 1.5) {
        alerts.push({
          id: 'weight_guardrail',
          severity: 'warning',
          title: 'Cut pace too aggressive',
          summary: `14-day trend is -${weightTrend.lossRateLbPerWeek} lb/wk (> 1.5 lb/wk limit).`,
          recommendation: 'Add 150–200 kcal carbs to protect lean mass.',
          ruleText: rules.weight_trend_cut,
        })
      }
    }
  } else {
    // Recomp drift guardrail (>2 lb from weekly goal for 2 consecutive weeks)
    const wk = weekOf(plan, asOfDate)
    const prevWk = wk ? weekOf(plan, addDaysIso(wk.start, -7)) : undefined
    if (wk?.goalLb != null && prevWk?.goalLb != null && weightTrend.rolling7dAvg != null && weightTrend.prior7dAvg != null) {
      const dCur = round1(weightTrend.rolling7dAvg - wk.goalLb)
      const dPrev = round1(weightTrend.prior7dAvg - prevWk.goalLb)
      if (Math.abs(dCur) > 2 && Math.abs(dPrev) > 2 && Math.sign(dCur) === Math.sign(dPrev)) {
        const adj = dCur > 0 ? 'Cut 150 kcal on Mon–Sat.' : 'Add 150 kcal on Mon–Sat.'
        alerts.push({
          id: 'weight_guardrail',
          severity: 'caution',
          title: 'Recomp weight drifting off target',
          summary: `2-week average is ${dCur > 0 ? `+${dCur}` : dCur} lb vs ${wk.goalLb} lb goal.`,
          recommendation: adj,
          ruleText: rules.weight_trend_recomp,
        })
      }
    }
  }

  // 2. Fatigue guardrail
  const rhr = checkRestingHrSpike(dailyCheckins, asOfDate)
  const primaryKeys = params.primaryExerciseKeys ?? getPrimaryExerciseKeys(blueprint, plan)
  const liftDrop = checkPrimaryLiftDrop(setLogs, primaryKeys, asOfDate)
  if (rhr.spiked || liftDrop.dropped) {
    const reasons: string[] = []
    if (rhr.spiked) reasons.push(`7-day resting HR is ${rhr.avg7d} bpm (+${rhr.delta} bpm vs ${rhr.baseline14d} bpm baseline)`)
    if (liftDrop.dropped) reasons.push(`primary lift (${liftDrop.exerciseKey}) dropped ${liftDrop.dropPct}% across 2 consecutive weeks`)
    alerts.push({
      id: 'fatigue_guardrail',
      severity: 'warning',
      title: 'Fatigue guardrail triggered',
      summary: `${reasons.join('; ')}.`,
      recommendation: 'Drop all optional PM sessions immediately for 1 week and prioritize 8+ hrs sleep.',
      ruleText: rules.fatigue,
    })
  }

  // 3. Spine / pain guardrail
  const pain = checkSpinePainSpike(dailyCheckins, asOfDate)
  if (pain.triggered) {
    const areaText = pain.areas.join(' & ')
    alerts.push({
      id: 'pain_guardrail',
      severity: 'warning',
      title: 'Spine / pain guardrail triggered',
      summary: `${areaText[0].toUpperCase()}${areaText.slice(1)} pain is ≥ 2 points above baseline for 2 consecutive days.`,
      recommendation: 'Cut weekly lifting sets by 1/3, favor machine-supported variants, and verify cues with PT.',
      ruleText: rules.pain_modification,
      action: {
        type: 'apply_modified_volume',
        label: 'Apply Modified Volume (-1/3 sets)',
        weekStart: mondayOf(asOfDate),
        factor: 2 / 3,
      },
    })
  }

  return alerts
}
