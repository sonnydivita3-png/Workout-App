import { addDaysIso, type Exercise, type ItemType, type Meal, type Note, type Plan, type PlanDay, type PlanItem, type Routine, type Target, type Week, type Workout, type WorkoutVersion } from './plan'

export interface NormalizedWarmupItem {
  name: string
  dose: string
}

export interface NormalizedWarmupTemplate {
  name: string
  duration_min: number
  clinical_notes?: string
  items: NormalizedWarmupItem[]
}

export interface NormalizedExercise {
  order: number
  name: string
  warmup_sets: string | null
  work_sets: number
  reps: string
  per_side: boolean
  target_rir: string
  rest_sec: number
  superset_group: string | null
  station_note?: string
  deload_work_sets: number
  progression_rule?: string
  notes?: string
}

export interface NormalizedWorkoutTemplate {
  name: string
  category: string
  primary_muscle_groups: string[]
  estimated_duration_min: number
  warmup_template_id: string | null
  exercises: NormalizedExercise[]
}

export interface NormalizedConditioningTemplate {
  name: string
  modality: string
  duration_min: number
  intensity_prescription: string
  structure: string
}

export interface NormalizedCalendarDay {
  day_of_week: string
  date: string
  am_workout_id: string
  am_conditioning_id: string | null
  optional_pm_session: string | null
  test_items: string[]
  calorie_target_kcal: number
  pm_calorie_addon_kcal: number
}

export interface NormalizedWeek {
  week_number: number
  phase_number: number
  start_date: string
  is_deload: boolean
  is_test_week: boolean
  goal_weight_lb: number
  notes: string
  days: NormalizedCalendarDay[]
}

export interface NormalizedPhase {
  phase_number: number
  name: string
  start_week: number
  end_week: number
  focus: string
  deload_weeks: number[]
  test_weeks: number[]
}

export interface NormalizedProgramFile {
  schema_version: string
  target_app: string
  antigravity_notes?: string
  program: {
    id: string
    name: string
    goal?: string
    priority_order?: string[]
    start_date: string
    duration_weeks: number
    gym_facility?: string
    athlete_snapshot?: {
      starting_weight_lb?: number
      starting_body_fat_pct?: number
      estimated_starting_lbm_lb?: number
      target_weight_lb_range?: string
      target_body_fat_pct?: number
      protein_target_g?: number
      meal_structure?: string
      am_session_window_min?: string
      optional_pm_window_min?: string
      special_considerations?: string[]
    }
    phases: NormalizedPhase[]
    nutrition_tiers: Record<string, unknown>
    warmup_templates: Record<string, NormalizedWarmupTemplate>
    workout_templates: Record<string, NormalizedWorkoutTemplate>
    conditioning_templates: Record<string, NormalizedConditioningTemplate>
    weeks: NormalizedWeek[]
    benchmark_tests?: { metric: string; unit: string; test_day: string }[]
    auto_regulation_rules?: Record<string, string>
  }
}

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

/** Detect a normalized program file (`schema_version` + `program` with templates and weeks). */
export function isNormalizedProgramFile(raw: unknown): raw is NormalizedProgramFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const obj = raw as Record<string, unknown>
  if (typeof obj.schema_version !== 'string' || !obj.program || typeof obj.program !== 'object') return false
  const prog = obj.program as Record<string, unknown>
  return (
    typeof prog.id === 'string' &&
    typeof prog.name === 'string' &&
    Array.isArray(prog.weeks) &&
    !!prog.workout_templates &&
    !!prog.conditioning_templates &&
    !!prog.warmup_templates
  )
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

/**
 * Convert the normalized 48-week hybrid program JSON (`data/durata-cut-vo2max-spine-48wk.json`)
 * into a standard Durata `Plan` compatible with every view, log key, and backup flow.
 */
