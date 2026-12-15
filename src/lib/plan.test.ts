import { describe, expect, it } from 'vitest'
import raw from '../plans/clean-sheet-36wk.json'
import guide from '../../docs/plan-format.md?raw'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, phaseOf, routinesOn, weekOf, workoutOn } from './plan'

const plan = (() => {
  const r = checkPlan(raw)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the 36-Week Clean-Sheet plan file', () => {
  const day = (d: string) => dayOf(plan, d)!
  const kcal = (d: string) => plan.targets[day(d).target!]?.kcal
  const titles = (d: string) => day(d).items.map((i) => i.title)

  it('has every day from the launch week (Mon, Dec 14) to Sun, Aug 29, once', () => {
    expect(plan.id).toBe('clean-sheet-36wk-2027')
    expect(plan.days).toHaveLength(259)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-14', i)))
  })

  it('has the launch week as printed: it starts Tue, Dec 15 after Monday’s heavy leg day', () => {
    expect(day('2026-12-14')).toEqual({ date: '2026-12-14', label: 'Heavy leg day, done before the plan', items: [] })
    expect(day('2026-12-15').items).toEqual([
      { type: 'strength', title: 'Upper push/pull (no legs)', workout: 'Up', detail: 'Test: iso chest 8RM, iso row 8RM, max chin-ups' },
      { type: 'mobility', title: 'Spine lab A', minutes: 25, workout: 'LabA' },
      { type: 'other', title: 'Z2 flush', minutes: 20, note: 'Easy, to respect Monday’s heavy leg day.' },
    ])
    expect(workoutOn(plan, 'Up', '2026-12-15')!.version.exercises.map((e) => [e.name, e.prescription, e.sets])).toEqual([
      ['Iso-lateral chest press', '2 WU + 3 × 8, to an 8RM', 3], ['Iso-lateral chest-supported row', '2 WU + 3 × 8, to an 8RM', 3],
      ['Neutral-grip chin-up', '1 WU + 1 max + 1 back-off', 2], ['1-arm cable face pull to ER', '3 × 15 ea', 3]])
    // The 2k row is done fresh on Wednesday, with no lifting.
    expect(day('2026-12-16')).toMatchObject({ label: 'Fresh day (no lifting)' })
    expect(titles('2026-12-16')).toEqual(['RowErg 2,000 m test', 'Spine lab B'])
    expect(titles('2026-12-17')).toEqual(['Strength B', 'Z2 easy'])
    expect(day('2026-12-17').items[0].detail).toBe('Test: hip thrust 6RM')
    expect(day('2026-12-18').items[0].detail).toBe('Light legs, fresh for Saturday')
    expect(titles('2026-12-19')).toEqual(['1.5-mile run test', 'Full flex'])
    // Timed tests ask for the time on Today.
    expect(plan.days.flatMap((d) => d.items.filter((i) => i.benchmark).map((i) => `${d.date} ${i.benchmark}`))).toEqual([
      '2026-12-16 row_2k', '2026-12-19 run_1_5mi', '2027-03-09 row_2k', '2027-03-13 run_1_5mi', '2027-06-01 row_2k', '2027-06-05 run_1_5mi', '2027-08-24 row_2k', '2027-08-28 run_1_5mi'])
    expect(day('2026-12-20')).toMatchObject({ label: 'Mandatory full rest', items: [{ title: 'Walk' }] })
    expect([15, 16, 17, 18, 19, 20].map((d) => kcal(`2026-12-${d}`))).toEqual([2550, 2550, 2550, 2550, 2550, 2200])
    expect(plan.days.filter((d) => d.date < '2026-12-21').flatMap((d) => d.items).some((i) => i.optional)).toBe(false)
    expect(phaseOf(plan, '2026-12-15')!.name).toBe('Launch week')
    expect(weekOf(plan, '2026-12-15')).toBeUndefined()
  })

  it('starts every training day with the 15-min spine primer, but not Sunday', () => {
    const on = (d: string) => routinesOn(plan, day(d)).map((r) => r.routine.name)
    expect(plan.routines![0]).toMatchObject({ name: 'Spine primer', minutes: 15 })
    expect(plan.routines![0].steps[0]).toBe('Row or bike, 5 min easy')
    for (const d of ['2026-12-15', '2026-12-21', '2026-12-26', '2027-08-28']) expect(on(d), d).toEqual(['Spine primer'])
    for (const d of ['2026-12-14', '2026-12-20', '2026-12-27', '2027-08-29']) expect(on(d), d).toEqual([])
  })

  it('has the 36 weeks, deloads, test weeks and weight goals as printed', () => {
    expect(plan.weeks).toHaveLength(36)
    expect(plan.weeks.filter((w) => w.down).map((w) => w.number)).toEqual([6, 11, 18, 23, 30, 35])
    expect(plan.weeks.filter((w) => w.test).map((w) => w.number)).toEqual([12, 24, 36])
    expect(plan.weeks.map((w) => w.goalLb)).toEqual([219.2, 218.7, 217.3, 216, 214.6, 214.6, 213.3, 211.9, 210.6, 209.2, 209.2, 207.9,
      206.7, 205.5, 204.3, 203.1, 201.9, 201.9, 200.7, 199.5, 198.3, 197.1, 197.1, 195.9,
      195, 194.1, 193.2, 192.3, 191.4, 191.4, 190.5, 189.6, 188.7, 188.4, 188.4, 188.4])
    expect(phaseOf(plan, '2027-03-14')!.name).toBe('Block 1 · Engine & cut base')
    expect(phaseOf(plan, '2027-03-15')!.name).toBe('Block 2 · VO2max intensification')
    expect(phaseOf(plan, '2027-06-07')!.name).toBe('Block 3 · Final shred & maintain strength')
  })

  it('has the days as printed', () => {
    // Week 1: a normal Block 1 week, with the leg press 6RM logged fresh on Monday.
    expect(day('2026-12-21').items).toEqual([
      { type: 'strength', title: 'Strength A', workout: 'A', detail: 'Test: leg press 6RM' },
      { type: 'other', title: 'Z2 finisher', minutes: 30, note: 'Post-lift Zone 2, low impact: incline, bike or row.' },
      { type: 'hike', title: 'PM: walk 45–60 min', optional: true },
    ])
    expect(day('2026-12-22').items[0]).toMatchObject({ title: 'Threshold', detail: '3 × 8 min' })
    expect(day('2026-12-26').items[0]).toMatchObject({ title: 'Incline VO2', detail: '5 × 3 min' })
    // A normal Block 1 week, with optional PM sessions every day but Sunday.
    expect(titles('2026-12-28')).toEqual(['Strength A', 'Z2 finisher', 'PM: walk 45–60 min'])
    expect(day('2026-12-28').items[1].minutes).toBe(30)
    expect(day('2026-12-29').items[0]).toMatchObject({ title: 'Threshold', detail: '3 × 8 min' })
    expect(day('2026-12-31').items.map((i) => [i.title, i.minutes, !!i.optional])).toEqual([['Z2 base', 60, false], ['Spine lab B', 35, false], ['PM: spin + stretch', 30, true]])
    expect(day('2027-01-02').items[0]).toMatchObject({ title: 'Incline VO2', detail: '5 × 3 min' })
    expect(day('2027-02-02').items[0]).toMatchObject({ detail: '3 × 10 min' })
    expect(day('2027-02-06').items[0]).toMatchObject({ detail: '4 × 4 min' })
    // Deload: 2 work sets, easy Zone 2, no PM sessions.
    expect(titles('2027-01-25')).toEqual(['Strength A', 'Z2 easy'])
    expect(day('2027-01-25').items[0].detail).toBe('2 work sets per lift, normal weight')
    expect(titles('2027-01-26')).toEqual(['Erg strides', 'Spine lab A'])
    expect(titles('2027-01-30')).toEqual(['Easy run + strides', 'Full flex'])
    // Block 2 and 3 conditioning.
    expect(day('2027-03-16').items[0]).toMatchObject({ title: 'Erg VO2', detail: '2 × 8 × 40/20 s' })
    expect(day('2027-03-18').items[0]).toMatchObject({ title: 'Z2 base', minutes: 70 })
    expect(day('2027-03-20').items[0]).toMatchObject({ title: 'Run VO2', detail: '4 × 4 min' })
    expect(day('2027-04-27').items[0]).toMatchObject({ detail: '3 × 8 × 40/20 s' })
    expect(day('2027-05-01').items[0]).toMatchObject({ detail: '5 × 4 min' })
    expect(day('2027-03-15').items[1].minutes).toBe(35)
    expect(day('2027-06-08').items[0]).toMatchObject({ title: 'Erg VO2', detail: '3 × 6 min' })
    expect(day('2027-06-10').items[0]).toMatchObject({ title: 'Z2 base', minutes: 60 })
    expect(day('2027-06-12').items[0]).toMatchObject({ title: 'Peak run', detail: '6 × 3 min' })
    // Test weeks 12, 24 and 36; the plan ends on Sun, Aug 29.
    for (const mon of ['2027-03-08', '2027-05-31', '2027-08-23']) expect(day(mon).items[0].detail).toBe('Test: leg press 6RM, iso chest 8RM')
    expect(day('2027-08-29')).toMatchObject({ label: 'Mandatory full rest · Plan complete!', items: [] })
  })

  it('has the daily food targets as printed: high days Mon, Tue, Wed, Fri, Sat; low days Thu, Sun', () => {
    const week = (mon: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => kcal(addDaysIso(mon, i)))
    expect(week('2026-12-21')).toEqual([2550, 2550, 2550, 2200, 2550, 2550, 2200])
    expect(day('2026-12-14').target).toBeUndefined()
    expect(week('2027-01-25')).toEqual([3050, 3050, 3050, 2650, 3050, 3050, 2650]) // deload + diet break
    expect(week('2027-03-01')).toEqual([3050, 3050, 3050, 2650, 3050, 3050, 2650])
    expect(week('2027-03-08')).toEqual([2550, 2550, 2550, 2200, 2550, 2550, 2200]) // retest week
    expect(week('2027-03-15')).toEqual([2400, 2400, 2400, 2050, 2400, 2400, 2050]) // Block 2
    expect(week('2027-04-19')).toEqual([2900, 2900, 2900, 2500, 2900, 2900, 2500])
    expect(week('2027-05-31')).toEqual([2400, 2400, 2400, 2050, 2400, 2400, 2050])
    expect(week('2027-06-07')).toEqual([2250, 2250, 2250, 1950, 2250, 2250, 1950]) // Block 3
    expect(week('2027-07-12')).toEqual([2800, 2800, 2800, 2400, 2800, 2800, 2400])
    expect(week('2027-08-09')).toEqual([2500, 2500, 2500, 2150, 2500, 2500, 2150]) // reverse diet
    expect(week('2027-08-16')).toEqual([2750, 2750, 2750, 2400, 2750, 2750, 2400])
    expect(week('2027-08-23')).toEqual([2900, 2900, 2900, 2500, 2900, 2900, 2500]) // maintenance
    expect(plan.targets['b1-hi']).toMatchObject({ protein: 205, carbs: 255, fat: 75 })
    expect(plan.targets['b3-lo']).toMatchObject({ protein: 200, carbs: 145, fat: 65 })
    // Weeks 34–36 now have macros too.
    expect(plan.targets['rev-hi']).toMatchObject({ protein: 200, carbs: 260, fat: 70 })
    expect(plan.targets['dl35-lo']).toMatchObject({ protein: 200, carbs: 225, fat: 75 })
    expect(plan.targets['mt-hi']).toMatchObject({ protein: 200, carbs: 350, fat: 75 })
    // As scheduled no PM session reaches the 45 min the +200 kcal rule needs, so days don't offer it; the food notes explain.
    expect(plan.targets['b1-hi'].notes).toEqual(['Pre-AM fuel on high days: 30–40 g fast carbs + 25 g whey, counted in the day’s total.'])
    expect(plan.targets['b2-lo'].notes).toEqual([])
    expect(plan.notes!.find((n) => n.title === 'Food')!.bullets.join(' ')).toContain('the scheduled 35 min swim and 30 min spin don’t reach it')
    expect(Object.keys(plan.workouts)).toEqual(['A', 'B', 'C', 'LabA', 'LabB', 'Flex', 'Up'])
    // Each day's meals, sized to its targets: pre-AM fuel on high days only, and the dinner rotation.
    const meals = (d: string) => foodOn(plan, day(d)).meals.map((m) => (m.add ? `${m.name} + ${m.add}` : m.name))
    expect(meals('2026-12-21')).toEqual(['Pre-AM fuel', 'Recovery bowl', 'Afternoon anchor + 5 oz chicken · 1½ cups rice · ½ tbsp olive oil',
      'Dinner: salmon + 7 oz salmon · 12 oz sweet potato · 1½ tbsp olive oil'])
    expect(meals('2026-12-24')).toEqual(['Recovery bowl', 'Afternoon anchor + 7 oz chicken · ½ cup rice · ½ tbsp olive oil',
      'Dinner: chicken burrito bowl + 8 oz chicken · 1 cup rice · 2 tbsp olive oil'])
    expect(meals('2026-12-25')[3]).toBe('Dinner: steak and potatoes + 7 oz steak · 12 oz potatoes · 1½ tbsp olive oil')
    expect(meals('2027-01-25')[1]).toBe('Recovery bowl + 1 banana + 1 tbsp honey') // diet-break carbs
    expect(meals('2027-06-10')).toEqual(['Recovery bowl', 'Afternoon anchor + 6 oz chicken · ½ cup rice · ½ tbsp olive oil',
      'Dinner: chicken burrito bowl + 8 oz chicken · ½ cup rice · 1 tbsp olive oil'])
    // Every planned day has meals, and every meal has its ingredients.
    for (const d of plan.days) if (d.target) {
      const f = foodOn(plan, d)
      expect(f.meals.length, d.date).toBeGreaterThanOrEqual(3)
      for (const m of f.meals) expect(m.food, `${d.date} ${m.name}`).toBeTruthy()
    }
    expect(foodOn(plan, day('2026-12-21')).meals[1].food).toMatch(/^Within an hour after the AM session: 1 cup plain nonfat Greek yogurt, 1 scoop whey/)
  })

  it('gives each lifting and lab day its block’s doses', () => {
    const rx = (k: string, d: string, i: number) => workoutOn(plan, k, d)!.version.exercises[i]
    expect(rx('A', '2026-12-21', 0)).toMatchObject({ name: 'Pendulum squat or 45° leg press', prescription: '2 WU + 4 × 8–10', sets: 4, deload_sets: 2 })
    expect(rx('A', '2027-03-15', 0)).toMatchObject({ prescription: '2 WU + 5 × 6–8', sets: 5 })
    // One extra set on the squat and lunge in Blocks 1–2 for strength; Block 3 as printed.
    expect(['2026-12-25', '2027-03-19', '2027-06-11'].map((d) => rx('C', d, 0).prescription)).toEqual(['2 WU + 4 × 8–10 ea', '2 WU + 5 × 8–10 ea', '2 WU + 4 × 6–8 ea'])
    // No reps-in-reserve targets anywhere in the plan.
    expect(JSON.stringify(plan)).not.toMatch(/RIR|target_rir|in reserve/i)
    expect(rx('A', '2027-06-07', 0)).toMatchObject({ prescription: '2 WU + 4 × 4–6', sets: 4 })
    expect(rx('A', '2026-12-21', 2)).toMatchObject({ name: 'SS-1 · 1-arm kneeling lat pulldown', superset_group: 'SS-1', prescription: '3 × 10–12 ea' })
    expect(rx('B', '2027-06-09', 3)).toMatchObject({ name: 'SS-1 · Incline chest-supported Y-T-W', prescription: '3 × 10' })
    expect(rx('C', '2027-06-11', 6)).toMatchObject({ name: 'SS-3 · Heavy turf sled push', prescription: '5 × 20 yd', sets: 5 })
    expect(rx('LabA', '2027-06-08', 5)).toMatchObject({ name: 'Self-corrected axial elongation dead hang', prescription: '3 × 40 s' })
    expect(rx('LabB', '2027-03-18', 6)).toMatchObject({ prescription: '3 × 25 s ea' })
    expect([ '2026-12-24', '2027-03-18', '2027-06-10'].map((d) => rx('LabB', d, 5).prescription)).toEqual(['3 × 30 s', '3 × 35 s', '3 × 40 s'])
    // The same lift keeps one exercise key across blocks, so history carries over.
    expect(new Set(['2026-12-21', '2027-03-15', '2027-06-07'].map((d) => rx('A', d, 2).exercise_key))).toEqual(new Set(['one_arm_lat_pulldown']))
    for (const d of plan.days) for (const it of d.items) if (it.workout) {
      const w = workoutOn(plan, it.workout, d.date)!
      expect(w.version.start <= d.date && d.date <= w.version.end, `${d.date} ${it.title}`).toBe(true)
    }
  })

  it('finds the notes for a date', () => {
    const t = (d: string) => notesOn(plan, d).map((n) => n.title)
    expect(t('2026-12-15')).toEqual(expect.arrayContaining(['When to change the plan', 'Set up this week', 'This month', 'Baseline test numbers · launch week']))
    expect(t('2026-12-21')).toContain('Baseline test numbers · launch week') // the leg press 6RM is logged Dec 21
    expect(t('2027-08-25')).toContain('Final benchmark numbers · week 36')
    expect(weekOf(plan, '2027-08-29')).toMatchObject({ number: 36 })
    // Intervals carry RPE and pace or watt targets, not just heart rate.
    expect(day('2027-03-16').items[0].note).toContain('RPE 8.5–9/10, ~105–110% of 2k watts')
    expect(day('2027-06-12').items[0].note).toContain('~3k pace (1.5-mile test pace + 5–10 s/mi)')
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
