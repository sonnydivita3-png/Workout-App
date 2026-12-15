import { normalizeExerciseKey, stripSupersetPrefix, upsertExercisesFromBlueprint } from './exercises'
import { addDaysIso, checkPlan, type Exercise, type ItemType, type Meal, type Note, type Plan, type PlanDay, type PlanItem, type Routine, type Target, type Week, type Workout, type WorkoutVersion } from './plan'
import type {
  AdHocSwap,
  CanonicalExercise,
  ExerciseSwapOverride,
  NormalizedConditioningTemplate,
  NormalizedExercise,
  NormalizedProgramFile,
  NormalizedWorkoutTemplate,
  ProgramBlueprint,
  ProgramStatus,
  VolumeModifierOverride,
} from './schema'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isPosNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

interface WorkoutFamilyMeta {
  key: string
  name: string
  short: string
  focus: string
  itemType: ItemType
}

const WORKOUT_FAMILIES: Record<string, WorkoutFamilyMeta> = {
  lower_a: { key: 'LA', name: 'Lower A · heavy', short: 'Low A', focus: 'Monday · Heavy strength', itemType: 'strength' },
  upper_a: { key: 'UA', name: 'Upper A · push', short: 'Up A', focus: 'Tuesday · Push + right-scapular control', itemType: 'strength' },
  wed_thoracic_core: { key: 'TC', name: 'Thoracic mobility & core', short: 'Spine', focus: 'Wednesday · Posture & curve-specific core', itemType: 'mobility' },
  lower_b: { key: 'LB', name: 'Lower B · unilateral', short: 'Low B', focus: 'Thursday · Hypertrophy & unilateral', itemType: 'strength' },
  upper_b: { key: 'UB', name: 'Upper B · pull', short: 'Up B', focus: 'Friday · Pull + arms & posture', itemType: 'strength' },
  sat_athletic_mobility: { key: 'Sat', name: 'Athletic finisher & mobility', short: 'Athl', focus: 'Saturday · Power & thoracic flexibility', itemType: 'strength' },
}

const PHASE_NUTRITION_KEYS: Record<number, string> = {
  1: 'phase_1_cut',
  2: 'phase_2_cut',
  3: 'phase_3_final_cut',
  4: 'phase_4_reverse_and_recomp',
}

const RULE_LABELS: Record<string, string> = {
  weight_trend_cut: 'Cut weight trend',
  weight_trend_recomp: 'Recomp weight trend',
  fatigue: 'Fatigue',
  stalled_lift: 'Stalled lift',
  pain_modification: 'Pain modification',
  medical_red_flags: 'Medical red flags',
  scoliosis_monitoring: 'Scoliosis monitoring',
}

/** Detect normalized v1.1 program JSON (`data/durata-cut-vo2max-spine-48wk.json` format). */
export function isNormalizedProgramFile(raw: unknown): raw is NormalizedProgramFile {
  return isObj(raw) && typeof raw.schema_version === 'string' && isObj(raw.program)
}

