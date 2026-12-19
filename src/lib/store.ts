import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import bundledRaw from '../plans/weekly.json'
import { normalizeExerciseKey } from './exercises'
import { estimate1_5MileVo2max } from './history'
import { blueprintToPlan, importProgramJson } from './importer'
import { addDaysIso, TIMED_BENCHMARKS, workoutOn, type Plan, type PlanItem, type TimedBenchmark } from './plan'
import type {
  BenchmarkLog,
  CanonicalExercise,
  DailyCheckin,
  DayShiftOverride,
  ExerciseSwapOverride,
  ItemStatus,
  ProgramBlueprint,
  ProgramStatus,
  SetLogEntry,
  VolumeModifierOverride,
  WorkoutItemStatus,
  WorkoutLog,
} from './schema'

export type Status = ItemStatus
export type Theme = 'dark' | 'light' | 'auto'

/** Legacy v3 shapes kept for non-destructive v3 -> v4 migration and compatibility helpers. */
export interface SetLog { lb?: number; reps?: number; rir?: number }
export interface ExerciseLog { done?: boolean; sets?: SetLog[] }
export interface ItemLog {
  status?: Status
  miles?: number
  minutes?: number
  ex?: Record<number, ExerciseLog>
}
export interface DayLog {
  items?: Record<number, ItemLog>
  spine?: boolean
  routines?: Record<number, boolean>
  note?: string
  finished?: boolean
}

export const STORE_KEY = 'durata-v2'
/** The bundled program (src/plans/weekly.json, written by scripts/make-weekly-plan.py). */
export const DEFAULT_PROGRAM_ID = 'weekly-strength-conditioning-2027'
/** Programs bundled by earlier versions and since retired: removed from saved data and backups (logs are kept). */
export const RETIRED_PROGRAM_IDS = ['durata-cut-vo2max-spine-48wk-2026', 'recomp-vo2max-2027', 'clean-sheet-36wk-2027', 'recomp-strength-vo2-12wk-2027']
/** Saved data older than this switches to the bundled program (the last switch: v7, the owner's weekly plan). */
const SWITCH_TO_SEED_BEFORE = 7

export const logKey = (planId: string, date: string) => `${planId}|${date}`
export const setLogId = (date: string, exerciseKey: string, setNumber: number) => `${date}|${exerciseKey}|${setNumber}`

function seedInitialData(): {
  exercises: Record<string, CanonicalExercise>
  programs: Record<string, ProgramBlueprint>
  activeProgramId: string
  defaultPlan: Plan
} {
  const seed = importProgramJson(bundledRaw, { status: 'active' })
  if ('errors' in seed) throw new Error(`Bundled program is invalid: ${seed.errors.join('; ')}`)
  const blueprint: ProgramBlueprint = { ...seed.blueprint, seed_rev: fingerprint(JSON.stringify(bundledRaw)) }
  return {
    exercises: seed.exercises,
    programs: { [blueprint.id]: blueprint },
    activeProgramId: seed.blueprint.id,
    defaultPlan: seed.plan,
  }
}

/** A short, stable fingerprint of a string (FNV-1a, 32-bit). */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16)
}

/**
 * Saved programs with the bundled program's latest plan: a saved copy from an older plan file is replaced, keeping its
 * status, adaptations (swaps, day shifts, volume changes) and bumping its version. Logs never live here, so none change.
 */
export function withLatestSeed(programs: Record<string, ProgramBlueprint>): Record<string, ProgramBlueprint> {
  let out = programs
  for (const [id, seed] of Object.entries(SEED.programs)) {
    const saved = programs[id]
    if (!saved || saved.seed_rev === seed.seed_rev) continue
    out = { ...out, [id]: { ...seed, status: saved.status, adaptations: saved.adaptations, version: saved.version + 1 } }
  }
  return out
}

/** Drop retired bundled programs; the rest keep their status, except that only `activeId` is active. */
function withoutRetired(programs: Record<string, ProgramBlueprint>, activeId: string): Record<string, ProgramBlueprint> {
  const out: Record<string, ProgramBlueprint> = {}
  for (const [id, bp] of Object.entries(programs)) {
    if (RETIRED_PROGRAM_IDS.includes(id)) continue
    out[id] = id === activeId ? { ...bp, status: 'active' } : bp.status === 'active' ? { ...bp, status: 'archived' } : bp
  }
  return out
}

