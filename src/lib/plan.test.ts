import { describe, expect, it } from 'vitest'
import raw from '../plans/recomp-12wk.json'
import guide from '../../docs/plan-format.md?raw'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, routinesOn, workoutOn } from './plan'

const plan = (() => {
  const r = checkPlan(raw)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the 12-Week Recomp, Strength & VO2max plan file', () => {
  const day = (d: string) => dayOf(plan, d)!
  const titles = (d: string) => day(d).items.map((i) => i.title)
  const rx = (k: string, i: number) => workoutOn(plan, k, '2027-01-04')!.version.exercises[i]

  it('runs 12 weeks from Mon, Dec 21, 2026 to Sun, Mar 14, 2027, with deloads in weeks 5 and 10', () => {
    expect(plan.id).toBe('recomp-strength-vo2-12wk-2027')
    expect(plan.days).toHaveLength(84)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-21', i)))
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([5, 10])
    expect(plan.phases.map((p) => [p.name, p.start, p.end])).toEqual([
      ['Mesocycle 1 · Foundation', '2026-12-21', '2027-01-17'], ['Deload 1', '2027-01-18', '2027-01-24'],
      ['Mesocycle 2 · Intensification', '2027-01-25', '2027-02-21'], ['Deload 2', '2027-02-22', '2027-02-28'],
      ['Mesocycle 3 · Peak & consolidate', '2027-03-01', '2027-03-14']])
  })

  it('has the weekly schedule as printed', () => {
    expect(titles('2026-12-21')).toEqual(['Upper Body A', 'PM: Zone 2 (incline walk or bike)'])
    expect(titles('2026-12-22')).toEqual(['Lower Body A', 'PM: light mobility'])
    expect(titles('2026-12-23')).toEqual(['VO2 intervals', 'Core & mobility'])
    expect(titles('2026-12-24')).toEqual(['Upper Body B', 'PM: Zone 2 (rower, bike or walk)'])
    expect(titles('2026-12-25')).toEqual(['Lower Body B', 'PM: light mobility'])
    expect(titles('2026-12-26')).toEqual(['Z2 aerobic base', 'Weak-point arms & delts'])
    expect(day('2026-12-27')).toMatchObject({ label: 'Full rest & recovery', items: [{ title: 'Steps', detail: '8,000–10,000, easy' }] })
    // PM sessions and the arms/delts add-on are optional.
    expect(plan.days.flatMap((d) => d.items.filter((i) => i.optional).map((i) => i.title)).every((t) => t.startsWith('PM:') || t === 'Weak-point arms & delts')).toBe(true)
  })

  it('progresses the conditioning as printed', () => {
    const wed = (n: number) => day(addDaysIso('2026-12-23', (n - 1) * 7)).items[0]
    const sat = (n: number) => day(addDaysIso('2026-12-26', (n - 1) * 7)).items[0].minutes
    expect([1, 4, 6, 9, 11, 12].map((n) => wed(n).detail)).toEqual(['4 × 3 min', '4 × 3 min', '4 × 4 min', '4 × 4 min', '5 × 4 min', '5 × 4 min'])
    // Deloads: Wednesday intervals become 30 min easy Zone 2, and no PM sessions.
    for (const n of [5, 10]) expect(wed(n)).toMatchObject({ title: 'Z2 easy (replaces intervals)', minutes: 30 })
    expect(titles('2027-01-18')).toEqual(['Upper Body A'])
    expect(day('2027-01-18').items[0].detail).toBe('deload: cut sets by 40–50%, RPE 6–7')
    expect(day('2027-02-22').items[0].detail).toBe('deload: cut sets by 50%, RPE 6–7')
    // Saturday Zone 2: 45 min, +5 every 2–3 weeks to 60; 30 min easy in deload 2.
    expect(Array.from({ length: 12 }, (_, i) => sat(i + 1))).toEqual([45, 45, 45, 45, 45, 50, 50, 55, 55, 30, 60, 60])
  })

  it('has the four strength sessions as printed, with RPE, rest and cues in each exercise’s note', () => {
    expect(rx('UA', 0)).toMatchObject({ name: 'Incline dumbbell press (30°)', prescription: '4 × 6–8', sets: 4, deload_sets: 2,
      note: 'RPE 8 · rest 2.5 min. Plant feet firmly; keep ribcage stacked, no excessive lumbar arch.' })
    expect(rx('UA', 5)).toMatchObject({ name: 'SS-1 · EZ-bar curl', superset_group: 'SS-1', prescription: '3 × 10–12' })
    expect(rx('LA', 0)).toMatchObject({ name: 'Belt squat or hack squat', prescription: '4 × 6–8', note: expect.stringMatching(/^RPE 8 · rest 3 min\./) })
    expect(rx('LA', 1).prescription).toBe('3 × 8–10 / leg')
    expect(rx('UB', 1)).toMatchObject({ name: 'Single-arm cable row (seated or half-kneeling)', prescription: '4 × 10–12 / side' })
    expect(rx('LB', 0)).toMatchObject({ name: 'Trap bar deadlift (high handles)', prescription: '4 × 5–6', note: expect.stringMatching(/^RPE 7\.5–8 · rest 3 min\./) })
    expect(Object.fromEntries(Object.entries(plan.workouts).map(([k, w]) => [k, w.versions[0].exercises.length]))).toEqual({ UA: 7, LA: 6, UB: 7, LB: 6 })
    for (const d of plan.days) for (const it of d.items) if (it.workout) expect(workoutOn(plan, it.workout, d.date), `${d.date} ${it.title}`).toBeTruthy()
  })

  it('starts every Mon–Sat session with the spine warm-up, not Sunday', () => {
    expect(plan.routines![0]).toMatchObject({ name: 'Scoliosis & spine warm-up', minutes: 12 })
    expect(plan.routines![0].steps).toHaveLength(6)
    expect(routinesOn(plan, day('2026-12-26')).map((r) => r.routine.name)).toEqual(['Scoliosis & spine warm-up'])
    expect(routinesOn(plan, day('2026-12-27'))).toEqual([])
  })

  it('has the nutrition framework: 200 g protein, two anchor meals, no calorie number', () => {
    const f = foodOn(plan, day('2026-12-21'))
    expect(plan.targets.day).toMatchObject({ protein: 200 })
    expect(plan.targets.day.kcal).toBeUndefined()
    expect(f.meals.map((m) => m.name)).toEqual(['Pre-AM training (optional)', 'Meal 1: post-training anchor', 'Meal 2: evening anchor'])
    expect(f.meals[1].food).toMatch(/^Late morning or midday\. Center it on lean whole-food protein \(e\.g\. 10–12 oz chicken breast/)
    expect(notesOn(plan, '2027-01-04').map((n) => n.title)).toEqual(expect.arrayContaining(['Core execution rule', 'Conditioning', 'Recomposition check-in']))
  })
})

describe('checking a plan file', () => {
  const minimal = { format: 'durata-plan', version: 1, id: 'x', name: 'X', start: '2027-01-04', end: '2027-01-05', phases: [], weeks: [], targets: {}, workouts: {},
    days: [{ date: '2027-01-05', items: [] }, { date: '2027-01-04', items: [{ type: 'run', title: 'Run', miles: 3 }] }] }

  it('takes a minimal plan, sorting its days', () => {
    const r = checkPlan(minimal)
    expect('plan' in r && r.plan.days.map((d) => d.date)).toEqual(['2027-01-04', '2027-01-05'])
  })

  it('says exactly what is wrong', () => {
    const bad = { ...minimal, version: 2, days: [{ date: '2027-01-04', target: 'nope', items: [{ type: 'swim', title: '', workout: 'Z', miles: '3' }] }, { date: '2027-01-04', items: [] }] }
    const r = checkPlan(bad) as { errors: string[] }
    expect(r.errors).toEqual(expect.arrayContaining([
      'version: must be 1',
      'day 2027-01-04.target: "nope" isn\'t in targets',
      expect.stringMatching(/items\[0\]\.type: must be one of/),
      'day 2027-01-04.items[0].title: is missing',
      'day 2027-01-04.items[0].miles: must be a number',
      'day 2027-01-04.items[0].workout: "Z" isn\'t in workouts',
      'day 2027-01-04: is listed twice',
    ]))
    expect(checkPlan(null)).toEqual({ errors: [expect.stringContaining('not a plan')] })
    expect(checkPlan({ ...minimal, food: { meals: [{ food: 'x' }] } })).toEqual({ errors: ['food.meals: must be a list of { name, food }'] })
    expect(checkPlan({ ...minimal, workouts: { A: { name: 'A', versions: [{ label: 'x', start: '2027-01-01', end: '2027-02-01', exercises: [{ name: 'Row', prescription: '3 × 10', sets: 0 }] }] } } }))
      .toEqual({ errors: ['workouts.A.versions[0].exercises[0].sets: must be a whole number from 1 to 20'] })
  })

  it('accepts the examples in the format guide', () => {
    // Each JSON block in docs/plan-format.md, dropped into a minimal plan, passes the check.
    const blocks = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1].trim())
    expect(blocks).toHaveLength(3)
    const [day, targets, workouts] = blocks
    const p = { ...minimal, ...JSON.parse(`{${targets}}`), ...JSON.parse(`{${workouts}}`), days: [{ ...JSON.parse(day), target: 'p1-train' }] }
    p.days[0].items[0].workout = 'A'
    expect(checkPlan(p)).toMatchObject({ plan: { id: 'x' } })
  })
})