/** Validate a normalized v1.1 program JSON including cross-template referential integrity. */
export function validateNormalizedProgram(raw: unknown): { file: NormalizedProgramFile } | { errors: string[] } {
  const errors: string[] = []
  const err = (at: string, msg: string) => { if (errors.length < 30) errors.push(`${at}: ${msg}`) }
  if (!isObj(raw)) return { errors: ['The file is not a valid JSON object.'] }
  if (!isStr(raw.schema_version)) err('schema_version', 'is missing')
  if (!isObj(raw.program)) return { errors: [...errors, 'program: must be an object'] }

  const p = raw.program
  if (!isStr(p.id)) err('program.id', 'is missing')
  if (!isStr(p.name)) err('program.name', 'is missing')
  if (!isDate(p.start_date)) err('program.start_date', 'must be a date like 2026-12-14')
  if (!Number.isInteger(p.duration_weeks) || (p.duration_weeks as number) < 1) err('program.duration_weeks', 'must be a positive whole number')

  const warmups = isObj(p.warmup_templates) ? p.warmup_templates : (err('program.warmup_templates', 'must be an object'), {})
  for (const [k, w] of Object.entries(warmups)) {
    if (!isObj(w) || !isStr(w.name) || !isPosNum(w.duration_min) || !Array.isArray(w.items) || !w.items.length) {
      err(`program.warmup_templates.${k}`, 'needs name, duration_min, and non-empty items')
    }
  }

  const workouts = isObj(p.workout_templates) ? p.workout_templates : (err('program.workout_templates', 'must be an object'), {})
  for (const [k, wt] of Object.entries(workouts)) {
    const at = `program.workout_templates.${k}`
    if (!isObj(wt) || !isStr(wt.name) || !Array.isArray(wt.exercises) || !wt.exercises.length) {
      err(at, 'needs name and non-empty exercises')
      continue
    }
    if (wt.warmup_template_id != null && !(isStr(wt.warmup_template_id) && wt.warmup_template_id in warmups)) {
      err(`${at}.warmup_template_id`, `"${String(wt.warmup_template_id)}" isn't in warmup_templates`)
    }
    wt.exercises.forEach((ex, idx) => {
      const eat = `${at}.exercises[${idx}]`
      if (!isObj(ex) || !isStr(ex.name) || !isStr(ex.reps)) return err(eat, 'needs name and reps')
      if (!Number.isInteger(ex.work_sets) || (ex.work_sets as number) < 1 || (ex.work_sets as number) > 20) err(`${eat}.work_sets`, 'must be a whole number from 1 to 20')
      if (ex.deload_work_sets != null && (!Number.isInteger(ex.deload_work_sets) || (ex.deload_work_sets as number) < 1 || (ex.deload_work_sets as number) > 20)) {
        err(`${eat}.deload_work_sets`, 'must be a whole number from 1 to 20')
      }
    })
  }

  const conds = isObj(p.conditioning_templates) ? p.conditioning_templates : (err('program.conditioning_templates', 'must be an object'), {})
  for (const [k, c] of Object.entries(conds)) {
    if (!isObj(c) || !isStr(c.name) || !isStr(c.modality) || !isPosNum(c.duration_min)) {
      err(`program.conditioning_templates.${k}`, 'needs name, modality, and duration_min')
    }
  }

  if (!Array.isArray(p.phases)) err('program.phases', 'must be a list')
  if (!Array.isArray(p.weeks) || !p.weeks.length) {
    err('program.weeks', 'needs at least one week')
  } else {
    const seenDates = new Set<string>()
    p.weeks.forEach((w, wi) => {
      const wat = `program.weeks[${wi}]`
      if (!isObj(w) || !Number.isInteger(w.week_number) || !isDate(w.start_date) || !Array.isArray(w.days) || !w.days.length) {
        return err(wat, 'needs week_number, start_date, and days')
      }
      w.days.forEach((d, di) => {
        const dat = `${wat}.days[${di}]`
        if (!isObj(d) || !isDate(d.date)) return err(dat, 'needs a valid date')
        if (seenDates.has(d.date)) err(`day ${d.date}`, 'is listed twice')
        seenDates.add(d.date)
        if (!isStr(d.am_workout_id) || !(d.am_workout_id in workouts)) {
          err(`day ${d.date}.am_workout_id`, `"${String(d.am_workout_id)}" isn't in workout_templates`)
        }
        if (d.am_conditioning_id != null && !(isStr(d.am_conditioning_id) && d.am_conditioning_id in conds)) {
          err(`day ${d.date}.am_conditioning_id`, `"${String(d.am_conditioning_id)}" isn't in conditioning_templates`)
        }
        if (d.calorie_target_kcal != null && !isPosNum(d.calorie_target_kcal)) {
          err(`day ${d.date}.calorie_target_kcal`, 'must be a number')
        }
      })
    })
  }

  if (errors.length) return { errors }
  return { file: raw as unknown as NormalizedProgramFile }
}