const SEED = seedInitialData()

export interface State {
  /** Layer 1: Canonical exercise library keyed by `exercise_key`. */
  exercises: Record<string, CanonicalExercise>
  /** Layer 2: Immutable/versioned Program Blueprints (active | archived | draft). */
  programs: Record<string, ProgramBlueprint>
  activeProgramId: string
  /** Layer 3: Decoupled Workout Logs (keyed by `date`) & Set Logs (linked by `exercise_key`). */
  workout_logs: Record<string, WorkoutLog>
  set_logs: SetLogEntry[]
  /** Layer 4: Daily Check-Ins (keyed by `date`) & Benchmark Logs. */
  daily_checkins: Record<string, DailyCheckin>
  benchmark_logs: BenchmarkLog[]
  /** Backward-compatible weight mirror derived/synced with daily_checkins. */
  weights: Record<string, number>
  /** Legacy compatibility map for components/tests reading `logs`. */
  logs: Record<string, DayLog>
  theme: Theme

  // Program lifecycle actions
  importProgram: (raw: unknown, mode?: 'activate' | 'draft') => { ok: true; blueprint: ProgramBlueprint } | { ok: false; errors: string[] }
  activateProgram: (programId: string) => void
  setProgramStatus: (programId: string, status: ProgramStatus) => void
  /** Legacy helper kept for simple imports/tests. */
  setPlan: (plan: Plan | null) => void

  // Adaptability actions (non-destructive)
  swapExercise: (params: {
    date: string
    scope: 'today' | 'future'
    workoutKey?: string
    fromExerciseKey: string
    toExerciseKey: string
    toExerciseName: string
    prescription?: string
    sets?: number
  }) => void
  shiftDay: (params: { fromDate: string; toDate: string; mode: 'swap' | 'move' }) => void
  removeDayShift: (shiftId: string) => void
  applyModifiedVolume: (weekStart: string, reason?: string, factor?: number) => void
  removeVolumeModifier: (modifierId: string) => void

  // Workout & set logging actions (decoupled from program)
  logSet: (params: {
    date: string
    exerciseKey: string
    exerciseName: string
    setNumber: number
    weightLb?: number
    reps?: number
    completed?: boolean
    supersetGroup?: string | null
    swappedFrom?: string
  }) => void
  toggleExerciseDone: (params: {
    date: string
    itemIndex: number
    exerciseKey: string
    allExerciseKeys: string[]
  }) => void
  toggleSupersetDone: (date: string, itemIndex: number, group: string) => void
  updateWorkoutItem: (date: string, itemIndex: number, fn: (item: WorkoutItemStatus) => WorkoutItemStatus) => void
  toggleRoutineLog: (date: string, routineIndex: number) => void
  setDayNote: (date: string, note: string) => void
  finishWorkoutDay: (date: string, count: number, as?: Status, skip?: (index: number) => boolean) => void
  reopenWorkoutDay: (date: string) => void

  // Daily check-in & benchmark actions
  upsertCheckin: (date: string, patch: Partial<Omit<DailyCheckin, 'date' | 'updated_at'>>) => void
  setWeight: (date: string, lb: number | null) => void
  addBenchmark: (entry: Omit<BenchmarkLog, 'id'>) => void
  /** Save a timed test from Today: marks the item done with its time and records (or replaces) that day's benchmark. */
  recordTimeTrial: (date: string, itemIndex: number, item: { title: string; type: PlanItem['type']; benchmark: TimedBenchmark }, seconds: number) => void
  deleteBenchmark: (id: string) => void

  // Theme & backup restore
  setTheme: (t: Theme) => void
  restoreV2: (data: {
    exercises: Record<string, CanonicalExercise>
    programs: Record<string, ProgramBlueprint>
    activeProgramId: string
    workout_logs: Record<string, WorkoutLog>
    set_logs: SetLogEntry[]
    daily_checkins: Record<string, DailyCheckin>
    benchmark_logs: BenchmarkLog[]
  }) => void
  /** Restore legacy v1 backup non-destructively into the 4-layer store. */
  restore: (data: { plan: Plan | null; logs: Record<string, DayLog>; weights: Record<string, number> }) => void
}

function emptyWorkoutLog(date: string, programId: string | null, version?: number): WorkoutLog {
  return {
    id: date,
    date,
    program_id: programId,
    program_version: version,
    status: 'in_progress',
    completed_routines: {},
    items: {},
    ad_hoc_swaps: {},
    updated_at: new Date().toISOString(),
  }
}

