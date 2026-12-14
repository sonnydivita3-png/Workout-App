import { describe, expect, it } from 'vitest'
import raw48wk from '../../data/durata-cut-vo2max-spine-48wk.json'
import { convert48wkProgram, isNormalizedProgramFile, type NormalizedProgramFile } from './convert48wk'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, phaseOf, routinesOn, weekOf, workoutOn } from './plan'
import { dayState } from './progress'
import { bundledPlans } from './store'

const converted = convert48wkProgram(raw48wk as NormalizedProgramFile)
const plan = (() => {
  const r = checkPlan(converted)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the 48-week Cut + VO2max + Spine program mapper', () => {
  const day = (d: string) => dayOf(plan, d)!
  const kcal = (d: string) => plan.targets[day(d).target!]?.kcal

  it('detects normalized program files and exposes the 48-week program as selectable', () => {
    expect(isNormalizedProgramFile(raw48wk)).toBe(true)
    expect(isNormalizedProgramFile({ format: 'durata-plan' })).toBe(false)
    expect(bundledPlans().map((p) => p.id)).toEqual(['recomp-vo2max-2027', 'durata-cut-vo2max-spine-48wk-2026'])
  })

  it('maps all 336 calendar days and 48 weeks with exact deloads, test weeks, phases, and weight goals', () => {
    expect(plan.id).toBe('durata-cut-vo2max-spine-48wk-2026')
    expect(plan.start).toBe('2026-12-14')
    expect(plan.end).toBe('2027-11-14')
    expect(plan.days).toHaveLength(336)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-14', i)))

    expect(plan.weeks).toHaveLength(48)
    expect(plan.weeks[0]).toMatchObject({ number: 1, start: '2026-12-14', goalLb: 220, test: true, long: 'Cooper test' })
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([6, 11, 18, 23, 30, 35, 42, 47])
    expect(plan.weeks.filter((w) => w.test).map((w) => w.number)).toEqual([1, 12, 24, 36, 48])
    expect(plan.weeks.at(-1)).toMatchObject({ number: 48, start: '2027-11-08', goalLb: 188.7, test: true })

    expect(plan.phases).toHaveLength(4)
    expect(phaseOf(plan, '2026-12-14')?.name).toBe('Phase 1 - Cut Base & Aerobic Foundation')
    expect(phaseOf(plan, '2027-03-08')?.name).toBe('Phase 2 - Cut Build & VO2max Progression')
    expect(phaseOf(plan, '2027-05-31')?.name).toBe('Phase 3 - Final Lean-Out (Approaching 10% BF)')
    expect(phaseOf(plan, '2027-08-23')?.name).toBe('Phase 4 - Reverse Diet -> Lean Recomp & Strength/VO2max Peak')
    expect(weekOf(plan, '2027-11-14')?.number).toBe(48)
  })

  it('maps warmup_templates to per-day routines (spine warmup on lift days, run warmup on Sat, none on Wed/Sun)', () => {
    expect(plan.routines).toHaveLength(2)
    expect(plan.routines![0]).toMatchObject({ name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep', minutes: 20 })
    expect(plan.routines![0].steps).toHaveLength(7)
    expect(plan.routines![1]).toMatchObject({ name: 'AM Run/VO2max Warm-Up + Spine Elongation Prep', minutes: 20 })
    expect(plan.routines![1].steps).toHaveLength(5)

    // Mon/Tue/Thu/Fri -> spine warmup; Sat -> run warmup; Wed/Sun -> none
    expect(routinesOn(plan, day('2026-12-14')).map((r) => r.routine.name)).toEqual(['AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep'])
    expect(routinesOn(plan, day('2026-12-15')).map((r) => r.index)).toEqual([0])
    expect(routinesOn(plan, day('2026-12-16'))).toEqual([])
    expect(routinesOn(plan, day('2026-12-17')).map((r) => r.index)).toEqual([0])
    expect(routinesOn(plan, day('2026-12-18')).map((r) => r.index)).toEqual([0])
    expect(routinesOn(plan, day('2026-12-19')).map((r) => r.routine.name)).toEqual(['AM Run/VO2max Warm-Up + Spine Elongation Prep'])
    expect(routinesOn(plan, day('2026-12-20'))).toEqual([])
  })

  it('maps all 24 phased workout_templates into 6 workouts with 4 phase versions and full coaching notes', () => {
    expect(Object.keys(plan.workouts)).toEqual(['LA', 'UA', 'TC', 'LB', 'UB', 'Sat'])
    for (const key of Object.keys(plan.workouts)) {
      expect(plan.workouts[key].versions).toHaveLength(4)
    }

    const laP1 = workoutOn(plan, 'LA', '2026-12-14')!
    expect(laP1.version.exercises).toHaveLength(8)
    expect(laP1.version.exercises[0]).toMatchObject({
      name: 'Trap-bar deadlift (high handles)',
      prescription: '2 WU + 4 × 5–7',
      sets: 4,
    })
    expect(laP1.version.exercises[0].note).toContain('RIR 2')
    expect(laP1.version.exercises[0].note).toContain('Deload: 2 sets')
    expect(laP1.version.exercises[2].name).toBe('SS-1 · Machine or barbell hip thrust')

    // Phase 4 peaking strength progression
    const laP4 = workoutOn(plan, 'LA', '2027-08-23')!
    expect(laP4.version.label).toBe('Phase 4')
    expect(laP4.version.exercises[0].sets).toBe(5)

    // Wednesday thoracic mobility & core has 7 exercises and links as a structured mobility workout
    expect(day('2026-12-16').items[1]).toMatchObject({ type: 'mobility', workout: 'TC', minutes: 35 })
    expect(workoutOn(plan, 'TC', '2026-12-16')!.version.exercises).toHaveLength(7)

    // Every scheduled workout item across all 336 days resolves to an active phase version
    for (const d of plan.days) {
      for (const it of d.items) {
        if (!it.workout) continue
        const w = workoutOn(plan, it.workout, d.date)!
        expect(w.version.start <= d.date && d.date <= w.version.end, `${d.date} ${it.title}`).toBe(true)
      }
    }
  })

  it('maps conditioning_templates, optional PM sessions, deloads, tests, and Sunday mandatory rest days', () => {
    // Week 1 baseline tests
    expect(day('2026-12-14').items[0].detail).toContain('Trap-bar deadlift 5RM')
    expect(day('2026-12-17').items[1]).toMatchObject({ type: 'bike', minutes: 35 })
    expect(day('2026-12-17').items[1].title).toContain('20-Minute Bike Power Test')
    expect(day('2026-12-19').items[0]).toMatchObject({ type: 'run', minutes: 30 })
    expect(day('2026-12-19').items[0].title).toContain('Cooper 12-Minute Run Test')

    // Week 2 regular week: optional PM session + VO2max fueling
    expect(day('2026-12-21').items).toHaveLength(3)
    expect(day('2026-12-21').items[2]).toMatchObject({ optional: true, minutes: 60, fuel: '+250 kcal if completed' })
    expect(day('2026-12-22').items[1].title).toContain('VO2max Bike 30/15s · 2 x 10')
    expect(day('2026-12-22').items[1].fuel).toContain('30–50 g fast carbs')
    expect(day('2026-12-26').items[0].title).toContain('VO2max Run/Incline Intervals · 4 x 3 min')

    // Week 6 deload: 2 work sets detail, deload conditioning, no PM session
    expect(day('2027-01-18').items).toHaveLength(2)
    expect(day('2027-01-18').items[0].detail).toBe('Deload: 2 work sets per lift')
    expect(day('2027-01-18').items[1].minutes).toBe(20)

    // Sunday mandatory full rest day
    expect(day('2026-12-20').items).toEqual([])
    expect(day('2026-12-20').label).toContain('Rest day')
    expect(dayState(day('2026-12-20'), undefined, '2026-12-21')).toBe('rest')
  })

  it('maps nutrition tiers, reverse diet weeks, meals, and weekly/plan notes', () => {
    // Phase 1 cut + deload diet break + rest
    expect([kcal('2026-12-14'), kcal('2026-12-20'), kcal('2027-01-18'), kcal('2027-01-24')]).toEqual([2650, 2200, 3100, 2650])
    expect(plan.targets[day('2026-12-14').target!]).toMatchObject({ protein: 205, fat: 75 })
    // Phase 2 cut, Phase 3 final cut
    expect([kcal('2027-03-08'), kcal('2027-03-14')]).toEqual([2500, 2100])
    expect([kcal('2027-05-31'), kcal('2027-06-06')]).toEqual([2350, 2000])
    // Phase 4 smooth 2-week reverse diet (Wk 37 -> 38) then recomp (Wk 39+)
    expect([kcal('2027-08-23'), kcal('2027-08-29')]).toEqual([2550, 2200])
    expect([kcal('2027-08-30'), kcal('2027-09-05')]).toEqual([2750, 2350])
    expect([kcal('2027-09-06'), kcal('2027-09-12')]).toEqual([2950, 2500])

    // Meals: Mon/Tue/Thu/Sat include Pre-AM fuel; Wed/Fri/Sun show the 2 main meals
    expect(foodOn(plan, day('2026-12-14')).meals.map((m) => m.name)).toEqual(['Pre-AM fuel', 'Post-AM recovery bowl', 'Large dinner'])
    expect(foodOn(plan, day('2026-12-16')).meals.map((m) => m.name)).toEqual(['Post-AM recovery bowl', 'Large dinner'])
    expect(foodOn(plan, day('2026-12-14')).notes.length).toBeGreaterThanOrEqual(5)

    // Plan notes include whole-plan rules and week-specific guidance
    const wk1Titles = notesOn(plan, '2026-12-14').map((n) => n.title)
    expect(wk1Titles).toEqual(expect.arrayContaining([
      'Program priorities & profile',
      'Week 1 · Test week',
      'Benchmark tests (Weeks 1, 12, 24, 36, 48)',
      'Auto-regulation & safety rules',
    ]))
  })
})
