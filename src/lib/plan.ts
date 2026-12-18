/**
 * A training plan, as a file: every dated day with its activities, plus the workouts, targets and notes those days
 * refer to. The format is documented in docs/plan-format.md (also shown in Settings, for Claude to write new plans in).
 */
export type ItemType = 'run' | 'strength' | 'bike' | 'hike' | 'mobility' | 'race' | 'other'
export const ITEM_TYPES: ItemType[] = ['run', 'strength', 'bike', 'hike', 'mobility', 'race', 'other']

export interface PlanItem {
  type: ItemType
  title: string
  miles?: number
  /** Planned time in minutes (a long run's 1:12 is 72). */
  minutes?: number
  /** Extra detail: "+ strides", "6×60 s", "light". */
  detail?: string
  fuel?: string
  /** For strength: the key of a workout in `workouts`. */
  workout?: string
  /** Optional work (a PM session): the day counts as done without it. */
  optional?: boolean
  /** A timed test: Today asks for the time and saves it as a benchmark. */
  benchmark?: TimedBenchmark
  /** Extra coaching or structure detail shown under the title. */
  note?: string
}

/** Timed tests a plan item can ask for; the time is saved as a benchmark, in seconds. */
export type TimedBenchmark = 'run_1_5mi' | 'row_2k' | 'murph'
export const TIMED_BENCHMARKS: Record<TimedBenchmark, { metric: string; placeholder: string }> = {
  run_1_5mi: { metric: '1.5-mile run', placeholder: '11.30' },
  row_2k: { metric: '2,000 m row', placeholder: '7.45' },
  murph: { metric: 'Murph', placeholder: '55.00' },
}

export interface PlanDay {
  date: string
  label?: string
  /** A key of `targets`. */
  target?: string
  items: PlanItem[]
  /** This day's meals, when they change day to day (replaces the target's and the plan's). */
  meals?: Meal[]
  /** Indices into `routines` that apply on this specific day (overrides default daily/session matching). */
  routines?: number[]
}

export interface Target {
  label?: string
  kcal?: number
  protein?: number
  carbs?: number | string
  fat?: number
  note?: string
  /** What to eat on days with this target (replaces the plan's `food.meals`). */
  meals?: Meal[]
  /** Extra food notes for these days, shown after the plan's. */
  notes?: string[]
}

/** A meal: "Breakfast" and what's in it. */
export interface Meal {
  name: string
  food?: string
  /** What this day adds to it: "1 banana", "2 cups rice". */
  add?: string
}

export interface Exercise {
  name: string
  prescription: string
  /** How many sets to log. */
  sets: number
  /** Canonical exercise key linking history & PRs across plans (e.g. "trap_bar_deadlift"). */
  exercise_key?: string
  /** Optional superset grouping badge (e.g. "SS-1"). */
  superset_group?: string | null
  /** Rest between sets in seconds. */
  rest_sec?: number
  /** Deload work sets when the week is a deload week. */
  deload_sets?: number
  /** Optional coaching, station, rest, or progression note shown when logging sets. */
  note?: string
}

export interface WorkoutVersion {
  label: string
  start: string
  end: string
  note?: string
  exercises: Exercise[]
}

export interface Workout {
  name: string
  focus?: string
  /** A few characters for calendar cells ("Big", "Athl"). */
  short?: string
  notes?: string[]
  versions: WorkoutVersion[]
}

export interface Week {
  number: number
  /** The Monday it starts. */
  start: string
  miles?: number
  long?: string
  goalLb?: number
  down?: boolean
  /** A test week (retake the baseline tests). */
  test?: boolean
}

/**
 * A routine: the warm-up before sessions, nightly breathwork. `daily`: every day, rest days too. `start`/`end`: only
 * on those dates.
 */
export interface Routine {
  name: string
  minutes?: number
  when?: string
  daily?: boolean
  start?: string
  end?: string
  steps: string[]
}

export interface Phase {
  name: string
  start: string
  end: string
  summary?: string
}

export interface Note {
  title: string
  start?: string
  end?: string
  bullets: string[]
}