/** Migrate legacy v1/v2/v3 `durata-v2` state cleanly into the 4-layer v4 store without losing any logged history. */
export function migrateSaved(saved: Record<string, unknown>, from: number): Partial<State> {
  // Preserve historical Ice Age migrations for v1/v2 saves.
  let legacyLogs = (saved.logs && typeof saved.logs === 'object' ? { ...(saved.logs as Record<string, DayLog>) } : {}) as Record<string, DayLog>
  if (from < 2) {
    const thu = 'ice-age-50k-2027|2026-11-19'
    const fri = 'ice-age-50k-2027|2026-11-20'
    if (legacyLogs[thu] && !legacyLogs[fri]) {
      legacyLogs[fri] = legacyLogs[thu]
      delete legacyLogs[thu]
    }
  }
  if (from < 3) {
    const k = (d: string) => `ice-age-50k-2027|2026-11-${d}`
    if (legacyLogs[k('20')] && !legacyLogs[k('19')]) {
      legacyLogs[k('19')] = legacyLogs[k('20')]
      delete legacyLogs[k('20')]
    }
    const sat = legacyLogs[k('21')]
    const sun = legacyLogs[k('22')]
    delete legacyLogs[k('21')]
    delete legacyLogs[k('22')]
    if (sun) legacyLogs[k('21')] = sun
    if (sat) legacyLogs[k('22')] = sat
  }

  // Already v4: ensure seeded programs & exercises are always present without overwriting user adaptations/status.
  // v4 -> v5 and v5 -> v6: a new bundled program replaces the retired ones and becomes the active one.
  if (from >= 4 && saved.programs && typeof saved.programs === 'object') {
    let programs = { ...(saved.programs as Record<string, ProgramBlueprint>) }
    for (const [id, bp] of Object.entries(SEED.programs)) {
      if (!programs[id]) programs[id] = { ...bp, status: 'archived' }
    }
    const exercises = { ...SEED.exercises, ...(saved.exercises as Record<string, CanonicalExercise> | undefined) }
    const activeProgramId = from < SWITCH_TO_SEED_BEFORE
      ? SEED.activeProgramId
      : typeof saved.activeProgramId === 'string' && programs[saved.activeProgramId] && !RETIRED_PROGRAM_IDS.includes(saved.activeProgramId)
        ? saved.activeProgramId
        : SEED.activeProgramId
    programs = withoutRetired(programs, activeProgramId)
    const daily_checkins = (saved.daily_checkins as Record<string, DailyCheckin> | undefined) ?? {}
    const weights: Record<string, number> = {}
    for (const [d, c] of Object.entries(daily_checkins)) {
      if (c.weight_lb != null) weights[d] = c.weight_lb
    }
    return {
      ...(saved as Partial<State>),
      exercises,
      programs,
      activeProgramId,
      daily_checkins,
      weights,
    }
  }

  // v3 -> v4 non-destructive migration.
  const now = new Date().toISOString()
  let exercises: Record<string, CanonicalExercise> = { ...SEED.exercises }
  const programs: Record<string, ProgramBlueprint> = { ...SEED.programs }
  let activeProgramId = SEED.activeProgramId

  const legacyPlan = (saved.plan && typeof saved.plan === 'object' ? (saved.plan as Plan) : null)
  if (legacyPlan) {
    const imp = importProgramJson(legacyPlan, { status: 'active', existingExercises: exercises, now })
    if ('blueprint' in imp) {
      exercises = imp.exercises
      for (const id of Object.keys(programs)) programs[id] = { ...programs[id], status: 'archived' }
      programs[imp.blueprint.id] = imp.blueprint
      activeProgramId = imp.blueprint.id
    }
  }

  const daily_checkins: Record<string, DailyCheckin> = {}
  const weights: Record<string, number> = {}
  if (saved.weights && typeof saved.weights === 'object') {
    for (const [date, lb] of Object.entries(saved.weights as Record<string, number>)) {
      if (typeof lb === 'number' && Number.isFinite(lb) && lb > 0) {
        weights[date] = lb
        daily_checkins[date] = { date, weight_lb: lb, updated_at: now }
      }
    }
  }

  const { workout_logs, set_logs } = convertLegacyLogsToV4(legacyLogs, programs)

  return {
    exercises,
    programs,
    activeProgramId,
    workout_logs,
    set_logs,
    daily_checkins,
    benchmark_logs: [],
    weights,
    logs: legacyLogs,
    theme: (saved.theme === 'dark' || saved.theme === 'light' || saved.theme === 'auto' ? saved.theme : 'dark') as Theme,
  }
}