/** Import either a normalized v1.1 program JSON or a legacy `durata-plan` v1 JSON into a versioned ProgramBlueprint. */
export function importProgramJson(
  raw: unknown,
  opts: {
    status?: ProgramStatus
    existingVersion?: number
    existingExercises?: Record<string, CanonicalExercise>
    now?: string
  } = {},
): { blueprint: ProgramBlueprint; exercises: Record<string, CanonicalExercise>; plan: Plan } | { errors: string[] } {
  const importedAt = opts.now ?? new Date().toISOString()
  const version = (opts.existingVersion ?? 0) + 1
  const status = opts.status ?? 'active'

  if (isNormalizedProgramFile(raw)) {
    const validated = validateNormalizedProgram(raw)
    if ('errors' in validated) return validated
    const { program } = validated.file
    const allDays = program.weeks.flatMap((w) => w.days).sort((a, b) => a.date.localeCompare(b.date))
    const start = allDays[0]?.date ?? program.start_date
    const end = allDays.at(-1)?.date ?? addDaysIso(start, program.duration_weeks * 7 - 1)

    // Ensure every exercise in every template carries a canonical `exercise_key`.
    const workoutTemplates: Record<string, NormalizedWorkoutTemplate> = {}
    for (const [k, wt] of Object.entries(program.workout_templates)) {
      workoutTemplates[k] = {
        ...wt,
        exercises: wt.exercises.map((ex) => ({
          ...ex,
          exercise_key: ex.exercise_key || normalizeExerciseKey(ex.name),
        })),
      }
    }

    const snap = program.athlete_snapshot
    const descParts = [
      `${program.duration_weeks} weeks`,
      snap?.starting_weight_lb != null && snap?.target_body_fat_pct != null ? `${snap.starting_weight_lb} lb → ~${snap.target_body_fat_pct}% BF` : '',
      program.gym_facility ?? '',
    ].filter(Boolean)

    const blueprint: ProgramBlueprint = {
      id: program.id,
      version,
      status,
      imported_at: importedAt,
      source_kind: 'normalized-v1',
      name: program.name,
      description: descParts.join(' · ') || undefined,
      goal: program.goal,
      priority_order: program.priority_order,
      start_date: start,
      end_date: end,
      duration_weeks: program.duration_weeks,
      gym_facility: program.gym_facility,
      athlete_snapshot: program.athlete_snapshot,
      phases: program.phases,
      nutrition_tiers: program.nutrition_tiers ?? {},
      warmup_templates: program.warmup_templates,
      workout_templates: workoutTemplates,
      conditioning_templates: program.conditioning_templates,
      benchmark_tests: program.benchmark_tests ?? [],
      auto_regulation_rules: program.auto_regulation_rules ?? {},
      weeks: program.weeks,
      adaptations: { exercise_swaps: [], day_shifts: [] },
    }

    const projected = blueprintToPlan(blueprint)
    const checked = checkPlan(projected)
    if ('errors' in checked) return checked
    const exercises = upsertExercisesFromBlueprint(opts.existingExercises ?? {}, blueprint)
    return { blueprint, exercises, plan: checked.plan }
  }

  // Legacy `durata-plan` v1 format.
  const checked = checkPlan(raw)
  if ('errors' in checked) return checked
  const enrichedWorkouts: Record<string, Workout> = {}
  for (const [wk, workout] of Object.entries(checked.plan.workouts)) {
    enrichedWorkouts[wk] = {
      ...workout,
      versions: workout.versions.map((v) => ({
        ...v,
        exercises: v.exercises.map((ex) => ({
          ...ex,
          exercise_key: ex.exercise_key || normalizeExerciseKey(ex.name),
        })),
      })),
    }
  }
  const legacyPlan: Plan = { ...checked.plan, workouts: enrichedWorkouts }
  const blueprint: ProgramBlueprint = {
    id: legacyPlan.id,
    version,
    status,
    imported_at: importedAt,
    source_kind: 'durata-plan-v1',
    name: legacyPlan.name,
    description: legacyPlan.description,
    start_date: legacyPlan.start,
    end_date: legacyPlan.end,
    duration_weeks: legacyPlan.weeks.length || Math.max(1, Math.ceil(legacyPlan.days.length / 7)),
    phases: legacyPlan.phases.map((ph, i) => ({
      phase_number: i + 1,
      name: ph.name,
      start_week: 1,
      end_week: Math.max(1, legacyPlan.weeks.length),
      focus: ph.summary ?? '',
      deload_weeks: [],
      test_weeks: [],
    })),
    nutrition_tiers: {},
    warmup_templates: {},
    workout_templates: {},
    conditioning_templates: {},
    benchmark_tests: [],
    auto_regulation_rules: {},
    weeks: [],
    legacy_plan: legacyPlan,
    adaptations: { exercise_swaps: [], day_shifts: [] },
  }
  const exercises = upsertExercisesFromBlueprint(opts.existingExercises ?? {}, blueprint)
  return { blueprint, exercises, plan: blueprintToPlan(blueprint) }
}

function parseTemplateFamily(templateId: string): { base: string; phase?: number } {
  const m = /^(.+)_p(\d+)$/.exec(templateId)
  return m ? { base: m[1], phase: Number(m[2]) } : { base: templateId }
}

function formatPrescription(ex: NormalizedExercise): string {
  const wuMatch = ex.warmup_sets ? /^(\d+\s*WU)\b/i.exec(ex.warmup_sets) : null
  const wu = wuMatch ? `${wuMatch[1].toUpperCase()} + ` : ''
  const rawReps = ex.reps
    .replace(' (LEFT side only)', ' left')
    .replace(' per stretch', '')
    .replace(' hold', '')
    .replace(/-/g, '–')
  const ea = ex.per_side ? ' ea' : ''
  return `${wu}${ex.work_sets} × ${rawReps}${ea}`
}

function formatExerciseNote(ex: NormalizedExercise): string | undefined {
  const meta = [
    ex.warmup_sets ? `Warm-up: ${ex.warmup_sets}` : '',
    ex.target_rir && ex.target_rir !== 'N/A' ? `RIR ${ex.target_rir}` : '',
    ex.rest_sec > 0 ? `Rest ${ex.rest_sec} s` : '',
    ex.deload_work_sets !== ex.work_sets ? `Deload: ${ex.deload_work_sets} sets` : '',
  ].filter(Boolean).join(' · ')
  const lines = [
    meta,
    ex.station_note ? `Station: ${ex.station_note}` : '',
    ex.progression_rule ? `Progression: ${ex.progression_rule}` : '',
    ex.notes ?? '',
  ].filter(Boolean)
  return lines.length ? lines.join('\n') : undefined
}

