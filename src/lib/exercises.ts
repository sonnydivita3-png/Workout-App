import type { Plan } from './plan'
import type { CanonicalExercise, ProgramBlueprint } from './schema'

/**
 * Curated canonical aliases so equivalent exercises across different plans (e.g. 50-week Recomp vs 48-week Cut)
 * resolve to the exact same `exercise_key`, preserving PRs and e1RM continuity across plan switches.
 */
const CANONICAL_PATTERNS: [RegExp, string][] = [
  [/trap[-\s]?bar deadlift/i, 'trap_bar_deadlift'],
  [/rear[-\s]?foot.*split squat|bulgarian split squat/i, 'rear_foot_elevated_split_squat'],
  [/hip thrust/i, 'hip_thrust'],
  [/mini[-\s]?band hip abduction|hip abduction/i, 'mini_band_hip_abduction'],
  [/seated or lying leg curl|hamstring curl|leg curl/i, 'leg_curl'],
  [/dead bug/i, 'dead_bug'],
  [/standing.*calf raise/i, 'standing_calf_raise'],
  [/seated.*calf raise/i, 'seated_calf_raise'],
  [/pallof press/i, 'pallof_press'],
  [/incline (dumbbell|db) press/i, 'incline_db_press'],
  [/chest[-\s]?supported.*row/i, 'chest_supported_row'],
  [/landmine press/i, 'half_kneeling_landmine_press'],
  [/face pull/i, 'cable_face_pull'],
  [/lateral raise/i, 'db_lateral_raise'],
  [/triceps? (rope )?pushdown|cable triceps pushdown/i, 'cable_triceps_pushdown'],
  [/bicep curl|hammer curl|dumbbell.*curl/i, 'db_bicep_curl'],
  [/overhead.*triceps? extension/i, 'overhead_db_triceps_extension'],
  [/pull[-\s]?up/i, 'pull_up_neutral'],
  [/single[-\s]?arm.*cable row|one[-\s]?arm.*row/i, 'single_arm_cable_row'],
  [/cable external rotation/i, 'cable_external_rotation'],
  [/side[-\s]?lying.*external rotation/i, 'side_lying_db_external_rotation'],
  [/flat (dumbbell|db) bench press/i, 'flat_db_bench_press'],
  [/rear[-\s]?delt fly/i, 'rear_delt_fly'],
  [/hanging knee raise|captain.*knee raise/i, 'hanging_knee_raise'],
  [/belt squat|hack squat|leg press/i, 'belt_hack_leg_press'],
  [/romanian deadlift|\brdl\b/i, 'romanian_deadlift'],
  [/walking lunge/i, 'db_walking_lunge'],
  [/farmer carry/i, 'farmer_carry'],
  [/suitcase carry/i, 'suitcase_carry'],
  [/leg extension/i, 'leg_extension'],
  [/copenhagen.*plank/i, 'copenhagen_plank'],
  [/side plank/i, 'side_plank'],
  [/kettlebell swing/i, 'kettlebell_swing'],
  [/sled push/i, 'sled_push'],
  [/ab wheel rollout|stability[-\s]?ball rollout/i, 'ab_wheel_rollout'],
  [/serratus wall slide|foam[-\s]?roller wall slide/i, 'serratus_wall_slide'],
  [/wall[-\s]?supported thoracic flexion/i, 'wall_thoracic_flexion_breathing'],
  [/bolster.*open book|open book/i, 'left_thoracic_open_book'],
  [/dowel overhead lat/i, 'bench_dowel_lat_stretch'],
  [/machine chest press/i, 'machine_chest_press'],
  [/back extension/i, 'back_extension_45'],
]

/** Strip superset prefixes ("SS-1 · ") for clean display matching. */
export function stripSupersetPrefix(name: string): string {
  return name.replace(/^SS-\d+\s*·\s*/i, '').trim()
}

/** Deterministic canonical `exercise_key` generator (e.g. "Trap-bar deadlift (high handles)" -> "trap_bar_deadlift"). */
export function normalizeExerciseKey(name: string): string {
  const clean = stripSupersetPrefix(name)
  for (const [pattern, key] of CANONICAL_PATTERNS) {
    if (pattern.test(clean)) return key
  }
  const base = clean
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return base || 'custom_exercise'
}

/** Merge/upsert canonical exercises from a normalized `ProgramBlueprint` without losing existing notes or aliases. */
export function upsertExercisesFromBlueprint(
  existing: Record<string, CanonicalExercise>,
  blueprint: ProgramBlueprint,
): Record<string, CanonicalExercise> {
  const next: Record<string, CanonicalExercise> = { ...existing }

  for (const wt of Object.values(blueprint.workout_templates)) {
    if (wt.category === 'rest') continue
    const muscles = wt.primary_muscle_groups.map((m) => m.replace(/_/g, ' '))
    for (const ex of wt.exercises) {
      const key = ex.exercise_key || normalizeExerciseKey(ex.name)
      const prev = next[key]
      const aliases = new Set<string>(prev?.aliases ?? [])
      aliases.add(ex.name)
      if (prev?.name && prev.name !== ex.name) aliases.add(prev.name)
      const muscleSet = new Set<string>([...(prev?.muscle_groups ?? []), ...muscles])
      next[key] = {
        exercise_key: key,
        name: prev?.name ?? ex.name,
        aliases: [...aliases],
        muscle_groups: [...muscleSet],
        spine_safety_notes: ex.notes ?? prev?.spine_safety_notes,
        default_progression_rule: ex.progression_rule ?? prev?.default_progression_rule,
        per_side: ex.per_side ?? prev?.per_side,
      }
    }
  }

  if (blueprint.legacy_plan) {
    return upsertExercisesFromLegacyPlan(next, blueprint.legacy_plan)
  }
  return next
}

/** Upsert canonical exercises from a legacy `durata-plan` v1 object. */
export function upsertExercisesFromLegacyPlan(
  existing: Record<string, CanonicalExercise>,
  plan: Plan,
): Record<string, CanonicalExercise> {
  const next: Record<string, CanonicalExercise> = { ...existing }
  for (const workout of Object.values(plan.workouts)) {
    const focus = workout.focus ? [workout.focus] : []
    for (const version of workout.versions) {
      for (const ex of version.exercises) {
        const cleanName = stripSupersetPrefix(ex.name)
        const key = ex.exercise_key || normalizeExerciseKey(cleanName)
        const prev = next[key]
        const aliases = new Set<string>(prev?.aliases ?? [])
        aliases.add(cleanName)
        next[key] = {
          exercise_key: key,
          name: prev?.name ?? cleanName,
          aliases: [...aliases],
          muscle_groups: prev?.muscle_groups.length ? prev.muscle_groups : focus,
          spine_safety_notes: prev?.spine_safety_notes ?? ex.note,
          default_progression_rule: prev?.default_progression_rule,
          per_side: prev?.per_side ?? /\bea\b|\/\s*side|\/\s*hand/i.test(ex.prescription),
        }
      }
    }
  }
  return next
}