/** Convert legacy `planId|date` DayLogs into decoupled `workout_logs` + canonical `set_logs`. */
export function convertLegacyLogsToV4(
  legacyLogs: Record<string, DayLog>,
  programs: Record<string, ProgramBlueprint>,
): { workout_logs: Record<string, WorkoutLog>; set_logs: SetLogEntry[] } {
  const workout_logs: Record<string, WorkoutLog> = {}
  const set_logs: SetLogEntry[] = []
  const now = new Date().toISOString()

  for (const [key, d] of Object.entries(legacyLogs)) {
    const [planId, date] = key.split('|')
    if (!date) continue
    const bp = programs[planId]
    const projected = bp ? blueprintToPlan(bp) : undefined
    const planDay = projected?.days.find((pd) => pd.date === date)

    const items: Record<number, WorkoutItemStatus> = {}
    if (d.items) {
      for (const [idxStr, it] of Object.entries(d.items)) {
        const idx = Number(idxStr)
        const planItem = planDay?.items[idx]
        const wFound = planItem?.workout && projected ? workoutOn(projected, planItem.workout, date) : undefined
        const completed_exercises: Record<string, boolean> = {}

        if (it.ex) {
          for (const [exIdxStr, exLog] of Object.entries(it.ex)) {
            const exIdx = Number(exIdxStr)
            const exMeta = wFound?.version.exercises[exIdx]
            const exName = exMeta?.name ?? `Exercise ${exIdx + 1}`
            const exKey = exMeta?.exercise_key ?? normalizeExerciseKey(exName)
            if (exLog.done) completed_exercises[exKey] = true
            if (exLog.sets) {
              exLog.sets.forEach((s, si) => {
                if (s && (s.lb != null || s.reps != null || s.rir != null)) {
                  set_logs.push({
                    id: setLogId(date, exKey, si + 1),
                    workout_log_id: date,
                    date,
                    exercise_key: exKey,
                    exercise_name: exName,
                    set_number: si + 1,
                    weight_lb: s.lb,
                    reps: s.reps,
                    rir: s.rir,
                    completed: true,
                    logged_at: now,
                  })
                }
              })
            }
          }
        }

        items[idx] = {
          status: it.status,
          title: planItem?.title,
          type: planItem?.type,
          miles: it.miles,
          minutes: it.minutes,
          ...(Object.keys(completed_exercises).length ? { completed_exercises } : {}),
        }
      }
    }

    const completed_routines: Record<number, boolean> = { ...(d.routines ?? {}) }
    if (d.spine && completed_routines[0] == null) completed_routines[0] = true

    const statuses = Object.values(items).map((i) => i.status)
    const status: WorkoutLog['status'] = d.finished
      ? statuses.length > 0 && statuses.every((s) => s === 'skipped') ? 'skipped' : 'completed'
      : 'in_progress'

    workout_logs[date] = {
      id: date,
      date,
      program_id: planId || null,
      program_version: bp?.version,
      status,
      completed_routines,
      items,
      ad_hoc_swaps: {},
      note: d.note,
      finished: d.finished,
      updated_at: now,
    }
  }
  return { workout_logs, set_logs }
}

