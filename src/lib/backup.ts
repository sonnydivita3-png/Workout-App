import { checkPlan, type Plan } from './plan'
import type {
  BenchmarkLog,
  CanonicalExercise,
  DailyCheckin,
  ProgramBlueprint,
  SetLogEntry,
  WorkoutLog,
} from './schema'
import type { DayLog, ExerciseLog, ItemLog, SetLog } from './store'

/** Legacy v1 backup file format (kept for lossless backward-compatible restore). */
export interface BackupV1 {
  format: 'durata-backup'
  version: 1
  exportedAt: string
  plan: Plan | null
  logs: Record<string, DayLog>
  weights: Record<string, number>
}

/** v2 backup file format capturing all 4 decoupled layers. */
export interface BackupV2 {
  format: 'durata-backup'
  version: 2
  exportedAt: string
  exercises: Record<string, CanonicalExercise>
  programs: Record<string, ProgramBlueprint>
  activeProgramId: string
  workout_logs: Record<string, WorkoutLog>
  set_logs: SetLogEntry[]
  daily_checkins: Record<string, DailyCheckin>
  benchmark_logs: BenchmarkLog[]
}

export type Backup = BackupV1 | BackupV2

export function makeBackupV2(
  data: Omit<BackupV2, 'format' | 'version' | 'exportedAt'>,
  now = new Date(),
): BackupV2 {
  return {
    format: 'durata-backup',
    version: 2,
    exportedAt: now.toISOString(),
    ...data,
  }
}

export function makeBackup(plan: Plan | null, logs: Record<string, DayLog>, weights: Record<string, number>, now = new Date()): BackupV1 {
  return { format: 'durata-backup', version: 1, exportedAt: now.toISOString(), plan, logs, weights }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined)
const SAFE = (k: string) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype'
const DATE = /^\d{4}-\d{2}-\d{2}$/

function cleanSets(v: unknown): SetLog[] | undefined {
  if (!Array.isArray(v)) return undefined
  return v.slice(0, 20).map((s) => {
    if (!isObj(s)) return {}
    const rir = num(s.rir, 10)
    return { lb: num(s.lb, 2000), reps: num(s.reps, 1000), ...(rir != null ? { rir } : {}) }
  })
}
function cleanItem(v: unknown): ItemLog {
  if (!isObj(v)) return {}
  const ex: Record<number, ExerciseLog> = {}
  if (isObj(v.ex)) for (const [k, e] of Object.entries(v.ex)) if (/^\d{1,2}$/.test(k) && isObj(e)) ex[Number(k)] = { done: e.done === true || undefined, sets: cleanSets(e.sets) }
  return {
    status: v.status === 'done' || v.status === 'skipped' ? v.status : undefined,
    miles: num(v.miles, 200),
    minutes: num(v.minutes, 3000),
    ...(Object.keys(ex).length ? { ex } : {}),
  }
}

/**
 * Read either a v1 or v2 Durata backup file, sanitizing every field against malformed or prototype-polluting inputs.
 */
export function readBackup(raw: unknown): { backup: Backup } | { error: string } {
  if (!isObj(raw) || raw.format !== 'durata-backup') return { error: 'This isn’t a Durata backup file.' }

  if (raw.version === 2) {
    if (!isObj(raw.programs) || typeof raw.activeProgramId !== 'string') {
      return { error: 'This v2 backup is missing its programs.' }
    }
    const exercises: Record<string, CanonicalExercise> = {}
    if (isObj(raw.exercises)) {
      for (const [k, v] of Object.entries(raw.exercises)) {
        if (SAFE(k) && isObj(v) && typeof v.name === 'string') exercises[k] = v as unknown as CanonicalExercise
      }
    }
    const programs: Record<string, ProgramBlueprint> = {}
    for (const [k, v] of Object.entries(raw.programs)) {
      if (SAFE(k) && isObj(v) && typeof v.id === 'string' && typeof v.name === 'string') {
        const bp = v as unknown as ProgramBlueprint
        programs[k] = {
          ...bp,
          adaptations: {
            exercise_swaps: Array.isArray(bp.adaptations?.exercise_swaps) ? bp.adaptations.exercise_swaps : [],
            day_shifts: Array.isArray(bp.adaptations?.day_shifts) ? bp.adaptations.day_shifts : [],
            ...(Array.isArray(bp.adaptations?.volume_modifiers) ? { volume_modifiers: bp.adaptations.volume_modifiers } : {}),
          },
        }
      }
    }
    if (!Object.keys(programs).length) return { error: 'This v2 backup has no valid programs.' }
    const workout_logs: Record<string, WorkoutLog> = {}
    if (isObj(raw.workout_logs)) {
      for (const [k, v] of Object.entries(raw.workout_logs)) {
        if (SAFE(k) && DATE.test(k) && isObj(v)) workout_logs[k] = v as unknown as WorkoutLog
      }
    }
    const set_logs: SetLogEntry[] = Array.isArray(raw.set_logs)
      ? raw.set_logs.filter((s): s is SetLogEntry => isObj(s) && typeof s.id === 'string' && typeof s.exercise_key === 'string' && DATE.test(String(s.date)))
      : []
    const daily_checkins: Record<string, DailyCheckin> = {}
    if (isObj(raw.daily_checkins)) {
      for (const [k, v] of Object.entries(raw.daily_checkins)) {
        if (SAFE(k) && DATE.test(k) && isObj(v)) daily_checkins[k] = v as unknown as DailyCheckin
      }
    }
    const benchmark_logs: BenchmarkLog[] = Array.isArray(raw.benchmark_logs)
      ? raw.benchmark_logs.filter((b): b is BenchmarkLog => isObj(b) && typeof b.id === 'string' && DATE.test(String(b.date)) && typeof b.value === 'number')
      : []
    return {
      backup: {
        format: 'durata-backup',
        version: 2,
        exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
        exercises,
        programs,
        activeProgramId: raw.activeProgramId,
        workout_logs,
        set_logs,
        daily_checkins,
        benchmark_logs,
      },
    }
  }

  // Legacy v1 backup format.
  let plan: Plan | null = null
  if (raw.plan != null) {
    const r = checkPlan(raw.plan)
    if ('errors' in r) return { error: `The plan in this backup has problems: ${r.errors[0]}` }
    plan = r.plan
  }
  const logs: Record<string, DayLog> = {}
  if (isObj(raw.logs)) for (const [k, d] of Object.entries(raw.logs)) {
    const date = k.split('|')[1]
    if (!SAFE(k) || !date || !DATE.test(date) || !isObj(d)) continue
    const items: Record<number, ItemLog> = {}
    if (isObj(d.items)) for (const [i, it] of Object.entries(d.items)) if (/^\d{1,2}$/.test(i)) items[Number(i)] = cleanItem(it)
    const routines: Record<number, boolean> = {}
    if (isObj(d.routines)) for (const [i, v] of Object.entries(d.routines)) if (/^\d{1,2}$/.test(i) && typeof v === 'boolean') routines[Number(i)] = v
    logs[k] = { items, spine: d.spine === true || undefined, ...(Object.keys(routines).length ? { routines } : {}), note: typeof d.note === 'string' ? d.note.slice(0, 5000) : undefined, finished: d.finished === true || undefined }
  }
  const weights: Record<string, number> = {}
  if (isObj(raw.weights)) for (const [k, w] of Object.entries(raw.weights)) {
    const lb = num(w, 1000)
    if (DATE.test(k) && lb) weights[k] = lb
  }
  return { backup: { format: 'durata-backup', version: 1, exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '', plan, logs, weights } }
}
