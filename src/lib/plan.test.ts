import { describe, expect, it } from 'vitest'
import raw from '../plans/recomp-vo2max.json'
import guide from '../../docs/plan-format.md?raw'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, phaseOf, routinesOn, weekOf, workoutOn } from './plan'

const plan = (() => {
  const r = checkPlan(raw)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the Recomp + VO2max plan file', () => {
  const day = (d: string) => dayOf(plan, d)!
  const kcal = (d: string) => plan.targets[day(d).target!]?.kcal
  const titles = (d: string) => day(d).items.map((i) => i.title)

  it('has every day from Mon, Dec 14 to Sun, Nov 28, once', () => {
    expect(plan.days).toHaveLength(350)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-14', i)))
    expect(plan.race).toBeUndefined()
  })

  it('has the 50 weeks, deloads, test weeks and weight goals as printed', () => {
    expect(plan.weeks).toHaveLength(50)
    expect(plan.weeks[0]).toMatchObject({ number: 1, start: '2026-12-14', goalLb: 219, test: true })
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48])
    expect(plan.weeks.filter((w) => w.test).map((w) => w.number)).toEqual([1, 12, 24, 36, 48])
    expect(plan.weeks.find((w) => w.number === 14)).toMatchObject({ goalLb: 204.5 })
    expect(plan.weeks.at(-1)).toMatchObject({ number: 50, start: '2027-11-22', goalLb: 196 })
    // Friday's Z2 run, week by week (the "Fri run" column).
    const fri = plan.weeks.map((w) => day(addDaysIso(w.start, 4)).items[0].minutes)
    expect(fri.slice(0, 13)).toEqual([45, 45, 45, 40, 50, 50, 50, 40, 55, 55, 55, 40, 60])
    expect(fri.slice(20, 29)).toEqual([65, 65, 65, 40, 70, 70, 70, 40, 70])
    expect(fri.slice(36)).toEqual([60, 60, 60, 40, 60, 60, 60, 40, 60, 60, 60, 40, 60, 60])
  })

  it('has the days as printed, with optional PM sessions', () => {
    expect(day('2026-12-14').items).toEqual([
      { type: 'strength', title: 'Lower A · heavy', workout: 'LA', detail: 'Test: trap-bar 5RM' },
      { type: 'run', title: 'Z2 run', minutes: 30 },
      { type: 'bike', title: 'PM: Z2 bike 45 + stretch 15', minutes: 60, optional: true },
    ])
    expect(titles('2026-12-15')).toEqual(['Cooper 12-min test', 'Upper A · push', 'PM: walk'])
    expect(titles('2026-12-16')).toEqual(['Lower B · volume', 'Z2 bike or row', 'PM: easy run 40 + mobility 20'])
    expect(titles('2026-12-17')).toEqual(['Bike 30/15', 'Upper B · pull']) // test week: no PM on Thursday
    expect(day('2026-12-17').items[1].detail).toBe('Test: pull-ups, incl. 8RM')
    expect(titles('2026-12-18')).toEqual(['Z2 run', 'Athletic + core', 'PM: stretch 30 + walk 30'])
    expect(titles('2026-12-19')).toEqual(['Gym · upper + arms', 'Walk', 'Mobility'])
    expect(titles('2026-12-20')).toEqual(['Gym · legs + core', 'Walk', 'Mobility'])
    expect(titles('2026-12-24')).toEqual(['Bike 30/15', 'Upper B · pull', 'PM: Z2 bike 45 + arms or abs 15'])
    expect(day('2026-12-22').items[0]).toEqual({ type: 'run', title: 'Run intervals', detail: '4 × 3 min' })
    // Deload: shorter, 2 sets per lift, no PM sessions.
    expect(day('2027-01-04').items).toEqual([
      { type: 'strength', title: 'Lower A · heavy', workout: 'LA', detail: '2 work sets per lift, same weight' },
      { type: 'run', title: 'Z2 run', minutes: 25 },
    ])
    expect(day('2027-01-07').items[0]).toMatchObject({ detail: '2 × 8 × 30/15' })
    expect(day('2027-01-06').items[1]).toMatchObject({ minutes: 20 })
    // Test + deload weeks.
    expect(day('2027-03-01').items[0].detail).toBe('Test: trap-bar 5RM · deload: 2 work sets per lift')
    expect(titles('2027-03-04')).toEqual(['Bike 20-min test', 'Upper B · pull'])
    expect(titles('2027-11-09')).toEqual(['Cooper 12-min test', 'Upper A · push'])
    // Intervals through the year.
    expect(day('2027-02-11').items[0]).toMatchObject({ detail: '3 × 13 × 30/15' })
    expect(day('2027-04-06').items[0]).toMatchObject({ detail: '6 × 4 min' })
    expect(day('2027-05-04').items[0]).toMatchObject({ detail: '5 × 5 min' })
    expect(day('2027-06-29').items[0]).toMatchObject({ title: 'Hill intervals', detail: '6 × 4 min' })
    expect(day('2027-07-01').items[0]).toMatchObject({ detail: '4 × 11 × 30/15' })
    expect(day('2027-09-21').items[0]).toMatchObject({ detail: '4 × 5 min' })
    expect(day('2027-11-16').items[0]).toMatchObject({ detail: '4 × 4 min' })
    // PM sessions are 60 min; Wednesday's run is 40 in Phase 1, 45 from Mar 8.
    expect(day('2026-12-16').items[2]).toMatchObject({ minutes: 60, optional: true })
    expect(day('2027-03-10').items[2]).toMatchObject({ title: 'PM: easy run 45 + mobility 15', minutes: 60 })
    expect(day('2026-12-15').items[2]).toMatchObject({ minutes: 60 })
    expect(day('2026-12-18').items[2].detail).toMatch(/^stretch 2 rounds of 90 s each: 90\/90 hip switches/)
  })

  it('has the daily food targets as printed', () => {
    expect([kcal('2026-12-14'), kcal('2026-12-18'), kcal('2026-12-19'), kcal('2026-12-20')]).toEqual([3100, 3100, 2700, 2700])
    expect([kcal('2027-01-04'), kcal('2027-01-09')]).toEqual([2900, 2700]) // cut deload
    expect([kcal('2027-03-01'), kcal('2027-05-14'), kcal('2027-05-16')]).toEqual([2900, 3100, 2700])
    expect([kcal('2027-05-17'), kcal('2027-05-22')]).toEqual([3600, 3100]) // recomp from May 17
    expect([kcal('2027-05-24'), kcal('2027-06-21'), kcal('2027-11-08'), kcal('2027-11-13')]).toEqual([3400, 3400, 3400, 3100])
    expect(plan.targets['rc-wk'].protein).toBe(200)
  })

  it('gives each lifting day its phase’s doses', () => {
    const rx = (k: string, d: string, name: string) => workoutOn(plan, k, d)!.version.exercises.find((e) => e.name === name)?.prescription
    // The first lift each day: 2 warm-up sets, then the work sets (what the set log counts).
    expect(rx('LA', '2026-12-14', 'Trap-bar deadlift')).toBe('2 WU + 4 × 6')
    expect(workoutOn(plan, 'LA', '2026-12-14')!.version.exercises[0].sets).toBe(4)
    expect(rx('LA', '2027-03-01', 'Trap-bar deadlift')).toBe('2 WU + 4 × 6') // the Mar 1 deload is at Phase 1 weights
    expect(rx('LA', '2027-03-08', 'Trap-bar deadlift')).toBe('2 WU + 5 × 5')
    expect(rx('LA', '2027-05-31', 'Trap-bar deadlift')).toBe('2 WU + 5 × 4')
    expect(rx('LA', '2027-08-23', 'Trap-bar deadlift')).toBe('2 WU + 5 × 3')
    expect(rx('LA', '2027-08-23', 'Rear-foot split squat')).toBe('3 × 6 ea')
    expect(rx('UA', '2027-08-31', 'Incline dumbbell press')).toBe('2 WU + 5 × 5')
    expect(workoutOn(plan, 'Ath', '2026-12-18')!.version.exercises[0]).toEqual({ name: 'Kettlebell swing, heavy', prescription: '2 WU + 4 × 10', sets: 4 })
    expect(rx('Ath', '2027-09-03', 'Kettlebell swing, heavy')).toBe('2 WU + 5 × 8')
    expect(rx('LB', '2027-06-02', 'Copenhagen plank')).toBe('3 × 30 s ea')
    expect(rx('UB', '2027-06-03', 'Pull-up (assist if needed)')).toBe('2 WU + 5 × 5, +load')
        expect(rx('Sat', '2027-06-05', 'Machine chest press')).toBe('2 WU + 4 × 12')
    expect(rx('Sun', '2027-03-14', '45° back extension')).toBe('3 × 10, +load')
    expect(workoutOn(plan, 'Sun', '2026-12-20')!.version.exercises.find((e) => e.name === 'Farmer carry, 40 yd')!.sets).toBe(3)
    for (const d of plan.days) for (const it of d.items) if (it.type === 'strength') {
      const w = workoutOn(plan, it.workout!, d.date)!
      expect(w.version.start <= d.date && d.date <= w.version.end, `${d.date} ${it.title}`).toBe(true)
    }
  })

  it('shows the 25-minute warm-up + scoliosis block every day', () => {
    expect(routinesOn(plan, day('2026-12-14')).map((r) => r.routine.name)).toEqual(['Warm-up + scoliosis'])
    expect(routinesOn(plan, day('2027-11-28')).map((r) => r.routine)).toMatchObject([{ minutes: 25, steps: expect.arrayContaining(['Bike or row, easy, 5 min']) }])
  })

  it('gives each day its meals from the meal plan: the weekday’s dinner and the period’s additions', () => {
    const meals = (d: string) => foodOn(plan, day(d)).meals.map((m) => (m.add ? `${m.name} + ${m.add}` : m.name))
    expect(meals('2026-12-14')).toEqual(['Recovery bowl + 1 banana', 'Dinner: salmon + 1.5 cups rice (+1 cup with the PM session)'])
    expect(meals('2026-12-17')).toEqual(['Recovery bowl + 1 banana', 'Dinner: chicken burrito bowl + 1.5 cups rice']) // no PM
    expect(meals('2026-12-18')[1]).toBe('Dinner: steak and potatoes + 1.5 cups rice (+1 cup with the PM session)')
    expect(meals('2026-12-19')).toEqual(['Recovery bowl', 'Dinner: salmon']) // cut weekend
    expect(meals('2027-01-05')).toEqual(['Recovery bowl', 'Dinner: chicken burrito bowl + 1 cup rice']) // cut deload
    expect(meals('2027-05-17')).toEqual(['Recovery bowl + 2 bananas', 'During AM session + 50 g carbs', 'Dinner: salmon + 2.5 cups rice (+2 cups with the PM session)'])
    expect(meals('2027-05-25')).toEqual(['Recovery bowl + 1 banana', 'Dinner: chicken burrito bowl + 3 cups rice']) // recomp deload
    expect(meals('2027-05-23')).toEqual(['Recovery bowl + 1 banana', 'Dinner: chicken burrito bowl + 1.5 cups rice']) // recomp weekend
    const mon = foodOn(plan, day('2026-12-14'))
    expect(mon.meals[1].food).toMatch(/^11 oz cooked salmon, 1 cup cooked lentils, 20 oz baked sweet potato.*Plus the greens: 3 cups spinach/)
    expect(mon.meals[0].food).toMatch(/^Within an hour after your morning session.*1 cup plain nonfat Greek yogurt, 2 scoops whey/)
    expect(mon.notes[0]).toMatch(/^Two meals and no lunch/)
    expect(mon.notes.at(-1)).toMatch(/^Doing the PM session\? Add 1 cup of rice/)
    expect(foodOn(plan, undefined)).toEqual({ meals: [], notes: [] })
  })

  it('falls back to a day type’s meals, then the plan’s, when a day lists none', () => {
    const base = { ...plan, days: plan.days.map((d) => ({ ...d, meals: undefined })) }
    const p = { ...base, food: { ...base.food, meals: [{ name: 'Lunch', food: 'Soup' }] }, targets: { ...base.targets, 'cut-we': { ...base.targets['cut-we'], meals: [{ name: 'Breakfast', food: 'Oats' }] } } }
    expect(foodOn(p, dayOf(p, '2026-12-19')).meals).toEqual([{ name: 'Breakfast', food: 'Oats' }])
    expect(foodOn(p, dayOf(p, '2026-12-15')).meals).toEqual([{ name: 'Lunch', food: 'Soup' }])
  })

  it('finds the week, phase and notes for a date', () => {
    expect(weekOf(plan, '2026-12-15')).toMatchObject({ number: 1 })
    expect(weekOf(plan, '2026-12-13')).toBeUndefined()
    expect(phaseOf(plan, '2027-03-08')!.name).toBe('Phase 2 · Build')
    expect(phaseOf(plan, '2027-08-23')!.name).toBe('Phase 4 · Strength')
    const titles = (d: string) => notesOn(plan, d).map((n) => n.title)
    expect(titles('2026-12-15')).toEqual(expect.arrayContaining(['When to change the plan', 'This month', 'Set up this week', 'Test week numbers · week 1']))
    expect(notesOn(plan, '2027-05-17').find((n) => n.title === 'When to change the plan')!.bullets[0]).toContain('more than 2 lb off 196')
    expect(titles('2027-11-10')).toContain('Test week numbers · week 48')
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
