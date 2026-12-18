import { describe, expect, it } from 'vitest'
import { FIXTURE_48WK_ID, FIXTURE_RECOMP_ID, legacyRecomp as recompRaw, normalized48wk as cut48wkRaw } from './fixtures/programs'
import { blueprintToPlan, importProgramJson, validateNormalizedProgram } from './importer'
import { addDaysIso, dayOf, foodOn, notesOn, phaseOf, routinesOn, workoutOn } from './plan'
import { dayState } from './progress'
import { DEFAULT_PROGRAM_ID, RETIRED_PROGRAM_IDS, seededPrograms } from './store'

describe('JSON Program Importer & seed loader', () => {
  it('validates and imports the normalized 48-week fixture with all 336 days and templates', () => {
    const res = importProgramJson(cut48wkRaw, { status: 'active' })
    expect('errors' in res).toBe(false)
    if ('errors' in res) return

    const { blueprint, exercises, plan } = res
    expect(blueprint.id).toBe(FIXTURE_48WK_ID)
    expect(blueprint.version).toBe(1)
    expect(blueprint.status).toBe('active')
    expect(blueprint.duration_weeks).toBe(48)
    expect(Object.keys(blueprint.warmup_templates)).toEqual(['am_spine_warmup_20m', 'am_run_warmup_20m'])
    expect(Object.keys(blueprint.workout_templates)).toHaveLength(25)
    expect(Object.keys(blueprint.conditioning_templates)).toHaveLength(17)
    expect(blueprint.benchmark_tests).toHaveLength(7)
    expect(Object.keys(blueprint.auto_regulation_rules)).toHaveLength(7)

    // Canonical exercises extracted cleanly
    expect(exercises.trap_bar_deadlift).toBeDefined()
    expect(exercises.incline_db_press).toBeDefined()
    expect(exercises.pull_up_neutral).toBeDefined()
    expect(exercises.trap_bar_deadlift.spine_safety_notes).toContain('axial elongation')

    // 336 contiguous days and 48 weeks projected
    expect(plan.days).toHaveLength(336)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-14', i)))
    expect(plan.weeks).toHaveLength(48)
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([6, 11, 18, 23, 30, 35, 42, 47])
    expect(plan.weeks.filter((w) => w.test).map((w) => w.number)).toEqual([1, 12, 24, 36, 48])

    // Per-day warmups mapped accurately: spine warmup Mon/Tue/Thu/Fri, run warmup Sat, none Wed/Sun
    expect(routinesOn(plan, dayOf(plan, '2026-12-14')).map((r) => r.routine.name)).toEqual(['AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep'])
    expect(routinesOn(plan, dayOf(plan, '2026-12-16'))).toEqual([])
    expect(routinesOn(plan, dayOf(plan, '2026-12-19')).map((r) => r.routine.name)).toEqual(['AM Run/VO2max Warm-Up + Spine Elongation Prep'])
    expect(routinesOn(plan, dayOf(plan, '2026-12-20'))).toEqual([])

    // Sunday mandatory full rest day
    expect(dayOf(plan, '2026-12-20')!.items).toEqual([])
    expect(dayState(dayOf(plan, '2026-12-20'), undefined, '2026-12-21')).toBe('rest')

    // Nutrition tiers including smooth reverse diet (Wk 37-38 -> Wk 39+ recomp)
    expect(plan.targets[dayOf(plan, '2026-12-14')!.target!]?.kcal).toBe(2650)
    expect(plan.targets[dayOf(plan, '2027-01-18')!.target!]?.kcal).toBe(3100) // Wk 6 deload diet break
    expect(plan.targets[dayOf(plan, '2027-08-23')!.target!]?.kcal).toBe(2550) // Wk 37 reverse diet
    expect(plan.targets[dayOf(plan, '2027-08-30')!.target!]?.kcal).toBe(2750) // Wk 38 reverse diet
    expect(plan.targets[dayOf(plan, '2027-09-06')!.target!]?.kcal).toBe(2950) // Wk 39 recomp
    expect(foodOn(plan, dayOf(plan, '2026-12-14')).meals.map((m) => m.name)).toEqual(['Pre-AM fuel', 'Post-AM recovery bowl', 'Large dinner'])

    // Phases, workouts, and notes
    expect(phaseOf(plan, '2027-08-23')?.name).toContain('Phase 4')
    expect(workoutOn(plan, 'LA', '2026-12-14')!.version.exercises[0].exercise_key).toBe('trap_bar_deadlift')
    expect(notesOn(plan, '2026-12-14').map((n) => n.title)).toContain('Auto-regulation & safety rules')
  })

  it('rejects broken normalized program files with detailed referential integrity errors', () => {
    const broken = {
      schema_version: '1.1.0',
      target_app: 'durata',
      program: {
        id: 'bad-prog',
        name: '',
        start_date: 'not-a-date',
        duration_weeks: 0,
        phases: [],
        nutrition_tiers: {},
        warmup_templates: {},
        workout_templates: {
          w1: {
            name: 'Day 1',
            category: 'strength',
            primary_muscle_groups: [],
            estimated_duration_min: 45,
            warmup_template_id: 'missing_wu',
            exercises: [{ order: 1, name: 'Lift', warmup_sets: null, work_sets: 0, reps: '5', per_side: false, target_rir: '2', rest_sec: 60, superset_group: null, deload_work_sets: 2 }],
          },
        },
        conditioning_templates: {},
        weeks: [{
          week_number: 1,
          phase_number: 1,
          start_date: '2026-12-14',
          is_deload: false,
          is_test_week: false,
          goal_weight_lb: 200,
          notes: '',
          days: [
            { day_of_week: 'MON', date: '2026-12-14', am_workout_id: 'no_such_workout', am_conditioning_id: 'no_such_cond', optional_pm_session: null, test_items: [], calorie_target_kcal: 2500, pm_calorie_addon_kcal: 0 },
            { day_of_week: 'TUE', date: '2026-12-14', am_workout_id: 'w1', am_conditioning_id: null, optional_pm_session: null, test_items: [], calorie_target_kcal: -50, pm_calorie_addon_kcal: 0 },
          ],
        }],
      },
    }
    const r = validateNormalizedProgram(broken)
    expect('errors' in r).toBe(true)
    if (!('errors' in r)) return
    expect(r.errors).toEqual(expect.arrayContaining([
      'program.name: is missing',
      'program.start_date: must be a date like 2026-12-14',
      'program.duration_weeks: must be a positive whole number',
      'program.workout_templates.w1.warmup_template_id: "missing_wu" isn\'t in warmup_templates',
      'program.workout_templates.w1.exercises[0].work_sets: must be a whole number from 1 to 20',
      'day 2026-12-14.am_workout_id: "no_such_workout" isn\'t in workout_templates',
      'day 2026-12-14.am_conditioning_id: "no_such_cond" isn\'t in conditioning_templates',
      'day 2026-12-14: is listed twice',
      'day 2026-12-14.calorie_target_kcal: must be a number',
    ]))
  })

  it('imports legacy durata-plan v1 JSONs and bumps version on re-import', () => {
    const first = importProgramJson(recompRaw, { status: 'archived' })
    expect('blueprint' in first).toBe(true)
    if (!('blueprint' in first)) return
    expect(first.blueprint.id).toBe(FIXTURE_RECOMP_ID)
    expect(first.blueprint.version).toBe(1)
    expect(blueprintToPlan(first.blueprint).days).toHaveLength(350)

    const second = importProgramJson(recompRaw, { status: 'active', existingVersion: first.blueprint.version })
    expect('blueprint' in second && second.blueprint.version).toBe(2)
  })

  it('seeds only the weekly program, active; the retired programs are gone', () => {
    const programs = seededPrograms()
    expect(Object.keys(programs)).toEqual([DEFAULT_PROGRAM_ID])
    expect(programs[DEFAULT_PROGRAM_ID]).toMatchObject({ status: 'active', name: 'Weekly Strength & Conditioning', start_date: '2026-12-21', end_date: '2027-12-19' })
    expect(RETIRED_PROGRAM_IDS).toEqual([FIXTURE_48WK_ID, FIXTURE_RECOMP_ID, 'clean-sheet-36wk-2027', 'recomp-strength-vo2-12wk-2027'])
  })
})