export interface Plan {
  format: 'durata-plan'
  version: 1
  id: string
  name: string
  description?: string
  start: string
  end: string
  /** The day it all builds to; `label` heads its card ("Race day" without one). */
  race?: { date: string; name: string; detail?: string; label?: string }
  phases: Phase[]
  weeks: Week[]
  targets: Record<string, Target>
  workouts: Record<string, Workout>
  /** One routine (older plans); `routines` takes several. */
  routine?: Routine
  routines?: Routine[]
  /** The diet shown on every day: meals (unless a day's target has its own) and notes. Shown, not tracked. */
  food?: { meals?: Meal[]; notes?: string[]; /** What's in each meal, by its name, for meals listed without `food`. */ recipes?: Record<string, string> }
  effort?: { term: string; meaning: string }[]
  notes?: Note[]
  days: PlanDay[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const isStrList = (v: unknown) => Array.isArray(v) && v.every(isStr)
const isMeals = (v: unknown) => Array.isArray(v) && v.every((m) => isObj(m) && isStr(m.name) && (m.food == null || typeof m.food === 'string') && (m.add == null || typeof m.add === 'string'))

/**
 * Check a plan file. Returns the plan, or the problems found (each with where it is), so a file from Claude that's a
 * little off says exactly what to fix instead of half-loading.
 */
export function checkPlan(raw: unknown): { plan: Plan } | { errors: string[] } {
  const errors: string[] = []
  const err = (at: string, msg: string) => { if (errors.length < 30) errors.push(`${at}: ${msg}`) }
  if (!isObj(raw)) return { errors: ['The file is not a plan (expected a JSON object).'] }
  const p = raw
  if (p.format !== 'durata-plan') err('format', 'must be "durata-plan"')
  if (p.version !== 1) err('version', 'must be 1')
  if (!isStr(p.id)) err('id', 'is missing')
  if (!isStr(p.name)) err('name', 'is missing')
  if (!isDate(p.start)) err('start', 'must be a date like 2026-11-16')
  if (!isDate(p.end)) err('end', 'must be a date like 2027-05-09')
  const targets = isObj(p.targets) ? p.targets : (err('targets', 'must be an object (it can be empty: {})'), {})
  for (const [k, t] of Object.entries(targets)) {
    if (!isObj(t)) { err(`targets.${k}`, 'must be an object'); continue }
    for (const f of ['kcal', 'protein', 'fat'] as const) if (t[f] != null && !isNum(t[f])) err(`targets.${k}.${f}`, 'must be a number')
    if (t.carbs != null && !isNum(t.carbs) && !isStr(t.carbs)) err(`targets.${k}.carbs`, 'must be a number or text like "720–810"')
    if (t.meals != null && !isMeals(t.meals)) err(`targets.${k}.meals`, 'must be a list of { name, food }')
    if (t.notes != null && !isStrList(t.notes)) err(`targets.${k}.notes`, 'must be a list of text')
  }
  const workouts = isObj(p.workouts) ? p.workouts : (err('workouts', 'must be an object (it can be empty: {})'), {})
  for (const [k, w] of Object.entries(workouts)) {
    const at = `workouts.${k}`
    if (!isObj(w)) { err(at, 'must be an object'); continue }
    if (!isStr(w.name)) err(`${at}.name`, 'is missing')
    if (w.short != null && !(isStr(w.short) && w.short.length <= 8)) err(`${at}.short`, 'must be text of 8 characters or fewer')
    if (w.notes != null && !isStrList(w.notes)) err(`${at}.notes`, 'must be a list of text')
    if (!Array.isArray(w.versions) || !w.versions.length) { err(`${at}.versions`, 'needs at least one version'); continue }
    w.versions.forEach((v, i) => {
      const vat = `${at}.versions[${i}]`
      if (!isObj(v)) return err(vat, 'must be an object')
      if (!isStr(v.label)) err(`${vat}.label`, 'is missing')
      if (!isDate(v.start) || !isDate(v.end)) err(vat, 'needs start and end dates')
      if (!Array.isArray(v.exercises) || !v.exercises.length) return err(`${vat}.exercises`, 'needs at least one exercise')
      v.exercises.forEach((e, j) => {
        if (!isObj(e) || !isStr(e.name) || !isStr(e.prescription)) err(`${vat}.exercises[${j}]`, 'needs a name and a prescription')
        else {
          if (!Number.isInteger(e.sets) || (e.sets as number) < 1 || (e.sets as number) > 20) err(`${vat}.exercises[${j}].sets`, 'must be a whole number from 1 to 20')
          if (e.note != null && typeof e.note !== 'string') err(`${vat}.exercises[${j}].note`, 'must be text')
        }
      })
    })
  }
  if (!Array.isArray(p.phases)) err('phases', 'must be a list (it can be empty)')
  else p.phases.forEach((ph, i) => { if (!isObj(ph) || !isStr(ph.name) || !isDate(ph.start) || !isDate(ph.end)) err(`phases[${i}]`, 'needs a name, start and end') })
  if (!Array.isArray(p.weeks)) err('weeks', 'must be a list (it can be empty)')
  else p.weeks.forEach((w, i) => {
    if (!isObj(w) || !Number.isInteger(w.number) || !isDate(w.start)) return err(`weeks[${i}]`, 'needs a number and a start date')
    for (const f of ['miles', 'goalLb'] as const) if (w[f] != null && !isNum(w[f])) err(`weeks[${i}].${f}`, 'must be a number')
  })
  if (p.notes != null) {
    if (!Array.isArray(p.notes)) err('notes', 'must be a list')
    else p.notes.forEach((n, i) => { if (!isObj(n) || !isStr(n.title) || !isStrList(n.bullets)) err(`notes[${i}]`, 'needs a title and a list of bullets') })
  }
  const checkRoutine = (r: unknown, at: string) => {
    if (!isObj(r) || !isStr(r.name) || !isStrList(r.steps)) return err(at, 'needs a name and a list of steps')
    if (r.daily != null && typeof r.daily !== 'boolean') err(`${at}.daily`, 'must be true or false')
    for (const f of ['start', 'end'] as const) if (r[f] != null && !isDate(r[f])) err(`${at}.${f}`, 'must be a date like 2026-11-16')
  }
  if (p.routine != null) checkRoutine(p.routine, 'routine')
  if (p.food != null) {
    if (!isObj(p.food)) err('food', 'must be an object')
    else {
      if (p.food.meals != null && !isMeals(p.food.meals)) err('food.meals', 'must be a list of { name, food }')
      if (p.food.notes != null && !isStrList(p.food.notes)) err('food.notes', 'must be a list of text')
      if (p.food.recipes != null && !(isObj(p.food.recipes) && Object.values(p.food.recipes).every(isStr))) err('food.recipes', 'must map meal names to text')
    }
  }
  if (p.routines != null) {
    if (!Array.isArray(p.routines)) err('routines', 'must be a list')
    else p.routines.forEach((r, i) => checkRoutine(r, `routines[${i}]`))
  }
  const routineCount = Array.isArray(p.routines) ? p.routines.length : p.routine != null ? 1 : 0
  if (p.effort != null && (!Array.isArray(p.effort) || !p.effort.every((e) => isObj(e) && isStr(e.term) && isStr(e.meaning)))) err('effort', 'must be a list of { term, meaning }')
  if (!Array.isArray(p.days) || !p.days.length) err('days', 'needs at least one day')
  else {
    const seen = new Set<string>()
    p.days.forEach((d, i) => {
      const at = `days[${i}]`
      if (!isObj(d) || !isDate(d.date)) return err(at, 'needs a date like 2026-11-16')
      const dat = `day ${d.date}`
      if (seen.has(d.date)) err(dat, 'is listed twice')
      seen.add(d.date)
      if (d.target != null && !(isStr(d.target) && d.target in targets)) err(`${dat}.target`, `"${String(d.target)}" isn't in targets`)
      if (d.meals != null && !isMeals(d.meals)) err(`${dat}.meals`, 'must be a list of { name, food, add }')
      if (d.routines != null && !(Array.isArray(d.routines) && d.routines.every((idx) => Number.isInteger(idx) && (idx as number) >= 0 && (idx as number) < routineCount))) {
        err(`${dat}.routines`, 'must be a list of routine indices')
      }
      if (!Array.isArray(d.items)) return err(`${dat}.items`, 'must be a list (empty for a rest day)')
      d.items.forEach((it, j) => {
        const iat = `${dat}.items[${j}]`
        if (!isObj(it)) return err(iat, 'must be an object')
        if (!ITEM_TYPES.includes(it.type as ItemType)) err(`${iat}.type`, `must be one of ${ITEM_TYPES.join(', ')}`)
        if (!isStr(it.title)) err(`${iat}.title`, 'is missing')
        for (const f of ['miles', 'minutes'] as const) if (it[f] != null && !isNum(it[f])) err(`${iat}.${f}`, 'must be a number')
        if (it.workout != null && !(isStr(it.workout) && it.workout in workouts)) err(`${iat}.workout`, `"${String(it.workout)}" isn't in workouts`)
        if (it.optional != null && typeof it.optional !== 'boolean') err(`${iat}.optional`, 'must be true or false')
        if (it.benchmark != null && !(isStr(it.benchmark) && it.benchmark in TIMED_BENCHMARKS)) err(`${iat}.benchmark`, `must be one of ${Object.keys(TIMED_BENCHMARKS).join(', ')}`)
        if (it.note != null && typeof it.note !== 'string') err(`${iat}.note`, 'must be text')
      })
    })
  }
  if (errors.length) return { errors }
  const plan = raw as unknown as Plan
  return { plan: { ...plan, days: [...plan.days].sort((a, b) => a.date.localeCompare(b.date)) } }
}

const inRange = (date: string, start?: string, end?: string) => (!start || date >= start) && (!end || date <= end)

export const dayOf = (plan: Plan, date: string): PlanDay | undefined => plan.days.find((d) => d.date === date)
export const phaseOf = (plan: Plan, date: string) => plan.phases.find((p) => inRange(date, p.start, p.end))
export const weekOf = (plan: Plan, date: string) => [...plan.weeks].reverse().find((w) => w.start <= date && date <= addDaysIso(w.start, 6))
export const targetOf = (plan: Plan, day?: PlanDay): Target | undefined => (day?.target ? plan.targets[day.target] : undefined)
/** The version of a workout that applies on a date (the last one started, when none covers it). */
export function workoutOn(plan: Plan, key: string, date: string): { workout: Workout; version: WorkoutVersion } | undefined {
  const workout = plan.workouts[key]
  if (!workout) return undefined
  const version = workout.versions.find((v) => inRange(date, v.start, v.end)) ?? [...workout.versions].reverse().find((v) => v.start <= date) ?? workout.versions[0]
  return { workout, version }
}
/** Notes that apply on a date: the whole-plan ones, and those whose dates cover it. */
export const notesOn = (plan: Plan, date: string) => (plan.notes ?? []).filter((n) => inRange(date, n.start, n.end))

export function addDaysIso(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The plan's routines (an older plan's single `routine` is the first). */
export const routinesOf = (plan: Plan): Routine[] => plan.routines ?? (plan.routine ? [plan.routine] : [])
/**
 * The routines for a day, with their index (what the log keeps): when a day specifies `routines`, only those show;
 * otherwise daily ones show on every plan day and the rest on days with a session; each only within its dates.
 */
export function routinesOn(plan: Plan, day: PlanDay | undefined): { routine: Routine; index: number }[] {
  if (!day) return []
  const list = routinesOf(plan)
  if (day.routines != null) {
    return day.routines
      .filter((index) => index >= 0 && index < list.length)
      .map((index) => ({ routine: list[index], index }))
      .filter(({ routine: r }) => inRange(day.date, r.start, r.end))
  }
  const session = day.items.some((i) => i.type !== 'race')
  return list.map((routine, index) => ({ routine, index }))
    .filter(({ routine: r }) => (r.daily || session) && inRange(day.date, r.start, r.end))
}

/** Every week of the plan, Monday to Sunday: its numbered weeks, and unnumbered ones (number 0) around them. */
export function calendarWeeks(plan: Plan): Week[] {
  const first = plan.days[0]?.date ?? plan.start
  let monday = addDaysIso(first, -((new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7))
  const out: Week[] = []
  for (; monday <= plan.end; monday = addDaysIso(monday, 7)) out.push(plan.weeks.find((w) => w.start === monday) ?? { number: 0, start: monday })
  return out
}

/** What to eat on a day: its target's meals (or the plan's), and the plan's food notes then the target's. */
export function foodOn(plan: Plan, day: PlanDay | undefined): { meals: Meal[]; notes: string[] } {
  const t = targetOf(plan, day)
  // A day outside the plan's eating (a bridge week, recovery) has no target and no meals of its own: nothing to show.
  if (!day || (!t && !day.meals)) return { meals: [], notes: [] }
  const recipes = plan.food?.recipes ?? {}
  const meals = (day.meals ?? t?.meals ?? plan.food?.meals ?? []).map((m) => (m.food == null && Object.hasOwn(recipes, m.name) ? { ...m, food: recipes[m.name] } : m))
  return { meals, notes: [...(plan.food?.notes ?? []), ...(t?.notes ?? [])] }
}