function mapExercise(ex: NormalizedExercise): Exercise {
  const note = formatExerciseNote(ex)
  return {
    name: ex.superset_group ? `${ex.superset_group} · ${ex.name}` : ex.name,
    prescription: formatPrescription(ex),
    sets: ex.work_sets,
    exercise_key: ex.exercise_key || normalizeExerciseKey(ex.name),
    superset_group: ex.superset_group,
    target_rir: ex.target_rir,
    rest_sec: ex.rest_sec,
    deload_sets: ex.deload_work_sets,
    ...(note ? { note } : {}),
  }
}

function conditioningType(modality: string): ItemType {
  if (modality === 'bike' || modality === 'incline_walk_or_bike' || modality === 'bike_or_walk') return 'bike'
  if (modality.startsWith('run')) return 'run'
  return 'other'
}

function cleanConditioningTitle(name: string): string {
  return name.replace(/\s*\(\d+\s*min\)\s*$/i, '').replace(/\s*—\s*/g, ' · ').trim()
}

function shortSaturdaySummary(condId: string | null, cond?: NormalizedConditioningTemplate): string | undefined {
  if (!condId || !cond) return undefined
  if (condId === 'vo2_cooper_12m_test') return 'Cooper test'
  const m = /(\d+\s*x\s*\d+\s*min)/i.exec(cond.name)
  if (m) return m[1].replace(/\s*x\s*/i, '×')
  if (condId.includes('deload')) return `${cond.duration_min} min easy`
  return `${cond.duration_min} min`
}

function mapConditioningItem(condId: string, cond: NormalizedConditioningTemplate): PlanItem {
  const isVo2Fuel = condId.startsWith('vo2_') && !condId.includes('deload')
  return {
    type: conditioningType(cond.modality),
    title: cleanConditioningTitle(cond.name),
    minutes: cond.duration_min,
    ...(isVo2Fuel ? { fuel: '30–50 g fast carbs + 20–25 g whey pre-AM' } : {}),
    note: `${cond.intensity_prescription}. ${cond.structure}`,
  }
}

function mapOptionalPm(text: string, pmAddonKcal: number): PlanItem {
  const body = text.replace(/^Optional PM\s*\([^)]*\):\s*/i, '').trim()
  const lower = body.toLowerCase()
  let type: ItemType = 'hike'
  let title = 'PM: easy walk'
  if (lower.includes('spin') || lower.includes('swim')) {
    type = 'bike'
    title = 'PM: Z2 spin/swim + sauna'
  } else if (lower.includes('left-rib') || lower.includes('full mobility')) {
    type = 'mobility'
    title = 'PM: mobility + easy walk'
  } else if (lower.includes('lower-body mobility')) {
    type = 'hike'
    title = 'PM: walk + lower mobility'
  } else if (lower.includes('hip/ankle mobility')) {
    type = 'hike'
    title = 'PM: walk + hip/ankle mobility'
  } else if (lower.includes('recovery') || lower.includes('sauna')) {
    type = 'mobility'
    title = 'PM: walk or recovery'
  }
  return {
    type,
    title,
    minutes: 60,
    optional: true,
    ...(pmAddonKcal > 0 ? { fuel: `+${pmAddonKcal} kcal if completed` } : {}),
    note: body,
  }
}

function getTierMacros(nutritionTiers: Record<string, unknown>, phaseNumber: number): { protein?: number; fat?: number } {
  const tierKey = PHASE_NUTRITION_KEYS[phaseNumber]
  const tier = tierKey ? (nutritionTiers[tierKey] as Record<string, unknown> | undefined) : undefined
  if (!tier) return {}
  return {
    protein: typeof tier.protein_g === 'number' ? tier.protein_g : undefined,
    fat: typeof tier.fat_floor_g === 'number' ? tier.fat_floor_g : undefined,
  }
}

function targetLabelFor(phaseNumber: number, isDeload: boolean, isRest: boolean, weekNumber: number): string {
  if (isRest) {
    if (isDeload && phaseNumber < 4) return `Phase ${phaseNumber} · Deload rest`
    if (phaseNumber === 4 && (weekNumber === 37 || weekNumber === 38)) return `Reverse diet Wk ${weekNumber} · Rest`
    return `Phase ${phaseNumber} · Rest day`
  }
  if (isDeload) return phaseNumber < 4 ? `Phase ${phaseNumber} · Deload diet break` : `Phase ${phaseNumber} · Deload`
  if (phaseNumber === 4 && (weekNumber === 37 || weekNumber === 38)) return `Reverse diet · Wk ${weekNumber}`
  return phaseNumber === 4 ? 'Phase 4 · Recomp' : `Phase ${phaseNumber} · Cut`
}

