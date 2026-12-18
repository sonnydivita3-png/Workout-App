import type { ItemType, Plan } from './plan'

/** Layer 1: Canonical exercise library keyed by stable `exercise_key` (e.g. `trap_bar_deadlift`). */
export interface CanonicalExercise {
  exercise_key: string
  name: string
  aliases: string[]
  muscle_groups: string[]
  spine_safety_notes?: string
  default_progression_rule?: string
  per_side?: boolean
}

/** Layer 2: Immutable / versioned Program Blueprints supporting active | archived | draft lifecycle. */
export type ProgramStatus = 'active' | 'archived' | 'draft'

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
  exercise_key?: string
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

export interface BenchmarkTestSpec {
  metric: string
  unit: string
  test_day: string
}

export interface AthleteSnapshot {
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
    athlete_snapshot?: AthleteSnapshot
    phases: NormalizedPhase[]
    nutrition_tiers: Record<string, unknown>
    warmup_templates: Record<string, NormalizedWarmupTemplate>
    workout_templates: Record<string, NormalizedWorkoutTemplate>
    conditioning_templates: Record<string, NormalizedConditioningTemplate>
    weeks: NormalizedWeek[]
    benchmark_tests?: BenchmarkTestSpec[]
    auto_regulation_rules?: Record<string, string>
  }
}

export interface ExerciseSwapOverride {
  id: string
  scope: 'today' | 'future'
  from_date: string
  workout_key?: string
  from_exercise_key: string
  to_exercise_key: string
  to_exercise_name: string
  prescription?: string
  sets?: number
  created_at: string
}

export interface DayShiftOverride {
  id: string
  from_date: string
  to_date: string
  mode: 'swap' | 'move'
  created_at: string
}

export interface VolumeModifierOverride {
  id: string
  week_start: string
  week_end: string
  /** Multiplier applied to working sets (e.g. 2/3 for -1/3 sets). */
  factor: number
  reason: string
  created_at: string
}

export interface ProgramAdaptations {
  exercise_swaps: ExerciseSwapOverride[]
  day_shifts: DayShiftOverride[]
  volume_modifiers?: VolumeModifierOverride[]
}

export interface ProgramBlueprint {
  id: string
  version: number
  status: ProgramStatus
  imported_at: string
  source_kind: 'normalized-v1' | 'durata-plan-v1'
  /** For the bundled program: a fingerprint of its plan file, so an updated file replaces the saved copy. */
  seed_rev?: string
  name: string
  description?: string
  goal?: string
  priority_order?: string[]
  start_date: string
  end_date: string
  duration_weeks: number
  gym_facility?: string
  athlete_snapshot?: AthleteSnapshot
  phases: NormalizedPhase[]
  nutrition_tiers: Record<string, unknown>
  warmup_templates: Record<string, NormalizedWarmupTemplate>
  workout_templates: Record<string, NormalizedWorkoutTemplate>
  conditioning_templates: Record<string, NormalizedConditioningTemplate>
  benchmark_tests: BenchmarkTestSpec[]
  auto_regulation_rules: Record<string, string>
  weeks: NormalizedWeek[]
  /** When imported from a legacy `durata-plan` v1 JSON, retains the original plan payload cleanly. */
  legacy_plan?: Plan
  /** Non-destructive mid-plan adaptations layered on top of the immutable blueprint. */
  adaptations: ProgramAdaptations
}

/** Layer 3: Decoupled Workout Logs & Set Logs linked by canonical `exercise_key`. */
export type ItemStatus = 'done' | 'skipped'

export interface SetLogEntry {
  id: string
  workout_log_id: string
  date: string
  exercise_key: string
  exercise_name: string
  set_number: number
  weight_lb?: number
  reps?: number
  rir?: number
  completed: boolean
  superset_group?: string | null
  swapped_from?: string
  logged_at: string
}

export interface WorkoutItemStatus {
  status?: ItemStatus
  title?: string
  type?: ItemType
  miles?: number
  minutes?: number
  superset_completed?: Record<string, boolean>
  /** Exercise keys explicitly checked off (even without numeric set weights). */
  completed_exercises?: Record<string, boolean>
}

export interface AdHocSwap {
  from_exercise_key: string
  to_exercise_key: string
  to_exercise_name: string
  prescription?: string
  sets?: number
}

export interface WorkoutLog {
  id: string
  date: string
  /** Informational provenance only — logs never disappear when switching or archiving programs. */
  program_id: string | null
  program_version?: number
  status: 'in_progress' | 'completed' | 'skipped'
  completed_routines: Record<number, boolean>
  items: Record<number, WorkoutItemStatus>
  ad_hoc_swaps: Record<string, AdHocSwap>
  note?: string
  finished?: boolean
  updated_at: string
}

/** Layer 4: Daily Check-Ins & Benchmark Logs (independent of any program). */
export interface DailyCheckin {
  date: string
  weight_lb?: number
  waist_in?: number
  resting_hr_bpm?: number
  back_pain?: number
  shoulder_pain?: number
  calories_eaten?: number
  optional_pm_completed?: boolean
  note?: string
  updated_at: string
}

/** Timed tests (`run_1_5mi`, `row_2k`, `murph`) store their time in seconds. */
export type BenchmarkType = 'run_1_5mi' | 'row_2k' | 'murph' | 'cooper_12min' | 'bike_20min_watts' | 'inbody' | 'lift_rm' | 'pullups_max' | 'custom'

export interface BenchmarkLog {
  id: string
  date: string
  type: BenchmarkType
  metric: string
  value: number
  unit: string
  secondary?: {
    body_fat_pct?: number
    smm_lb?: number
    waist_in?: number
    est_vo2max?: number
    avg_hr_bpm?: number
  }
  note?: string
}
