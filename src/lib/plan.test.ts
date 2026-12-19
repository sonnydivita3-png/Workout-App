import { describe, expect, it } from 'vitest'
import raw from '../plans/weekly.json'
import guide from '../../docs/plan-format.md?raw'
import { addDaysIso, checkPlan, dayOf, foodOn, notesOn, routinesOn, workoutOn } from './plan'

const plan = (() => {
  const r = checkPlan(raw)
  if ('errors' in r) throw new Error(r.errors.join('\n'))
  return r.plan
})()

describe('the weekly strength & conditioning plan file', () => {
  const day = (d: string) => dayOf(plan, d)!
  const titles = (d: string) => day(d).items.map((i) => i.title)
  const ex = (k: string) => workoutOn(plan, k, '2027-01-04')!.version.exercises.map((e) => [e.name, e.prescription, e.sets, e.exercise_key])

  it('repeats the same week from Mon, Dec 21, 2026 for 52 weeks, with no food, phases or deloads', () => {
    expect(plan.id).toBe('weekly-strength-conditioning-2027')
    expect(plan.start).toBe('2026-12-19')
    expect(plan.days).toHaveLength(366)
    plan.days.forEach((d, i) => expect(d.date).toBe(addDaysIso('2026-12-19', i)))
    const weekly = plan.days.slice(2)
    weekly.forEach((d, i) => expect(d.items, d.date).toEqual(weekly[i % 7].items))
    expect(plan.weeks[0]).toEqual({ number: 1, start: '2026-12-21' })
    expect(plan.weeks).toHaveLength(52)
    expect(plan.weeks.some((w) => w.down)).toBe(false)
    expect(plan.phases).toEqual([])
    expect(plan.targets).toEqual({})
    expect(foodOn(plan, day('2026-12-21')).meals).toEqual([])
    expect(notesOn(plan, '2026-12-21')).toEqual([])
  })

  it('has the week as written', () => {
    expect(titles('2026-12-21')).toEqual(['Deadlift day', 'Z2 shake out'])
    expect(titles('2026-12-22')).toEqual(['Bench day', 'Assault bike Tabata', 'SkiErg Tabata'])
    expect(titles('2026-12-23')).toEqual(['Lat pulldown day', 'Sled push/pull', 'Rower'])
    expect(titles('2026-12-24')).toEqual(['Leg press day', 'Z2 shake out'])
    expect(titles('2026-12-25')).toEqual(['Military press day', '12-3-30'])
    expect(day('2026-12-21').items[1].minutes).toBe(20)
    expect(day('2026-12-22').items.slice(1).map((i) => [i.minutes, i.detail])).toEqual([[8, '20 s hard / 10 s easy'], [8, '20 s hard / 10 s easy']])
    expect(day('2026-12-23').items.slice(1).map((i) => i.minutes)).toEqual([10, 10])
    expect(day('2026-12-25').items[1]).toMatchObject({ minutes: 30, detail: '12% incline, 3 mph' })
    expect(day('2026-12-26').items).toEqual([expect.objectContaining({ title: 'Murph', benchmark: 'murph', detail: 'Timed, unweighted',
      note: expect.stringMatching(/^1-mile run, 100 pull-ups, 200 push-ups, 300 squats, 1-mile run\./) })])
    expect(day('2026-12-27')).toMatchObject({ label: 'Rest', items: [] })
    expect(plan.days.some((d) => d.items.some((i) => i.optional))).toBe(false)
  })

  it('has the lifts as written: a 5 × 5 main lift with 2 warm-up sets and a 3-drop drop set, then accessories', () => {
    const main = (name: string, key: string) => [name, '2 warm-up + 5 × 5', 5, key]
    expect(ex('MON')).toEqual([main('Deadlift (trap bar)', 'trap_bar_deadlift'), ['Glute bridge machine', '4 × 8', 4, 'glute_bridge_machine'],
      ['Single-leg RDL (dumbbell)', '3 × 10', 3, 'single_leg_db_rdl'], ['Assisted Nordic', '3 × 8', 3, 'assisted_nordic'],
      ['Standing calf raise', '3 × 10', 3, 'standing_calf_raise'], ['Single-leg side step-down', '3 × max', 3, 'single_leg_side_step_down']])
    expect(ex('TUE')).toEqual([main('Bench press', 'bench_press'), ['Incline DB fly', '4 × 8', 4, 'incline_db_fly'],
      ['Overhead triceps extension', '4 × 10', 4, 'overhead_triceps_extension'], ['Dips', '3 × max', 3, 'dip'], ['Push-up', '3 × max', 3, 'push_up']])
    expect(ex('WED')).toEqual([main('Lat pulldown', 'lat_pulldown'), ['Cable row', '4 × 8', 4, 'cable_row'],
      ['Incline DB curl', '4 × 10', 4, 'incline_db_curl'], ['TRX or barbell bodyweight row', '3 × max', 3, 'bodyweight_row'], ['Pull-up', '3 × max', 3, 'pull_up']])
    expect(ex('THU')).toEqual([main('Leg press', 'leg_press'), ['ATG split squat', '4 × 8', 4, 'atg_split_squat'],
      ['Quad extension machine', '3 × 10', 3, 'leg_extension'], ['Seated calf raise', '3 × 10', 3, 'seated_calf_raise'],
      ['Bodyweight side lunge', '3 × max', 3, 'bodyweight_side_lunge'], ['Box jump', '3 × max', 3, 'box_jump']])
    expect(ex('FRI')).toEqual([main('Military press', 'military_press'), ['Cable behind-the-back lateral raise', '4 × 8', 4, 'cable_behind_back_lateral_raise'],
      ['Upright row (dumbbells)', '3 × 10', 3, 'db_upright_row'], ['Rear delt fly', '3 × 10', 3, 'rear_delt_fly'], ['Dive bombers', '3 × max', 3, 'dive_bomber_push_up']])
    for (const k of ['MON', 'TUE', 'WED', 'THU', 'FRI']) expect(workoutOn(plan, k, '2027-01-04')!.version.exercises[0].note).toBe('Heavy. Last set is a drop set: 3 drops.')
    for (const d of plan.days) for (const it of d.items) if (it.workout) expect(workoutOn(plan, it.workout, d.date), `${d.date} ${it.title}`).toBeTruthy()
  })

  it('has the one-off full-body session on Sat, Dec 19, then Sunday rest, before week 1', () => {
    expect(day('2026-12-19')).toMatchObject({ label: 'One-off', items: [{ type: 'strength', title: 'Full-body strength & mobility', workout: 'ONE_OFF', minutes: 90 }] })
    expect(day('2026-12-20')).toMatchObject({ label: 'Rest', items: [] })
    const exs = workoutOn(plan, 'ONE_OFF', '2026-12-19')!.version.exercises
    expect(exs.map((e) => [e.name, e.prescription, e.sets])).toEqual([
      ['Jefferson curl', '3 × 8', 3],
      ['SS-1 · Front-foot-raised split squat', '4 × 8 / side', 4], ['SS-1 · Pull-up or neutral-grip pulldown', '4 × 6–8', 4],
      ['SS-2 · DB bench or deficit push-up', '4 × 10', 4], ['SS-2 · Cossack squat', '4 × 6 / side', 4],
      ['SS-3 · Half-kneeling single-arm landmine press', '3 × 8 / side', 3], ['SS-3 · Single-arm cable row', '3 × 10 / side', 3],
      ['SS-4 · Incline DB curl', '3 × 12', 3], ['SS-4 · Overhead cable triceps extension', '3 × 12', 3],
      ['SS-5 · Suitcase carry', '3 × 40 m / side', 3], ['SS-5 · Copenhagen side plank', '3 × 20 s / side', 3], ['SS-5 · Tibialis raise', '3 × 20', 3]])
    expect(plan.days.filter((d) => d.items.some((i) => i.workout === 'ONE_OFF')).map((d) => d.date)).toEqual(['2026-12-19'])
    expect(routinesOn(plan, day('2026-12-19')).map((r) => r.routine.name)).toEqual(['Warm-up', 'Cool-down'])
    expect(routinesOn(plan, day('2026-12-21')).map((r) => r.routine.name)).toEqual(['Core & spine warm-up'])
  })

  it('starts Mon–Sat with the core & spine warm-up, not Sunday', () => {
    expect(plan.routines![0].name).toBe('Core & spine warm-up')
    expect(plan.routines![0].steps).toEqual(['Cat/cow × 10', 'World’s greatest stretch × 5 / side', 'Quadruped reach-through × 5 / side',
      'Shoulder stretch on bench', '300 Swiss ball crunches', 'Hanging leg raise 3 × max', 'Side plank 2 × 30 s left, 3 × 30 s right',
      'Glute med raise 2 × max / side'])
    expect(routinesOn(plan, day('2026-12-26')).map((r) => r.routine.name)).toEqual(['Core & spine warm-up'])
    expect(routinesOn(plan, day('2026-12-27'))).toEqual([])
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