/** Apply non-destructive day shift overrides (`swap` or `move`) onto a projected list of `PlanDay`s. */
function applyDayShifts(days: PlanDay[], blueprint: ProgramBlueprint): PlanDay[] {
  const shifts = blueprint.adaptations?.day_shifts ?? []
  if (!shifts.length) return days
  const map = new Map<string, PlanDay>(days.map((d) => [d.date, { ...d, items: [...d.items], routines: d.routines ? [...d.routines] : undefined }]))

  for (const s of shifts) {
    const from = map.get(s.from_date)
    const to = map.get(s.to_date)
    if (!from || !to) continue
    if (s.mode === 'swap') {
      map.set(s.from_date, { ...to, date: s.from_date })
      map.set(s.to_date, { ...from, date: s.to_date })
    } else {
      map.set(s.to_date, {
        ...to,
        items: [...from.items],
        routines: from.routines ? [...from.routines] : to.routines,
        label: from.label ?? to.label,
      })
      map.set(s.from_date, {
        ...from,
        items: [],
        routines: [],
        label: `Rest day · moved to ${s.to_date}`,
      })
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date))
}

const planCache = new WeakMap<ProgramBlueprint, Plan>()

/**
 * Project a versioned `ProgramBlueprint` (plus its non-destructive day shift adaptations) into a Durata `Plan`.
 * Cached per immutable blueprint reference for fast, referentially stable selectors.
 */