export function convert48wkProgram(file: NormalizedProgramFile): Plan {
  const { program } = file
  const allDays = program.weeks.flatMap((w) => w.days)
  const start = allDays[0]?.date ?? program.start_date
  const end = allDays.at(-1)?.date ?? addDaysIso(start, program.duration_weeks * 7 - 1)

  // 1. Phases with concrete start/end dates derived from their week spans.
  const weekByNum = new Map(program.weeks.map((w) => [w.week_number, w]))
  const phaseDates = new Map<number, { start: string; end: string }>()
  const phases = program.phases.map((ph) => {
    const firstWeek = weekByNum.get(ph.start_week)
    const lastWeek = weekByNum.get(ph.end_week)
    const phStart = firstWeek?.days[0]?.date ?? firstWeek?.start_date ?? start
    const phEnd = lastWeek?.days.at(-1)?.date ?? (lastWeek ? addDaysIso(lastWeek.start_date, 6) : end)
    phaseDates.set(ph.phase_number, { start: phStart, end: phEnd })
    return { name: ph.name, start: phStart, end: phEnd, summary: ph.focus }
  })

  // 2. Warm-up templates -> Durata routines (ordered with spine warmup first, run warmup second).
  const preferredWarmups = ['am_spine_warmup_20m', 'am_run_warmup_20m']
  const warmupOrder = [
    ...preferredWarmups.filter((k) => k in program.warmup_templates),
    ...Object.keys(program.warmup_templates).filter((k) => !preferredWarmups.includes(k)),
  ]
  const routineIndexById = new Map<string, number>()
  const routines: Routine[] = warmupOrder.map((id, idx) => {
    routineIndexById.set(id, idx)
    const wt = program.warmup_templates[id]
    return {
      name: wt.name,
      minutes: wt.duration_min,
      ...(wt.clinical_notes ? { when: wt.clinical_notes } : {}),
      start,
      end,
      steps: wt.items.map((item) => `${item.name} — ${item.dose}`),
    }
  })

  // 3. Workout templates -> Durata workouts with dated phase versions.
  const workouts: Record<string, Workout> = {}
  const familyBuckets = new Map<string, { phase: number; template: NormalizedWorkoutTemplate }[]>()
  const standaloneTemplates: [string, NormalizedWorkoutTemplate][] = []

  for (const [id, template] of Object.entries(program.workout_templates)) {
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
      const phaseObj = program.phases.find((p) => p.phase_number === phase)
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
    const wuName = first.warmup_template_id ? program.warmup_templates[first.warmup_template_id]?.name : null
    const workoutNotes = [
      muscles ? `Focus areas: ${muscles}.` : '',
      wuName ? `Warm-up: ${wuName} (${program.warmup_templates[first.warmup_template_id!].duration_min} min).` : '',
      'Deload weeks (6, 11, 18, 23, 30, 35, 42, 47): 2 work sets per lift at normal weight.',
      'Tap any exercise to view warm-up sets, station setup, rest, RIR, and progression cues.',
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

  // 4. Weeks, daily targets, and the 336-day calendar.
  const targets: Record<string, Target> = {}
  const weeks: Week[] = []
  const days: PlanDay[] = []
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
  const preAmRule = typeof program.nutrition_tiers.pre_am_fueling_rule === 'string'
    ? program.nutrition_tiers.pre_am_fueling_rule
    : undefined
  const suppNotes = Array.isArray(program.nutrition_tiers.hydration_and_supplements)
    ? program.nutrition_tiers.hydration_and_supplements.filter((s): s is string => typeof s === 'string')
    : []

  for (const w of program.weeks) {
    const satDay = w.days.find((d) => d.day_of_week === 'SAT')
    const satCond = satDay?.am_conditioning_id ? program.conditioning_templates[satDay.am_conditioning_id] : undefined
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

    const tierMacros = getTierMacros(program.nutrition_tiers, w.phase_number)

    for (const d of w.days) {
      const wt = program.workout_templates[d.am_workout_id]
      const isRest = wt?.category === 'rest'
      const isFuelDay = !isRest && preAmFuelDays.has(d.day_of_week)

      // Target key for this day's exact phase/deload/rest/kcal/pm-addon/fueling profile.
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
        days.push({
          date: d.date,
          label: restLabel,
          target: tKey,
          routines: [],
          items: [],
        })
        continue
      }

      // Per-day warm-up routine index: template warmup first, else run warmup on VO2max run/Cooper days.
      const dayRoutines: number[] = []
      if (wt?.warmup_template_id && routineIndexById.has(wt.warmup_template_id)) {
        dayRoutines.push(routineIndexById.get(wt.warmup_template_id)!)
      } else if (d.am_conditioning_id && (d.am_conditioning_id.startsWith('vo2_run_') || d.am_conditioning_id === 'vo2_cooper_12m_test') && routineIndexById.has('am_run_warmup_20m')) {
        dayRoutines.push(routineIndexById.get('am_run_warmup_20m')!)
      }

      // Build workout PlanItem.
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

      const condTemplate = d.am_conditioning_id ? program.conditioning_templates[d.am_conditioning_id] : undefined
      const condItem = d.am_conditioning_id && condTemplate ? mapConditioningItem(d.am_conditioning_id, condTemplate) : undefined
      if (condItem && condTests.length) {
        condItem.detail = `Test: ${condTests.join(' + ')}`
      }

      // Wed (Z2 before mobility/core) and Sat (VO2max run before athletic finisher) put conditioning first;
      // Mon/Tue/Thu/Fri put fresh-state lifting first.
      const items: PlanItem[] = []
      if (d.day_of_week === 'WED' || d.day_of_week === 'SAT') {
        if (condItem) items.push(condItem)
        items.push(workoutItem)
      } else {
        items.push(workoutItem)
        if (condItem) items.push(condItem)
      }

      if (d.optional_pm_session) {
        items.push(mapOptionalPm(d.optional_pm_session, d.pm_calorie_addon_kcal))
      }

      const dayLabel = w.is_test_week && d.test_items.length > 0 ? `Test day · ${d.test_items.join(' + ')}` : undefined
      days.push({
        date: d.date,
        ...(dayLabel ? { label: dayLabel } : {}),
        target: tKey,
        routines: dayRoutines,
        items,
      })
    }
  }

  // 5. Whole-plan notes: priorities, benchmark tests, and auto-regulation rules.
  if (program.priority_order?.length) {
    notes.unshift({
      title: 'Program priorities & profile',
      bullets: [
        ...program.priority_order,
        ...(program.gym_facility ? [`Facility: ${program.gym_facility}`] : []),
        ...(program.athlete_snapshot?.target_weight_lb_range ? [`Target weight: ${program.athlete_snapshot.target_weight_lb_range}`] : []),
      ],
    })
  }
  if (program.benchmark_tests?.length) {
    notes.push({
      title: 'Benchmark tests (Weeks 1, 12, 24, 36, 48)',
      bullets: program.benchmark_tests.map((b) => `${b.test_day}: ${b.metric} (${b.unit})`),
    })
  }
  if (program.auto_regulation_rules) {
    notes.push({
      title: 'Auto-regulation & safety rules',
      bullets: Object.entries(program.auto_regulation_rules).map(([k, v]) => `${RULE_LABELS[k] ?? k}: ${v}`),
    })
  }

  const snap = program.athlete_snapshot
  const descParts = [
    `${program.duration_weeks} weeks`,
    snap?.starting_weight_lb != null && snap?.target_body_fat_pct != null ? `${snap.starting_weight_lb} lb → ~10% BF` : '',
    program.gym_facility ?? '',
  ].filter(Boolean)

  return {
    format: 'durata-plan',
    version: 1,
    id: program.id,
    name: program.name,
    ...(descParts.length ? { description: descParts.join(' · ') } : {}),
    start,
    end,
    phases,
    weeks,
    targets,
    workouts,
    routines,
    food: {
      meals: baseMeals,
      notes: [
        ...(preAmRule ? [preAmRule] : []),
        ...suppNotes,
      ],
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
}
