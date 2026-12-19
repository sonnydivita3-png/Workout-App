"""
Writes src/plans/weekly.json from the owner's own weekly plan (a table sent in chat, Dec 18, 2026).
Every week is the same. It starts Mon, Dec 21, 2026 and has no set end ("until I change it"), so the file lists
52 weeks; extend WEEKS when it runs low. No food, no rest times and no scoliosis drills (the owner does those).
Before week 1: a one-off heavy compound session on Sat, Dec 19, 2026 (asked for in chat that day) with the usual
warm-up and no cardio, then Sunday rest.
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

# ---- one-off: Sat, Dec 19, 2026, before week 1 (changed that morning: the gym was crowded; pendulum squat
# replaced the leg press, which was taken) ----
ONE_OFF = D('2026-12-19')
workouts['ONE_OFF'] = dict(name='Heavy compounds', short='Heavy',
  versions=[dict(label='One-off', start=iso(ONE_OFF), end=iso(ONE_OFF), exercises=[
   ex('bench_press', 'Bench press', '5 × 5'),
   ex('military_press', 'Military press', '5 × 5'),
   ex('bent_over_barbell_row', 'Bent-over barbell row', '5 × 5'),
   ex('trap_bar_deadlift', 'Deadlift (trap bar)', '5 × 5'),
   ex('pendulum_squat', 'Pendulum squat', '4 × 10'),
   ex('incline_db_curl', 'Incline DB curl', '3 × 10'),
   ex('triceps_pushdown', 'Triceps pushdown', '3 × 10'),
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
 dict(date=iso(ONE_OFF), label='One-off', routines=[0],
      items=[dict(type='strength', title='Heavy compounds', workout='ONE_OFF')]),
 dict(date=iso(ONE_OFF + dt.timedelta(days=1)), label='Rest', items=[], routines=[]),
]
for n in range(WEEKS):
    mon = START + dt.timedelta(weeks=n)
    for i, items in enumerate(WEEK):
        d = dict(date=iso(mon + dt.timedelta(days=i)), items=items, routines=[0] if i < 6 else [])
        if i == 6: d['label'] = 'Rest'
        days.append(d)

routines = [dict(name='Core & spine warm-up', when='Before every session, Mon–Sat', start=iso(ONE_OFF), end=iso(END), steps=[
  'Cat/cow × 10',
  'World’s greatest stretch × 5 / side',
  'Quadruped reach-through × 5 / side',
  'Shoulder stretch on bench',
  '300 Swiss ball crunches',
  'Hanging leg raise 3 × max',
  'Side plank 2 × 30 s left, 3 × 30 s right',
  'Glute med raise 2 × max / side',
])]

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'weekly-strength-conditioning-2027', 'name': 'Weekly Strength & Conditioning',
 'description': 'A one-off heavy compound session Sat, Dec 19, 2026, then the same week every week from Mon, Dec 21: a 5 × 5 main lift and accessories Mon–Fri, '
                'cardio after, a timed Murph on Saturday, Sunday off.',
 'start': iso(ONE_OFF), 'end': iso(END),
 'phases': [], 'weeks': [dict(number=n + 1, start=iso(START + dt.timedelta(weeks=n))) for n in range(WEEKS)],
 'targets': {}, 'workouts': workouts, 'routines': routines, 'days': days,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