export function blueprintToPlan(blueprint: ProgramBlueprint): Plan {
  const cached = planCache.get(blueprint)
  if (cached) return cached

  if (blueprint.source_kind === 'durata-plan-v1' && blueprint.legacy_plan) {
    const shifted = applyDayShifts(blueprint.legacy_plan.days, blueprint)
    const result: Plan = { ...blueprint.legacy_plan, days: shifted }
    planCache.set(blueprint, result)
    return result
  }

  const start = blueprint.start_date
  const end = blueprint.end_date
  const weekByNum = new Map(blueprint.weeks.map((w) => [w.week_number, w]))
  const phaseDates = new Map<number, { start: string; end: string }>()
  const phases = blueprint.phases.map((ph) => {
    const firstWeek = weekByNum.get(ph.start_week)
    const lastWeek = weekByNum.get(ph.end_week)
    const phStart = firstWeek?.days[0]?.date ?? firstWeek?.start_date ?? start
    const phEnd = lastWeek?.days.at(-1)?.date ?? (lastWeek ? addDaysIso(lastWeek.start_date, 6) : end)
    phaseDates.set(ph.phase_number, { start: phStart, end: phEnd })
    return { name: ph.name, start: phStart, end: phEnd, summary: ph.focus }
  })

  const preferredWarmups = ['am_spine_warmup_20m', 'am_run_warmup_20m']
  const warmupOrder = [
    ...preferredWarmups.filter((k) => k in blueprint.warmup_templates),
    ...Object.keys(blueprint.warmup_templates).filter((k) => !preferredWarmups.includes(k)),
  ]
  const routineIndexById = new Map<string, number>()
  const routines: Routine[] = warmupOrder.map((id, idx) => {
    routineIndexById.set(id, idx)
    const wt = blueprint.warmup_templates[id]
    return {
      name: wt.name,
      minutes: wt.duration_min,
      ...(wt.clinical_notes ? { when: wt.clinical_notes } : {}),
      start,
      end,
      steps: wt.items.map((item) => `${item.name} — ${item.dose}`),
    }
  })

  const workouts: Record<string, Workout> = {}
  const familyBuckets = new Map<string, { phase: number; template: NormalizedWorkoutTemplate }[]>()
  const standaloneTemplates: [string, NormalizedWorkoutTemplate][] = []

  for (const [id, template] of Object.entries(blueprint.workout_templates)) {
    if (template.category === 'rest') continue
    const { base, phase } = parseTemplateFamily(id)
    if (phase != null) {
      const bucket = familyBuckets.get(base) ?? []
      bucket.push({ phase, template })
      familyBuckets.set(base, bucket)
    } else {
      standaloneTemplates.push([id, template])
    }
  }

  for (const [base, entries] of familyBuckets) {
    entries.sort((a, b) => a.phase - b.phase)
    const meta = WORKOUT_FAMILIES[base] ?? {
      key: base,
      name: entries[0].template.name.replace(/\s*\(Phase \d+\)\s*$/i, ''),
      short: base.slice(0, 6),
      focus: undefined,
      itemType: entries[0].template.category === 'mobility_and_core' ? 'mobility' : 'strength',
    }
    const versions: WorkoutVersion[] = entries.map(({ phase, template }) => {
      const span = phaseDates.get(phase) ?? { start, end }
      const phaseObj = blueprint.phases.find((p) => p.phase_number === phase)
      return {
        label: `Phase ${phase}`,
        start: span.start,
        end: span.end,
        ...(phaseObj ? { note: phaseObj.focus } : {}),
        exercises: [...template.exercises].sort((a, b) => a.order - b.order).map(mapExercise),
      }
    })
    const first = entries[0].template
    const muscles = first.primary_muscle_groups.map((m) => m.replace(/_/g, ' ')).join(', ')
    const wuName = first.warmup_template_id ? blueprint.warmup_templates[first.warmup_template_id]?.name : null
    const workoutNotes = [
      muscles ? `Focus areas: ${muscles}.` : '',
      wuName ? `Warm-up: ${wuName} (${blueprint.warmup_templates[first.warmup_template_id!].duration_min} min).` : '',
      'Deload weeks (6, 11, 18, 23, 30, 35, 42, 47): 2 work sets per lift at normal weight.',
      'Tap any exercise to log sets (weight, reps, RIR) or swap it for today or future weeks.',
    ].filter(Boolean)

    workouts[meta.key] = {
      name: meta.name,
      ...(meta.focus ? { focus: meta.focus } : {}),
      short: meta.short,
      notes: workoutNotes,
      versions,
    }
  }

  for (const [id, template] of standaloneTemplates) {
    workouts[id] = {
      name: template.name,
      short: id.slice(0, 8),
      versions: [{
        label: 'All phases',
        start,
        end,
        exercises: [...template.exercises].sort((a, b) => a.order - b.order).map(mapExercise),
      }],
    }
  }

  const targets: Record<string, Target> = {}
  const weeks: Week[] = []
  const rawDays: PlanDay[] = []
  const notes: Note[] = []

  const preAmFuelDays = new Set(['MON', 'TUE', 'THU', 'SAT'])
  const preAmMeal: Meal = {
    name: 'Pre-AM fuel',
    food: '30–50 g fast carbs + 20–25 g whey isolate 20–30 min pre-session (counted in daily total)',
  }
  const baseMeals: Meal[] = [
    { name: 'Post-AM recovery bowl', food: 'Main meal 1 — high-protein recovery bowl after your morning session' },
    { name: 'Large dinner', food: 'Main meal 2 — lean protein, complex carbs, and greens to hit daily targets' },
  ]
  const preAmRule = typeof blueprint.nutrition_tiers.pre_am_fueling_rule === 'string'
    ? blueprint.nutrition_tiers.pre_am_fueling_rule
    : undefined
  const suppNotes = Array.isArray(blueprint.nutrition_tiers.hydration_and_supplements)
    ? blueprint.nutrition_tiers.hydration_and_supplements.filter((s): s is string => typeof s === 'string')
    : []

  for (const w of blueprint.weeks) {
    const satDay = w.days.find((d) => d.day_of_week === 'SAT')
    const satCond = satDay?.am_conditioning_id ? blueprint.conditioning_templates[satDay.am_conditioning_id] : undefined
    const satLong = shortSaturdaySummary(satDay?.am_conditioning_id ?? null, satCond)
    weeks.push({
      number: w.week_number,
      start: w.start_date,
      goalLb: w.goal_weight_lb,
      ...(satLong ? { long: satLong } : {}),
      ...(w.is_deload ? { down: true } : {}),
      ...(w.is_test_week ? { test: true } : {}),
    })

    if (w.notes) {
      notes.push({
        title: `Week ${w.week_number}${w.is_test_week ? ' · Test week' : w.is_deload ? ' · Deload' : ''}`,
        start: w.start_date,
        end: addDaysIso(w.start_date, 6),
        bullets: [w.notes],
      })
    }

    const tierMacros = getTierMacros(blueprint.nutrition_tiers, w.phase_number)

    for (const d of w.days) {
      const wt = blueprint.workout_templates[d.am_workout_id]
      const isRest = wt?.category === 'rest'
      const isFuelDay = !isRest && preAmFuelDays.has(d.day_of_week)

      const tKey = `p${w.phase_number}-${w.is_deload ? 'dl' : w.week_number === 37 || w.week_number === 38 ? `rev${w.week_number}` : 'tr'}-${isRest ? 'rest' : isFuelDay ? 'fuel' : 'std'}-${d.calorie_target_kcal}-${d.pm_calorie_addon_kcal}`
      if (!targets[tKey]) {
        const noteParts = [
          d.pm_calorie_addon_kcal > 0 ? `+${d.pm_calorie_addon_kcal} kcal if doing optional PM session` : '',
          isFuelDay ? 'Pre-AM fuel deducted from daily total' : '',
        ].filter(Boolean)
        targets[tKey] = {
          label: targetLabelFor(w.phase_number, w.is_deload, isRest, w.week_number),
          kcal: d.calorie_target_kcal,
          ...(tierMacros.protein != null ? { protein: tierMacros.protein } : {}),
          ...(tierMacros.fat != null ? { fat: tierMacros.fat } : {}),
          ...(noteParts.length ? { note: noteParts.join(' · ') } : {}),
          meals: isFuelDay ? [preAmMeal, ...baseMeals] : baseMeals,
        }
      }

      if (isRest) {
        const restEx = wt?.exercises[0]
        const restLabel = restEx
          ? `Rest day · ${restEx.name} (${restEx.reps}). ${restEx.notes ?? ''}`.trim()
          : 'Rest day · Mandatory full rest (leisurely walk + optional breathing)'
        rawDays.push({ date: d.date, label: restLabel, target: tKey, routines: [], items: [] })
        continue
      }

      const dayRoutines: number[] = []
      if (wt?.warmup_template_id && routineIndexById.has(wt.warmup_template_id)) {
        dayRoutines.push(routineIndexById.get(wt.warmup_template_id)!)
      } else if (d.am_conditioning_id && (d.am_conditioning_id.startsWith('vo2_run_') || d.am_conditioning_id === 'vo2_cooper_12m_test') && routineIndexById.has('am_run_warmup_20m')) {
        dayRoutines.push(routineIndexById.get('am_run_warmup_20m')!)
      }

      const { base } = parseTemplateFamily(d.am_workout_id)
      const meta = WORKOUT_FAMILIES[base]
      const workoutKey = meta ? meta.key : d.am_workout_id
      const workoutType: ItemType = meta ? meta.itemType : (wt?.category === 'mobility_and_core' ? 'mobility' : 'strength')
      const workoutTitle = meta ? meta.name : (wt?.name ?? d.am_workout_id)

      const liftTests = d.day_of_week === 'MON' || d.day_of_week === 'TUE' ? d.test_items : []
      const condTests = d.day_of_week === 'THU' || d.day_of_week === 'SAT' ? d.test_items : []
      const workoutDetails = [
        liftTests.length ? `Test: ${liftTests.join(' + ')}` : '',
        w.is_deload ? 'Deload: 2 work sets per lift' : '',
      ].filter(Boolean).join(' · ')

      const workoutItem: PlanItem = {
        type: workoutType,
        title: workoutTitle,
        workout: workoutKey,
        ...(wt?.estimated_duration_min ? { minutes: wt.estimated_duration_min } : {}),
        ...(workoutDetails ? { detail: workoutDetails } : {}),
      }

      const condTemplate = d.am_conditioning_id ? blueprint.conditioning_templates[d.am_conditioning_id] : undefined
      const condItem = d.am_conditioning_id && condTemplate ? mapConditioningItem(d.am_conditioning_id, condTemplate) : undefined
      if (condItem && condTests.length) condItem.detail = `Test: ${condTests.join(' + ')}`

      const items: PlanItem[] = []
      if (d.day_of_week === 'WED' || d.day_of_week === 'SAT') {
        if (condItem) items.push(condItem)
        items.push(workoutItem)
      } else {
        items.push(workoutItem)
        if (condItem) items.push(condItem)
      }
      if (d.optional_pm_session) items.push(mapOptionalPm(d.optional_pm_session, d.pm_calorie_addon_kcal))

      const dayLabel = w.is_test_week && d.test_items.length > 0 ? `Test day · ${d.test_items.join(' + ')}` : undefined
      rawDays.push({
        date: d.date,
        ...(dayLabel ? { label: dayLabel } : {}),
        target: tKey,
        routines: dayRoutines,
        items,
      })
    }
  }

  if (blueprint.priority_order?.length) {
    notes.unshift({
      title: 'Program priorities & profile',
      bullets: [
        ...blueprint.priority_order,
        ...(blueprint.gym_facility ? [`Facility: ${blueprint.gym_facility}`] : []),
        ...(blueprint.athlete_snapshot?.target_weight_lb_range ? [`Target weight: ${blueprint.athlete_snapshot.target_weight_lb_range}`] : []),
      ],
    })
  }
  if (blueprint.benchmark_tests.length) {
    notes.push({
      title: 'Benchmark tests (Weeks 1, 12, 24, 36, 48)',
      bullets: blueprint.benchmark_tests.map((b) => `${b.test_day}: ${b.metric} (${b.unit})`),
    })
  }
  if (Object.keys(blueprint.auto_regulation_rules).length) {
    notes.push({
      title: 'Auto-regulation & safety rules',
      bullets: Object.entries(blueprint.auto_regulation_rules).map(([k, v]) => `${RULE_LABELS[k] ?? k}: ${v}`),
    })
  }

  const days = applyDayShifts(rawDays, blueprint)
  const plan: Plan = {
    format: 'durata-plan',
    version: 1,
    id: blueprint.id,
    name: blueprint.name,
    ...(blueprint.description ? { description: blueprint.description } : {}),
    start,
    end,
    phases,
    weeks,
    targets,
    workouts,
    routines,
    food: {
      meals: baseMeals,
      notes: [...(preAmRule ? [preAmRule] : []), ...suppNotes],
    },
    effort: [
      { term: 'Zone 2', meaning: '65–75% max HR, RPE 3–4/10, conversational nasal/easy pace.' },
      { term: 'Bike 30/15s', meaning: '30 s hard @ 90–95% max HR (RPE 8–9/10), 15 s easy; 3 min easy between sets.' },
      { term: 'Norwegian intervals', meaning: '4×3 to 5×5 min @ 90–95% max HR (RPE 8.5–9/10); 3 min easy jog/walk recovery.' },
      { term: 'Double progression', meaning: 'Work at 1–2 RIR; add load once all work sets hit the top of the rep range cleanly.' },
      { term: 'Deload + diet break', meaning: '2 work sets per lift at normal weight, easy Zone 1–2 only, no optional PM sessions.' },
    ],
    notes,
    days,
  }
  planCache.set(blueprint, plan)
  return plan
}

