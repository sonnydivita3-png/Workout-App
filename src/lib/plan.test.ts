import { describe, expect, it } from 'vitest'
import raw from '../plans/asc-prep.json'
import guide from '../../docs/plan-format.md?raw'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, phaseOf, routinesOn, weekOf, workoutOn } from './plan'

const plan = (() => {
  const r = checkPlan(raw)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the ASC surgery prep plan file', () => {
  const day = (d: string) => dayOf(plan, d)!
  const kcal = (d: string) => plan.targets[day(d).target!]?.kcal

  it('has every day from the bridge week to three weeks after surgery, once', () => {
    expect(plan.days).toHaveLength(371)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-11-30', i)))
    expect(day('2026-12-02')).toMatchObject({ items: [], label: 'Bridge week: old plan, kept light' })
    expect(plan.race).toMatchObject({ date: '2027-11-15', label: 'Surgery' })
  })

  it('has the 49 weeks, deloads, test weeks, Saturday lengths and weight goals as printed', () => {
    expect(plan.weeks).toHaveLength(49)
    expect(plan.weeks[0]).toMatchObject({ number: 1, start: '2026-12-07', long: '75 min', goalLb: 220, test: true })
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([4, 8, 17, 21, 30, 34, 43])
    expect(plan.weeks.filter((w) => w.test).map((w) => w.number)).toEqual([1, 12, 25, 38, 47])
    expect(plan.weeks.find((w) => w.number === 33)).toMatchObject({ long: '165 min', goalLb: 201 })
    expect(plan.weeks.at(-1)).toMatchObject({ number: 49, start: '2027-11-08' })
    // Each week's Saturday is as long as the week says.
    for (const w of plan.weeks.slice(0, 47)) {
      const sat = day(addDaysIso(w.start, 5)).items[0]
      expect(`${sat.minutes} min`, `week ${w.number}`).toBe(w.long)
    }
  })

  it('has the days as printed', () => {
    const titles = (d: string) => day(d).items.map((i) => i.title)
    // Monday: Z2 run and tendon work. Friday: rest.
    expect(titles('2026-12-07')).toEqual(['Z2 run', 'Tendon + small muscles'])
    expect(day('2026-12-07').items[0]).toMatchObject({ minutes: 50 })
    expect(day('2026-12-11')).toMatchObject({ items: [], label: 'Rest · walk 30–45 min, optional' })
    expect(day('2027-09-03')).toMatchObject({ items: [], label: 'Rest · walk 30–45 min, optional · post-op skills, 5 min' })
    expect(titles('2027-11-08')).toEqual(['Z2 run', 'Tendon + small muscles (light)'])
    expect(day('2027-11-12')).toMatchObject({ items: [], label: 'Rest · walk 30–45 min, optional · post-op skills, 5 min' })
    expect(day('2026-12-08').items).toEqual([{ type: 'strength', title: 'Strength A', workout: 'A', detail: 'trap-bar test set' }, { type: 'run', title: 'Z2 run', minutes: 25 }])
    expect(titles('2026-12-09')).toEqual(['Bike test', 'Scoliosis + shoulder', 'Z2 bike'])
    expect(day('2026-12-12').items[0]).toEqual({ type: 'run', title: 'Long run', minutes: 75, detail: 'run ≤ 8 mi, then hike' })
    expect(titles('2026-12-13')).toEqual(['Athleticism', 'Run + pickups', 'Mobility'])
    expect(day('2027-01-06').items[0]).toMatchObject({ title: 'Bike intervals', detail: '4 × 3 min' })
    expect(day('2027-01-10').items[1]).toMatchObject({ title: 'Hills', detail: '8 × 1 min' })
    expect(day('2027-06-02').items[0]).toMatchObject({ detail: '5 × 4 min' })
    expect(day('2027-07-24').items[0]).toMatchObject({ minutes: 165, detail: 'run ≤ 12 mi, then hike' })
    expect(titles('2027-08-31')).toEqual(['Strength A', 'Z2 run', 'Post-op skills'])
    expect(day('2027-10-26').items[0].detail).toBeUndefined() // final tests: no trap-bar test
    expect(titles('2027-11-07')).toEqual(['Balance + get-ups', 'Hills', 'Mobility'])
    expect(day('2027-11-11')).toMatchObject({ label: 'Last lifting day' })
    expect(day('2027-11-14')).toMatchObject({ label: 'Surgery tomorrow', items: [{ title: 'Walk', detail: '20 min' }] })
    expect(day('2027-11-16')).toMatchObject({ items: [], label: 'Recovery: your team’s plan' })
  })

  it('has the daily food targets as printed', () => {
    expect([kcal('2026-12-11'), kcal('2026-12-07'), kcal('2026-12-08'), kcal('2026-12-12')]).toEqual([2800, 3200, 3200, 3600]) // cut: Friday rest, Monday training
    expect([kcal('2027-01-01'), kcal('2026-12-28'), kcal('2027-01-02'), kcal('2027-01-03')]).toEqual([2800, 3000, 3200, 3000]) // deload
    expect([kcal('2027-02-23'), kcal('2027-02-27')]).toEqual([3000, 3200]) // test week 12 eats like a deload
    expect([kcal('2027-07-27'), kcal('2027-07-31')]).toEqual([3000, 3200]) // last cut deload
    expect([kcal('2027-08-06'), kcal('2027-08-02'), kcal('2027-08-07')]).toEqual([3100, 3500, 4100]) // maintenance
    expect([kcal('2027-09-28'), kcal('2027-10-02')]).toEqual([3500, 4100]) // maintenance deload
    expect([kcal('2027-11-05'), kcal('2027-11-01'), kcal('2027-11-06'), kcal('2027-11-14')]).toEqual([3100, 3300, 3500, 3300]) // taper
    expect(plan.targets['cut-train'].protein).toBe(200)
    expect(day('2026-12-02').target).toBeUndefined()
    expect(day('2027-11-15').target).toBeUndefined()
  })

  it('gives each lifting day its phase’s doses', () => {
    const rx = (k: string, d: string, name: string) => workoutOn(plan, k, d)!.version.exercises.find((e) => e.name === name)?.prescription
    expect(rx('A', '2026-12-08', 'Trap-bar deadlift')).toBe('4 × 8')
    expect(rx('A', '2027-03-02', 'Trap-bar deadlift')).toBe('4 × 5')
    expect(rx('A', '2027-06-01', 'Trap-bar deadlift')).toBe('5 × 3–5')
    expect(rx('A', '2027-08-31', 'Trap-bar deadlift')).toBe('3 × 5, ~85%')
    expect(rx('A', '2027-11-02', 'Trap-bar deadlift')).toBe('2 × 5 light')
    expect(rx('B', '2026-12-10', 'Hamstring curl')).toBe('3 × 6–8 slider')
    expect(rx('B', '2027-03-04', 'Hamstring curl')).toBe('3 × 5 Nordic')
    expect(rx('B', '2027-11-04', 'Hamstring curl')).toBeUndefined() // not in the taper
    expect(rx('Tend', '2027-06-04', 'Spanish squat hold')).toBe('5 × 45 s')
    expect(rx('Athl', '2026-12-13', 'Low box jump, step down')).toBeUndefined() // box jumps join in Phase 2
    expect(rx('Athl', '2027-03-07', 'Low box jump, step down')).toBe('3 × 5')
    expect(workoutOn(plan, 'Athl', '2027-11-07')!.version.exercises.map((e) => e.name)).toEqual(['Balance reach, 3 ways', 'Shuffle + carioca, 20 yd', 'Turkish get-up, light', 'Floor to stand, no twist'])
    expect(rx('Scol', '2027-05-05', 'Cable ER at 90°')).toBe('3 × 12 ea, +1 right')
    expect(workoutOn(plan, 'B', '2026-12-10')!.version.exercises.find((e) => e.name === 'Farmer carry, 40 yd')!.sets).toBe(3)
    // Every lifting day finds its workout, with a version that covers that date.
    for (const d of plan.days) for (const it of d.items) if (it.type === 'strength') {
      const w = workoutOn(plan, it.workout!, d.date)!
      expect(w.version.start <= d.date && d.date <= w.version.end, `${d.date} ${it.title}`).toBe(true)
    }
  })

  it('shows the warm-up on session days and breathwork every night, twice a day from Aug 30', () => {
    const on = (d: string) => routinesOn(plan, day(d)).map((r) => r.routine.name)
    expect(on('2026-12-02')).toEqual([]) // bridge week
    expect(on('2026-12-11')).toEqual(['Breathwork']) // Friday rest
    expect(on('2026-12-07')).toEqual(['Warm-up', 'Breathwork'])
    expect(on('2026-12-08')).toEqual(['Warm-up', 'Breathwork'])
    expect(on('2027-09-03')).toEqual(['Breathwork · morning', 'Breathwork · night'])
    expect(on('2027-08-31')).toEqual(['Warm-up', 'Breathwork · morning', 'Breathwork · night'])
    expect(on('2027-11-15')).toEqual([])
  })

  it('gives each day its meals from the meal plan: the weekday’s dinner plate and the period’s additions', () => {
    const meals = (d: string) => foodOn(plan, day(d)).meals.map((m) => (m.add ? `${m.name} + ${m.add}` : m.name))
    expect(meals('2026-12-07')).toEqual(['Recovery bowl + 1 banana', 'Dinner: salmon + 2 cups rice', 'Salad', 'Dessert'])
    expect(meals('2026-12-08')).toEqual(['Recovery bowl + 1 banana', 'Dinner: chicken burrito bowl + 2 cups rice', 'Salad', 'Dessert'])
    expect(meals('2026-12-11')).toEqual(['Recovery bowl + 1 banana', 'Dinner: steak and potatoes', 'Salad', 'Dessert']) // cut Friday rest
    expect(meals('2026-12-12')).toEqual(['Recovery bowl + 1 banana', 'During training + 75 g carbs', 'Dinner: salmon + 2.5 cups rice', 'Salad', 'Dessert'])
    expect(meals('2026-12-29')[1]).toBe('Dinner: chicken burrito bowl + 1 cup rice') // deload training day
    expect(meals('2027-01-02')[1]).toBe('Dinner: salmon + 2 cups rice') // deload Saturday
    expect(meals('2027-08-06')[1]).toBe('Dinner: steak and potatoes + 1.5 cups rice') // maintenance Friday rest
    expect(meals('2027-08-03').slice(0, 2)).toEqual(['Recovery bowl + 2 bananas', 'During training + 50 g carbs'])
    expect(meals('2027-08-07').slice(0, 3)).toEqual(['Recovery bowl + 2 bananas, oats and honey', 'During training + 100 g carbs', 'Dinner: salmon + 3 cups rice'])
    expect(meals('2027-11-06')).toEqual(['Recovery bowl + 2 bananas', 'Dinner: salmon + 3 cups rice', 'Salad', 'Dessert']) // taper Saturday
    // What's in each comes from the recipes; notes are the plan's, then the day type's.
    const sat = foodOn(plan, day('2026-12-12'))
    expect(sat.meals[2].food).toMatch(/^9 oz cooked salmon, 18 oz baked sweet potato/)
    expect(sat.meals[0].food).toMatch(/^Within an hour after training \(on Friday, your first meal\)\. 1 cup plain nonfat Greek yogurt, 1.5 scoops whey/)
    expect(sat.notes.at(-1)).toMatch(/^Saturday’s during-training carbs are a floor/)
    expect(sat.notes[0]).toMatch(/^Two meals and no lunch/)
    // Days outside the plan's eating show nothing.
    expect(foodOn(plan, day('2026-12-02'))).toEqual({ meals: [], notes: [] })
    expect(foodOn(plan, day('2027-11-16'))).toEqual({ meals: [], notes: [] })
    expect(foodOn(plan, undefined)).toEqual({ meals: [], notes: [] })
  })

  it('falls back to a day type’s meals, then the plan’s, when a day lists none', () => {
    const base = { ...plan, days: plan.days.map((d) => ({ ...d, meals: undefined })) }
    const p = { ...base, food: { ...base.food, meals: [{ name: 'Lunch', food: 'Soup' }] }, targets: { ...base.targets, 'cut-sat': { ...base.targets['cut-sat'], meals: [{ name: 'Breakfast', food: 'Oats' }] } } }
    expect(foodOn(p, dayOf(p, '2026-12-12')).meals).toEqual([{ name: 'Breakfast', food: 'Oats' }])
    expect(foodOn(p, dayOf(p, '2026-12-08')).meals).toEqual([{ name: 'Lunch', food: 'Soup' }])
  })

  it('finds the week, phase and notes for a date', () => {
    expect(weekOf(plan, '2026-12-08')).toMatchObject({ number: 1 })
    expect(weekOf(plan, '2026-12-02')).toBeUndefined()
    expect(phaseOf(plan, '2026-12-02')!.name).toBe('Bridge week')
    expect(phaseOf(plan, '2027-06-01')!.name).toContain('Peak')
    const titles = (d: string) => notesOn(plan, d).map((n) => n.title)
    expect(titles('2026-12-08')).toEqual(expect.arrayContaining(['When to change the plan', 'This month', 'December checklist', 'Test week numbers · week 1']))
    expect(notesOn(plan, '2027-09-10').find((n) => n.title === 'When to change the plan')!.bullets[0]).toContain('drifting more than 2 lb')
    expect(titles('2027-11-10')).toContain('Surgery week')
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
