"""
Writes src/plans/weekly.json from the owner's own weekly plan (a table sent in chat, Dec 18, 2026).
Every week is the same. It starts Mon, Dec 21, 2026 and has no set end ("until I change it"), so the file lists
52 weeks; extend WEEKS when it runs low. No food, no rest times and no scoliosis drills (the owner does those).
Before week 1: a one-off full-body strength & mobility session on Sat, Dec 19, 2026 (asked for in chat that day),
then Sunday rest.
Run: python3 -I scripts/make-weekly-plan.py src/plans/weekly.json
"""
import json, datetime as dt, sys

D = dt.date.fromisoformat
iso = lambda d: d.isoformat()
START = D('2026-12-21')
WEEKS = 52
END = START + dt.timedelta(weeks=WEEKS, days=-1)

# ---- lifts ----
MAIN = '2 warm-up + 5 × 5'
MAIN_NOTE = 'Heavy. Last set is a drop set: 3 drops.'
def ex(key, name, rx, note=None):
    first = rx.split(' + ')[-1]
    e = dict(name=name, prescription=rx, sets=int(first.split(' ')[0]), exercise_key=key)
    if note: e['note'] = note
    return e
def main(key, name): return ex(key, name, MAIN, MAIN_NOTE)
def workout(name, short, exercises):
    return dict(name=name, short=short, versions=[dict(label='Every week', start=iso(START), end=iso(END), exercises=exercises)])

workouts = {
 'MON': workout('Deadlift day', 'Dead', [
   main('trap_bar_deadlift', 'Deadlift (trap bar)'),
   ex('glute_bridge_machine', 'Glute bridge machine', '4 × 8'),
   ex('single_leg_db_rdl', 'Single-leg RDL (dumbbell)', '3 × 10'),
   ex('assisted_nordic', 'Assisted Nordic', '3 × 8'),
   ex('standing_calf_raise', 'Standing calf raise', '3 × 10'),
   ex('single_leg_side_step_down', 'Single-leg side step-down', '3 × max'),
 ]),
 'TUE': workout('Bench day', 'Bench', [
   main('bench_press', 'Bench press'),
   ex('incline_db_fly', 'Incline DB fly', '4 × 8'),
   ex('overhead_triceps_extension', 'Overhead triceps extension', '4 × 10'),
   ex('dip', 'Dips', '3 × max'),
   ex('push_up', 'Push-up', '3 × max'),
 ]),
 'WED': workout('Lat pulldown day', 'Lats', [
   main('lat_pulldown', 'Lat pulldown'),
   ex('cable_row', 'Cable row', '4 × 8'),
   ex('incline_db_curl', 'Incline DB curl', '4 × 10'),
   ex('bodyweight_row', 'TRX or barbell bodyweight row', '3 × max'),
   ex('pull_up', 'Pull-up', '3 × max'),
 ]),
 'THU': workout('Leg press day', 'LegPr', [
   main('leg_press', 'Leg press'),
   ex('atg_split_squat', 'ATG split squat', '4 × 8'),
   ex('leg_extension', 'Quad extension machine', '3 × 10'),
   ex('seated_calf_raise', 'Seated calf raise', '3 × 10'),
   ex('bodyweight_side_lunge', 'Bodyweight side lunge', '3 × max'),
   ex('box_jump', 'Box jump', '3 × max'),
 ]),
 'FRI': workout('Military press day', 'Press', [
   main('military_press', 'Military press'),
   ex('cable_behind_back_lateral_raise', 'Cable behind-the-back lateral raise', '4 × 8'),
   ex('db_upright_row', 'Upright row (dumbbells)', '3 × 10'),
   ex('rear_delt_fly', 'Rear delt fly', '3 × 10'),
   ex('dive_bomber_push_up', 'Dive bombers', '3 × max'),
 ]),
}

# ---- one-off: Sat, Dec 19, 2026, before week 1 ----
ONE_OFF = D('2026-12-19')
def ss(group, key, name, rx, note=None):
    e = ex(key, f'{group} · {name}', rx, note); e['superset_group'] = group; return e