export interface ResolvedExercise extends Exercise {
  exercise_key: string
  original_exercise_key: string
  swapped?: { scope: 'today' | 'future'; from_name: string }
  volumeModified?: { factor: number; reason: string; originalSets: number }
}

/**
 * Resolve the effective exercise list for a workout on a given date, applying:
 * 1. Non-destructive `future` swaps (only on `date >= swap.from_date` — past dates never change).
 * 2. Non-destructive `today` ad-hoc swaps (only on that exact `date`).
 * 3. Deload set count reduction when `isDeload` is true.
 * 4. Active weekly volume modifier override (e.g. -1/3 sets for spine/pain guardrail).
 */
export function resolveExercisesForDay(
  exercises: Exercise[],
  opts: {
    date: string
    workoutKey?: string
    futureSwaps?: ExerciseSwapOverride[]
    adHocSwaps?: Record<string, AdHocSwap>
    volumeModifiers?: VolumeModifierOverride[]
    isDeload?: boolean
  },
): ResolvedExercise[] {
  const { date, workoutKey, futureSwaps = [], adHocSwaps = {}, volumeModifiers = [], isDeload = false } = opts
  const activeModifier = [...volumeModifiers]
    .reverse()
    .find((m) => m.week_start <= date && date <= m.week_end)

  return exercises.map((ex) => {
    const baseKey = ex.exercise_key || normalizeExerciseKey(ex.name)
    const baseCleanName = stripSupersetPrefix(ex.name)

    // Latest applicable future swap for this exercise on or before `date`.
    const future = [...futureSwaps]
      .reverse()
      .find(
        (s) =>
          s.scope === 'future' &&
          s.from_date <= date &&
          s.from_exercise_key === baseKey &&
          (!s.workout_key || !workoutKey || s.workout_key === workoutKey),
      )

    const today = adHocSwaps[baseKey]
    const active = today
      ? { scope: 'today' as const, toKey: today.to_exercise_key, toName: today.to_exercise_name, prescription: today.prescription, sets: today.sets }
      : future
        ? { scope: 'future' as const, toKey: future.to_exercise_key, toName: future.to_exercise_name, prescription: future.prescription, sets: future.sets }
        : null

    const baseSets = isDeload && ex.deload_sets != null ? ex.deload_sets : (active?.sets ?? ex.sets)
    const effectiveSets = activeModifier ? Math.max(1, Math.round(baseSets * activeModifier.factor)) : baseSets
    const volumeModified = activeModifier && effectiveSets < baseSets
      ? { factor: activeModifier.factor, reason: activeModifier.reason, originalSets: baseSets }
      : undefined

    if (!active) {
      return {
        ...ex,
        sets: effectiveSets,
        exercise_key: baseKey,
        original_exercise_key: baseKey,
        ...(volumeModified ? { volumeModified } : {}),
      }
    }

    const displayName = ex.superset_group ? `${ex.superset_group} · ${active.toName}` : active.toName
    return {
      ...ex,
      name: displayName,
      prescription: active.prescription ?? ex.prescription,
      sets: effectiveSets,
      exercise_key: active.toKey,
      original_exercise_key: baseKey,
      swapped: { scope: active.scope, from_name: baseCleanName },
      ...(volumeModified ? { volumeModified } : {}),
    }
  })
}