/** Project decoupled `workout_logs[date]` into the legacy `DayLog` shape for progress/calendar helpers. */
export function workoutLogToDayLog(wl?: WorkoutLog): DayLog | undefined {
  if (!wl) return undefined
  const items: Record<number, ItemLog> = {}
  for (const [k, it] of Object.entries(wl.items)) {
    items[Number(k)] = { status: it.status, miles: it.miles, minutes: it.minutes }
  }
  return {
    items,
    routines: wl.completed_routines,
    spine: wl.completed_routines[0] || undefined,
    note: wl.note,
    finished: wl.finished,
  }
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      exercises: SEED.exercises,
      programs: SEED.programs,
      activeProgramId: SEED.activeProgramId,
      workout_logs: {},
      set_logs: [],
      daily_checkins: {},
      benchmark_logs: [],
      weights: {},
      logs: {},
      theme: 'dark',

      importProgram: (raw, mode = 'activate') => {
        const s = get()
        const existingId = raw && typeof raw === 'object' && 'program' in raw && raw.program && typeof raw.program === 'object' && 'id' in raw.program
          ? String((raw.program as { id: unknown }).id)
          : raw && typeof raw === 'object' && 'id' in raw ? String((raw as { id: unknown }).id) : undefined
        const prev = existingId ? s.programs[existingId] : undefined
        const result = importProgramJson(raw, {
          status: mode === 'activate' ? 'active' : 'draft',
          existingVersion: prev?.version ?? 0,
          existingExercises: s.exercises,
        })
        if ('errors' in result) return { ok: false, errors: result.errors }

        const nextPrograms: Record<string, ProgramBlueprint> = { ...s.programs }
        if (mode === 'activate') {
          for (const [id, bp] of Object.entries(nextPrograms)) {
            if (bp.status === 'active') nextPrograms[id] = { ...bp, status: 'archived' }
          }
        }
        // Preserve existing adaptations if updating the same program ID.
        const blueprint: ProgramBlueprint = prev
          ? { ...result.blueprint, adaptations: prev.adaptations }
          : result.blueprint
        nextPrograms[blueprint.id] = blueprint

        set({
          exercises: result.exercises,
          programs: nextPrograms,
          activeProgramId: mode === 'activate' ? blueprint.id : s.activeProgramId,
        })
        return { ok: true, blueprint }
      },

      activateProgram: (programId) => set((s) => {
        if (!s.programs[programId]) return s
        const programs: Record<string, ProgramBlueprint> = {}
        for (const [id, bp] of Object.entries(s.programs)) {
          programs[id] = id === programId
            ? { ...bp, status: 'active' }
            : bp.status === 'active' ? { ...bp, status: 'archived' } : bp
        }
        return { programs, activeProgramId: programId }
      }),

      setProgramStatus: (programId, status) => set((s) => {
        const target = s.programs[programId]
        if (!target) return s
        if (status === 'active') {
          const programs: Record<string, ProgramBlueprint> = {}
          for (const [id, bp] of Object.entries(s.programs)) {
            programs[id] = id === programId
              ? { ...bp, status: 'active' }
              : bp.status === 'active' ? { ...bp, status: 'archived' } : bp
          }
          return { programs, activeProgramId: programId }
        }
        return { programs: { ...s.programs, [programId]: { ...target, status } } }
      }),

      setPlan: (plan) => {
        if (plan == null) {
          get().activateProgram(DEFAULT_PROGRAM_ID)
        } else {
          get().importProgram(plan, 'activate')
        }
      },

      swapExercise: ({ date, scope, workoutKey, fromExerciseKey, toExerciseKey, toExerciseName, prescription, sets }) => set((s) => {
        const now = new Date().toISOString()
        const canonicalKey = toExerciseKey || normalizeExerciseKey(toExerciseName)
        const exercises: Record<string, CanonicalExercise> = s.exercises[canonicalKey]
          ? s.exercises
          : {
              ...s.exercises,
              [canonicalKey]: {
                exercise_key: canonicalKey,
                name: toExerciseName,
                aliases: [toExerciseName],
                muscle_groups: s.exercises[fromExerciseKey]?.muscle_groups ?? [],
              },
            }

        if (scope === 'today') {
          const prog = s.programs[s.activeProgramId]
          const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
          const nextLog: WorkoutLog = {
            ...prevLog,
            ad_hoc_swaps: {
              ...prevLog.ad_hoc_swaps,
              [fromExerciseKey]: {
                from_exercise_key: fromExerciseKey,
                to_exercise_key: canonicalKey,
                to_exercise_name: toExerciseName,
                prescription,
                sets,
              },
            },
            updated_at: now,
          }
          return { exercises, workout_logs: { ...s.workout_logs, [date]: nextLog } }
        }

        // scope === 'future': append non-destructive override on active program blueprint (past dates untouched).
        const prog = s.programs[s.activeProgramId]
        if (!prog) return { exercises }
        const swap: ExerciseSwapOverride = {
          id: `swap-${date}-${fromExerciseKey}-${Date.now()}`,
          scope: 'future',
          from_date: date,
          workout_key: workoutKey,
          from_exercise_key: fromExerciseKey,
          to_exercise_key: canonicalKey,
          to_exercise_name: toExerciseName,
          prescription,
          sets,
          created_at: now,
        }
        const nextProg: ProgramBlueprint = {
          ...prog,
          adaptations: {
            ...prog.adaptations,
            exercise_swaps: [...prog.adaptations.exercise_swaps, swap],
          },
        }
        return { exercises, programs: { ...s.programs, [prog.id]: nextProg } }
      }),

      shiftDay: ({ fromDate, toDate, mode }) => set((s) => {
        if (fromDate === toDate) return s
        const prog = s.programs[s.activeProgramId]
        if (!prog) return s
        const shift: DayShiftOverride = {
          id: `shift-${fromDate}-${toDate}-${Date.now()}`,
          from_date: fromDate,
          to_date: toDate,
          mode,
          created_at: new Date().toISOString(),
        }
        const nextProg: ProgramBlueprint = {
          ...prog,
          adaptations: {
            ...prog.adaptations,
            day_shifts: [...prog.adaptations.day_shifts, shift],
          },
        }
        return { programs: { ...s.programs, [prog.id]: nextProg } }
      }),

      removeDayShift: (shiftId) => set((s) => {
        const prog = s.programs[s.activeProgramId]
        if (!prog) return s
        const nextProg: ProgramBlueprint = {
          ...prog,
          adaptations: {
            ...prog.adaptations,
            day_shifts: prog.adaptations.day_shifts.filter((sh) => sh.id !== shiftId),
          },
        }
        return { programs: { ...s.programs, [prog.id]: nextProg } }
      }),

      applyModifiedVolume: (weekStart, reason = 'Spine/pain guardrail (-1/3 sets)', factor = 2 / 3) => set((s) => {
        const prog = s.programs[s.activeProgramId]
        if (!prog) return s
        const modifier: VolumeModifierOverride = {
          id: `vol-${weekStart}-${Date.now()}`,
          week_start: weekStart,
          week_end: addDaysIso(weekStart, 6),
          factor,
          reason,
          created_at: new Date().toISOString(),
        }
        const existing = (prog.adaptations.volume_modifiers ?? []).filter((m) => m.week_start !== weekStart)
        const nextProg: ProgramBlueprint = {
          ...prog,
          adaptations: {
            ...prog.adaptations,
            volume_modifiers: [...existing, modifier],
          },
        }
        return { programs: { ...s.programs, [prog.id]: nextProg } }
      }),

      removeVolumeModifier: (modifierId) => set((s) => {
        const prog = s.programs[s.activeProgramId]
        if (!prog) return s
        const nextProg: ProgramBlueprint = {
          ...prog,
          adaptations: {
            ...prog.adaptations,
            volume_modifiers: (prog.adaptations.volume_modifiers ?? []).filter((m) => m.id !== modifierId),
          },
        }
        return { programs: { ...s.programs, [prog.id]: nextProg } }
      }),

      logSet: ({ date, exerciseKey, exerciseName, setNumber, weightLb, reps, completed, supersetGroup, swappedFrom }) => set((s) => {
        const now = new Date().toISOString()
        const id = setLogId(date, exerciseKey, setNumber)
        const existingIdx = s.set_logs.findIndex((entry) => entry.id === id)
        const prev = existingIdx >= 0 ? s.set_logs[existingIdx] : undefined

        const weight_lb = weightLb !== undefined ? weightLb : prev?.weight_lb
        const nextReps = reps !== undefined ? reps : prev?.reps
        const entry: SetLogEntry = {
          id,
          workout_log_id: date,
          date,
          exercise_key: exerciseKey,
          exercise_name: exerciseName,
          set_number: setNumber,
          weight_lb,
          reps: nextReps,
          ...(prev?.rir != null ? { rir: prev.rir } : {}), // kept on old entries, no longer logged or shown
          // Sets have no check box: a set is done once it has both a weight and reps.
          completed: completed !== undefined ? completed : weight_lb != null && nextReps != null,
          superset_group: supersetGroup !== undefined ? supersetGroup : prev?.superset_group,
          swapped_from: swappedFrom ?? prev?.swapped_from,
          logged_at: now,
        }

        const set_logs = existingIdx >= 0
          ? s.set_logs.map((x, idx) => (idx === existingIdx ? entry : x))
          : [...s.set_logs, entry]

        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const nextLog: WorkoutLog = { ...prevLog, updated_at: now }
        return { set_logs, workout_logs: { ...s.workout_logs, [date]: nextLog } }
      }),

      toggleExerciseDone: ({ date, itemIndex, exerciseKey, allExerciseKeys }) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const prevItem = prevLog.items[itemIndex] ?? {}
        const prevDone = prevItem.completed_exercises ?? {}
        const wasAll = allExerciseKeys.length > 0 && allExerciseKeys.every((k) => prevDone[k])
        const nextDone = { ...prevDone, [exerciseKey]: !prevDone[exerciseKey] }
        const isAll = allExerciseKeys.length > 0 && allExerciseKeys.every((k) => nextDone[k])
        const nextStatus: Status | undefined = isAll ? 'done' : wasAll && prevItem.status === 'done' ? undefined : prevItem.status
        const nextItem: WorkoutItemStatus = { ...prevItem, completed_exercises: nextDone, status: nextStatus }
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, items: { ...prevLog.items, [itemIndex]: nextItem }, updated_at: now },
          },
        }
      }),

      toggleSupersetDone: (date, itemIndex, group) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const prevItem = prevLog.items[itemIndex] ?? {}
        const ss = { ...(prevItem.superset_completed ?? {}), [group]: !prevItem.superset_completed?.[group] }
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, items: { ...prevLog.items, [itemIndex]: { ...prevItem, superset_completed: ss } }, updated_at: now },
          },
        }
      }),

      updateWorkoutItem: (date, itemIndex, fn) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const nextItem = fn(prevLog.items[itemIndex] ?? {})
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, items: { ...prevLog.items, [itemIndex]: nextItem }, updated_at: now },
          },
        }
      }),

      toggleRoutineLog: (date, routineIndex) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const done = !prevLog.completed_routines[routineIndex]
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: {
              ...prevLog,
              completed_routines: { ...prevLog.completed_routines, [routineIndex]: done },
              updated_at: now,
            },
          },
        }
      }),

      setDayNote: (date, note) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, note: note || undefined, updated_at: now },
          },
        }
      }),

      finishWorkoutDay: (date, count, as = 'done', skip = () => false) => set((s) => {
        const now = new Date().toISOString()
        const prog = s.programs[s.activeProgramId]
        const prevLog = s.workout_logs[date] ?? emptyWorkoutLog(date, s.activeProgramId, prog?.version)
        const items = { ...prevLog.items }
        for (let i = 0; i < count; i++) {
          if (!items[i]?.status && !skip(i)) items[i] = { ...items[i], status: as }
        }
        const statuses = Object.values(items).map((i) => i.status)
        const status: WorkoutLog['status'] = statuses.length > 0 && statuses.every((st) => st === 'skipped') ? 'skipped' : 'completed'
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, items, status, finished: true, updated_at: now },
          },
        }
      }),

      reopenWorkoutDay: (date) => set((s) => {
        const prevLog = s.workout_logs[date]
        if (!prevLog) return s
        return {
          workout_logs: {
            ...s.workout_logs,
            [date]: { ...prevLog, status: 'in_progress', finished: undefined, updated_at: new Date().toISOString() },
          },
        }
      }),

      upsertCheckin: (date, patch) => set((s) => {
        const now = new Date().toISOString()
        const prev = s.daily_checkins[date] ?? { date, updated_at: now }
        const next: DailyCheckin = { ...prev, ...patch, date, updated_at: now }
        const weights = { ...s.weights }
        if (next.weight_lb == null) delete weights[date]
        else weights[date] = next.weight_lb
        return { daily_checkins: { ...s.daily_checkins, [date]: next }, weights }
      }),

      setWeight: (date, lb) => set((s) => {
        const now = new Date().toISOString()
        const weights = { ...s.weights }
        const daily_checkins = { ...s.daily_checkins }
        if (lb == null) {
          delete weights[date]
          if (daily_checkins[date]) {
            const { weight_lb: _drop, ...rest } = daily_checkins[date]
            daily_checkins[date] = { ...rest, date, updated_at: now }
          }
        } else {
          weights[date] = lb
          daily_checkins[date] = { ...(daily_checkins[date] ?? { date }), weight_lb: lb, updated_at: now }
        }
        return { weights, daily_checkins }
      }),

      addBenchmark: (entry) => set((s) => ({
        benchmark_logs: [
          ...s.benchmark_logs,
          { ...entry, id: `bm-${entry.date}-${entry.type}-${Date.now()}` },
        ].sort((a, b) => b.date.localeCompare(a.date)),
      })),

      recordTimeTrial: (date, itemIndex, item, seconds) => {
        get().updateWorkoutItem(date, itemIndex, (l) => ({ ...l, status: 'done', minutes: Math.round(seconds / 6) / 10, title: item.title, type: item.type }))
        const vo2 = item.benchmark === 'run_1_5mi' ? estimate1_5MileVo2max(seconds) : null
        set((s) => ({
          benchmark_logs: [
            ...s.benchmark_logs.filter((b) => !(b.date === date && b.type === item.benchmark)),
            {
              id: `bm-${date}-${item.benchmark}`, date, type: item.benchmark,
              metric: TIMED_BENCHMARKS[item.benchmark].metric, value: seconds, unit: 's',
              ...(vo2 != null ? { secondary: { est_vo2max: vo2 } } : {}),
            },
          ].sort((a, b) => b.date.localeCompare(a.date)),
        }))
      },

      deleteBenchmark: (id) => set((s) => ({
        benchmark_logs: s.benchmark_logs.filter((b) => b.id !== id),
      })),

      setTheme: (theme) => set({ theme }),

      restoreV2: (data) => {
        const weights: Record<string, number> = {}
        for (const [date, c] of Object.entries(data.daily_checkins)) {
          if (c.weight_lb != null) weights[date] = c.weight_lb
        }
        // Ensure seeded programs exist even if absent from backup; retired ones stay out.
        const restored = { ...data.programs }
        for (const [id, bp] of Object.entries(SEED.programs)) {
          if (!restored[id]) restored[id] = { ...bp, status: 'archived' }
        }
        const activeProgramId = restored[data.activeProgramId] && !RETIRED_PROGRAM_IDS.includes(data.activeProgramId) ? data.activeProgramId : SEED.activeProgramId
        const programs = withLatestSeed(withoutRetired(restored, activeProgramId))
        set({
          exercises: { ...SEED.exercises, ...data.exercises },
          programs,
          activeProgramId,
          workout_logs: data.workout_logs,
          set_logs: data.set_logs,
          daily_checkins: data.daily_checkins,
          benchmark_logs: data.benchmark_logs,
          weights,
        })
      },

      restore: ({ plan, logs, weights }) => {
        const migrated = migrateSaved({ plan, logs, weights, theme: get().theme }, 3)
        set({
          exercises: migrated.exercises ?? SEED.exercises,
          programs: migrated.programs ?? SEED.programs,
          activeProgramId: migrated.activeProgramId ?? SEED.activeProgramId,
          workout_logs: migrated.workout_logs ?? {},
          set_logs: migrated.set_logs ?? [],
          daily_checkins: migrated.daily_checkins ?? {},
          benchmark_logs: migrated.benchmark_logs ?? [],
          weights: migrated.weights ?? {},
        })
      },
    }),
    {
      name: STORE_KEY,
      version: 7,
      migrate: (saved, from) => migrateSaved((saved ?? {}) as Record<string, unknown>, from) as State,
      storage: createJSONStorage(() => localStorage),
      // On every load, an updated bundled plan file replaces the saved copy of it.
      merge: (persisted, current) => {
        const merged = { ...current, ...(persisted as Partial<State>) }
        return { ...merged, programs: withLatestSeed(merged.programs) }
      },
      partialize: (s) => ({
        exercises: s.exercises,
        programs: s.programs,
        activeProgramId: s.activeProgramId,
        workout_logs: s.workout_logs,
        set_logs: s.set_logs,
        daily_checkins: s.daily_checkins,
        benchmark_logs: s.benchmark_logs,
        weights: s.weights,
        theme: s.theme,
      }),
    },
  ),
)

/** Active ProgramBlueprint in use. */
export const useActiveBlueprint = (): ProgramBlueprint =>
  useStore((s) => s.programs[s.activeProgramId] ?? SEED.programs[SEED.activeProgramId])

/** Projected Durata Plan for the active program (cached per blueprint reference). */
export const usePlan = (): Plan => blueprintToPlan(useActiveBlueprint())

export const bundledPlan = (): Plan => SEED.defaultPlan
export const seededPrograms = (): Record<string, ProgramBlueprint> => SEED.programs
export const routineDone = (log: WorkoutLog | undefined, index: number) => !!log?.completed_routines?.[index]