workouts['ONE_OFF'] = dict(name='Full-body strength & mobility', short='FullB', notes=[
  'Effort 7–8 out of 10: hard, with a little left for Monday’s deadlifts. Rest 60–90 s between superset rounds.'],
  versions=[dict(label='One-off', start=iso(ONE_OFF), end=iso(ONE_OFF), exercises=[
   ex('jefferson_curl', 'Jefferson curl', '3 × 8', 'Stand on a box. 4–5 s down, 4–5 s up. Bodyweight first, then 25 lb at most.'),
   ss('SS-1', 'ffe_split_squat', 'Front-foot-raised split squat', '4 × 8 / side', '3 s down; back knee all the way forward.'),
   ss('SS-1', 'pull_up_or_neutral_pulldown', 'Pull-up or neutral-grip pulldown', '4 × 6–8', 'Full dead-hang stretch at the bottom.'),
   ss('SS-2', 'db_bench_or_deficit_push_up', 'DB bench or deficit push-up', '4 × 10', '2 s pause in the deep stretch.'),
   ss('SS-2', 'cossack_squat', 'Cossack squat', '4 × 6 / side', 'Light plate as a counterbalance.'),
   ss('SS-3', 'half_kneeling_landmine_press', 'Half-kneeling single-arm landmine press', '3 × 8 / side'),
   ss('SS-3', 'single_arm_cable_row', 'Single-arm cable row', '3 × 10 / side', 'Let the shoulder blade reach forward, then pull. Match the weight to your weaker side.'),
   ss('SS-4', 'incline_db_curl', 'Incline DB curl', '3 × 12'),
   ss('SS-4', 'overhead_cable_triceps_ext', 'Overhead cable triceps extension', '3 × 12'),
   ss('SS-5', 'suitcase_carry', 'Suitcase carry', '3 × 40 m / side', 'Heavy. Walk tall; don’t lean.'),
   ss('SS-5', 'copenhagen_side_plank', 'Copenhagen side plank', '3 × 20 s / side'),
   ss('SS-5', 'tibialis_raise', 'Tibialis raise', '3 × 20'),
  ])])

# ---- cardio ----
def cardio(title, minutes, detail=None):
    it = dict(type='other', title=title, minutes=minutes)
    if detail: it['detail'] = detail
    return it
TABATA = '20 s hard / 10 s easy'
def lift(key): return dict(type='strength', title=workouts[key]['name'], workout=key)
WEEK = [
 [lift('MON'), cardio('Z2 shake out', 20)],
 [lift('TUE'), cardio('Assault bike Tabata', 8, TABATA), cardio('SkiErg Tabata', 8, TABATA)],
 [lift('WED'), cardio('Sled push/pull', 10), cardio('Rower', 10)],
 [lift('THU'), cardio('Z2 shake out', 20)],
 [lift('FRI'), cardio('12-3-30', 30, '12% incline, 3 mph')],
 [dict(type='other', title='Murph', benchmark='murph', detail='Timed, unweighted',
       note='1-mile run, 100 pull-ups, 200 push-ups, 300 squats, 1-mile run. Split the middle part however you like.')],
 [],
]

days = [
 dict(date=iso(ONE_OFF), label='One-off', routines=[1, 2],
      items=[dict(type='strength', title='Full-body strength & mobility', workout='ONE_OFF', minutes=90)]),
 dict(date=iso(ONE_OFF + dt.timedelta(days=1)), label='Rest', items=[], routines=[]),
]
for n in range(WEEKS):
    mon = START + dt.timedelta(weeks=n)
    for i, items in enumerate(WEEK):
        d = dict(date=iso(mon + dt.timedelta(days=i)), items=items, routines=[0] if i < 6 else [])
        if i == 6: d['label'] = 'Rest'
        days.append(d)

routines = [dict(name='Core & spine warm-up', when='Before every session, Mon–Sat', start=iso(START), end=iso(END), steps=[
  'Cat/cow × 10',
  'World’s greatest stretch × 5 / side',
  'Quadruped reach-through × 5 / side',
  'Shoulder stretch on bench',
  '300 Swiss ball crunches',
  'Hanging leg raise 3 × max',
  'Side plank 2 × 30 s left, 3 × 30 s right',
  'Glute med raise 2 × max / side',
]), dict(name='Warm-up', minutes=12, when='Before the one-off session', start=iso(ONE_OFF), end=iso(ONE_OFF), steps=[
  'Cat/cow × 10', 'World’s greatest stretch × 5 / side', '90/90 hip switches × 8 / side', 'Scap push-ups × 10',
  'Band pull-aparts × 15', 'Dead hang 2 × 30 s',
]), dict(name='Cool-down', minutes=8, when='After the one-off session', start=iso(ONE_OFF), end=iso(ONE_OFF), steps=[
  'Deep squat hold, 2 min', 'Couch stretch, 60 s / side', 'Child’s pose side reach, 30 s / side',
  '90/90 breathing (on your back, feet on a bench), 1 min',
])]

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'weekly-strength-conditioning-2027', 'name': 'Weekly Strength & Conditioning',
 'description': 'A one-off full-body session Sat, Dec 19, 2026, then the same week every week from Mon, Dec 21: a 5 × 5 main lift and accessories Mon–Fri, '
                'cardio after, a timed Murph on Saturday, Sunday off.',
 'start': iso(ONE_OFF), 'end': iso(END),
 'phases': [], 'weeks': [dict(number=n + 1, start=iso(START + dt.timedelta(weeks=n))) for n in range(WEEKS)],
 'targets': {}, 'workouts': workouts, 'routines': routines, 'days': days,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
