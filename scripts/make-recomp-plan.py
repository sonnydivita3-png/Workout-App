"""
Writes src/plans/recomp-vo2max.json from the printed Recomp + VO2max calendar (50 weeks, Mon, Dec 14, 2026 to Sun,
Nov 28, 2027) and its meal plan, transcribed below week by week.
Run: python3 -I scripts/make-recomp-plan.py src/plans/recomp-vo2max.json
"""
import json, datetime as dt, sys

D = dt.date.fromisoformat
iso = lambda d: d.isoformat()
START = D('2026-12-14')
RECOMP_FROM = D('2027-05-17')

# ---- weeks: (number, kind, Mon Z2 run, Tue, Wed PM easy run, Thu bike, Fri Z2 run, goal lb) ----
# kind: '' normal, 'D' deload, 'T' test, 'TD' test + deload. Tue: run intervals ('Hills ...' for hills), or 'test'.
# Thu: bike 30/15 sets, or 'test'. Deload weeks have no PM sessions.
W = [
 (1, 'T', 30, 'test', 30, '2 × 10', 45, 219),
 (2, '', 30, '4 × 3 min', 30, '2 × 10', 45, 218),
 (3, '', 30, '4 × 3 min', 30, '2 × 10', 45, 216.5),
 (4, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 215.5),
 (5, '', 30, '4 × 4 min', 30, '3 × 10', 50, 214.5),
 (6, '', 30, '4 × 4 min', 30, '3 × 10', 50, 213.5),
 (7, '', 30, '4 × 4 min', 30, '3 × 10', 50, 212.5),
 (8, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 211.5),
 (9, '', 30, '5 × 4 min', 30, '3 × 13', 55, 210),
 (10, '', 30, '5 × 4 min', 30, '3 × 13', 55, 209),
 (11, '', 30, '5 × 4 min', 30, '3 × 13', 55, 208),
 (12, 'TD', 25, 'test', None, 'test', 40, 207),
 (13, '', 35, '5 × 4 min', 35, '3 × 13', 60, 206),
 (14, '', 35, '5 × 4 min', 35, '3 × 13', 60, 204.5),
 (15, '', 35, '5 × 4 min', 35, '3 × 13', 60, 203.5),
 (16, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 202.5),
 (17, '', 35, '6 × 4 min', 35, '3 × 13', 60, 201.5),
 (18, '', 35, '6 × 4 min', 35, '3 × 13', 60, 200.5),
 (19, '', 35, '6 × 4 min', 35, '3 × 13', 60, 199.5),
 (20, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 198),
 (21, '', 35, '5 × 5 min', 35, '3 × 13', 65, 197),
 (22, '', 35, '5 × 5 min', 35, '3 × 13', 65, 196),
 (23, '', 35, '5 × 5 min', 35, '3 × 13', 65, 196),
 (24, 'TD', 25, 'test', None, 'test', 40, 196),
 (25, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (26, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (27, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (28, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 196),
 (29, '', 40, 'Hills 6 × 4 min', 40, '4 × 11', 70, 196),
 (30, '', 40, 'Hills 6 × 4 min', 40, '4 × 11', 70, 196),
 (31, '', 40, 'Hills 6 × 4 min', 40, '4 × 11', 70, 196),
 (32, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 196),
 (33, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (34, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (35, '', 40, '5 × 5 min', 40, '3 × 13', 70, 196),
 (36, 'TD', 25, 'test', None, 'test', 40, 196),
 (37, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (38, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (39, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (40, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 196),
 (41, '', 35, '4 × 5 min', 35, '3 × 13', 60, 196),
 (42, '', 35, '4 × 5 min', 35, '3 × 13', 60, 196),
 (43, '', 35, '4 × 5 min', 35, '3 × 13', 60, 196),
 (44, 'D', 25, '3 × 3 min', None, '2 × 8', 40, 196),
 (45, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (46, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (47, '', 35, '5 × 4 min', 35, '3 × 13', 60, 196),
 (48, 'TD', 25, 'test', None, 'test', 40, 196),
 (49, '', 35, '4 × 4 min', 35, '3 × 13', 60, 196),
 (50, '', 35, '4 × 4 min', 35, '3 × 13', 60, 196),
]
def wk_start(n): return START + dt.timedelta(weeks=n - 1)

# ---- items ----
DELOAD = '2 work sets per lift, same weight'
def lift(key, title, minutes=None, detail=None):
    it = dict(type='strength', title=title, workout=key)
    if minutes: it['minutes'] = minutes
    if detail: it['detail'] = detail
    return it
def z2run(m): return dict(type='run', title='Z2 run', minutes=m)
def z2bike(m): return dict(type='bike', title='Z2 bike or row', minutes=m)
def run_iv(spec):
    if spec.startswith('Hills'): return dict(type='run', title='Hill intervals', detail=spec[len('Hills '):])
    return dict(type='run', title='Run intervals', detail=spec)
def cooper(): return dict(type='run', title='Cooper 12-min test', minutes=12, detail='log the miles')
def bike_iv(sets): return dict(type='bike', title='Bike 30/15', detail=f'{sets} × 30/15')
def biketest(): return dict(type='bike', title='Bike 20-min test', minutes=20, detail='log average watts')
def walk(): return dict(type='hike', title='Walk', detail='30–60 min, outside after the gym')
MOBILITY = '90/90 hip switches, couch stretch, hamstring stretch, lat stretch on a bench, doorway pec stretch, side-lying thoracic rotation, child’s pose side reach'
def mobility(): return dict(type='mobility', title='Mobility', detail='45–60 s each: ' + MOBILITY)
def pm(type_, title, minutes, detail=None):
    it = dict(type=type_, title=title, minutes=minutes, optional=True)
    if detail: it['detail'] = detail
    return it

# ---- daily food targets (protein 200 g every day) ----
T = {}
for key, label, kcal in [
 ('cut-wk', 'Weekday', 3100), ('cut-dl', 'Weekday, deload week', 2900), ('cut-we', 'Weekend', 2700),
 ('rc-wk', 'Weekday, recomp', 3600), ('rc-dl', 'Weekday, recomp deload week', 3400), ('rc-we', 'Weekend, recomp', 3100)]:
    T[key] = dict(label=label, kcal=kcal, protein=200)
T['cut-wk']['notes'] = ['Doing the PM session? Add 1 cup of rice at dinner, or oats and honey in the bowl: +200 kcal.']
T['rc-wk']['notes'] = ['Doing the PM session? Add 2 cups of rice at dinner: +400 kcal.']
for k in ('cut-we', 'rc-we'): T[k]['notes'] = ['Weekends: eat the recovery bowl after the gym and the walk.']

days = []
def add(date, items, target):
    days.append(dict(date=iso(date), items=items, target=target))

for n, kind, mon_run, tue, pm_run, thu, fri_run, goal in W:
    mon = wk_start(n)
    pm_run = 40 if mon < D('2027-03-08') else 45  # Wed PM: easy run + mobility, 60 min
    test, down = 'T' in kind, 'D' in kind
    base = 'rc' if mon >= RECOMP_FROM else 'cut'
    wk_t, we_t = f'{base}-{"dl" if down else "wk"}', f'{base}-we'
    dl = DELOAD if down else None
    both = lambda t: (f'{t} · deload: 2 work sets per lift' if t and down else t or dl)
    week = [
        [lift('LA', 'Lower A · heavy', detail=both('Test: trap-bar 5RM' if test else None)), z2run(mon_run)]
        + ([] if down else [pm('bike', 'PM: Z2 bike 45 + stretch 15', 60)]),
        [cooper() if tue == 'test' else run_iv(tue), lift('UA', 'Upper A · push', detail=dl)]
        + ([] if down else [pm('hike', 'PM: walk', 60)]),
        [lift('LB', 'Lower B · volume', detail=dl), z2bike(20 if down else 30)]
        + ([] if down else [pm('run', f'PM: easy run {pm_run} + mobility {60 - pm_run}', 60)]),
        [biketest() if thu == 'test' else bike_iv(thu), lift('UB', 'Upper B · pull', detail=both('Test: pull-ups, incl. 8RM' if test else None))]
        + ([] if down or n == 1 else [pm('bike', 'PM: Z2 bike 45 + arms or abs 15', 60)]),
        [z2run(fri_run), lift('Ath', 'Athletic + core', 25, dl)]
        + ([] if down else [pm('mobility', 'PM: stretch 30 + walk 30', 60, 'stretch 2 rounds of 90 s each: ' + MOBILITY)]),
        [lift('Sat', 'Gym · upper + arms', 60, dl), walk(), mobility()],
        [lift('Sun', 'Gym · legs + core', 60, dl), walk(), mobility()],
    ]
    for i, items in enumerate(week):
        add(mon + dt.timedelta(days=i), items, wk_t if i < 5 else we_t)

# ---- workouts (from the backs), one version per phase ----
WU = '2 WU + '
def ex(name, rx):
    first = rx.removeprefix(WU).split(' ')[0]
    return dict(name=name, prescription=rx, sets=int(first) if first.isdigit() else 1)

PH = [('Phase 1', '2026-12-14', '2027-03-07'), ('Phase 2', '2027-03-08', '2027-05-30'),
      ('Phase 3', '2027-05-31', '2027-08-22'), ('Phase 4', '2027-08-23', '2027-11-28')]
def table(names, cols):
    """One version per phase; the first lift of the day is the heaviest, with 2 warm-up sets."""
    return [dict(label=label, start=s, end=e, exercises=[ex(nm, (WU if i == 0 else '') + d) for i, (nm, d) in enumerate(zip(names, doses))])
            for (label, s, e), doses in zip(PH, cols)]

LA = (['Trap-bar deadlift', 'Rear-foot split squat', 'Hip thrust', 'Hamstring curl, slider / Nordic', 'Standing calf raise', 'Pallof press'], [
 ['4 × 6', '3 × 8 ea', '3 × 8', '3 × 6 slider', '4 × 8', '3 × 10 ea'],
 ['5 × 5', '3 × 8 ea', '4 × 8', '3 × 5 Nordic', '4 × 8', '3 × 10 ea'],
 ['5 × 4', '4 × 6 ea', '4 × 6', '4 × 5 Nordic', '4 × 6', '3 × 12 ea'],
 ['5 × 3', '3 × 6 ea', '4 × 5', '3 × 5 Nordic', '4 × 6', '3 × 10 ea']])
UA = (['Incline dumbbell press', 'Chest-supported row', 'Half-kneeling landmine press', 'Lat pulldown', 'Cable lateral raise', 'Rope pushdown', 'Face pull'], [
 ['4 × 8', '4 × 10', '3 × 10 ea', '3 × 10', '3 × 12 ea', '3 × 12', '3 × 15'],
 ['4 × 6', '4 × 8', '3 × 8 ea', '3 × 10', '3 × 15 ea', '3 × 12', '3 × 15'],
 ['4 × 6', '4 × 8', '3 × 8 ea', '3 × 12', '4 × 15 ea', '3 × 15', '3 × 15'],
 ['5 × 5', '4 × 6', '3 × 6 ea', '3 × 8', '3 × 12 ea', '3 × 10', '3 × 15']])
LB = (['Hack squat or belt squat', 'Romanian deadlift', 'Walking lunge', 'Lying leg curl', 'Leg extension', 'Seated calf raise', 'Copenhagen plank'], [
 ['4 × 10', '3 × 10', '3 × 10 ea', '3 × 12', '3 × 15', '3 × 15', '3 × 20 s ea'],
 ['4 × 8', '3 × 8', '3 × 12 ea', '3 × 12', '3 × 12', '3 × 12', '3 × 25 s ea'],
 ['4 × 10', '4 × 8', '3 × 12 ea', '4 × 12', '4 × 15', '4 × 15', '3 × 30 s ea'],
 ['4 × 6', '3 × 6', '3 × 8 ea', '3 × 10', '3 × 12', '3 × 12', '3 × 30 s ea']])
UB = (['Pull-up (assist if needed)', '1-arm cable row', 'Flat dumbbell bench', 'Cable fly', 'Rear-delt fly', 'Dumbbell curl (superset)', 'Overhead triceps ext. (superset)'], [
 ['4 × 6–8', '3 × 10 ea', '3 × 10', '3 × 12', '3 × 15', '3 × 12', '3 × 12'],
 ['4 × 6', '3 × 10 ea', '3 × 8', '3 × 15', '3 × 15', '3 × 10', '3 × 10'],
 ['5 × 5, +load', '4 × 10 ea', '4 × 8', '3 × 15', '4 × 15', '4 × 10', '4 × 10'],
 ['5 × 4, +load', '3 × 8 ea', '3 × 6', '3 × 12', '3 × 15', '3 × 10', '3 × 10']])
ATH = (['Kettlebell swing, heavy', 'Med-ball scoop toss', 'Box jump, step down', 'Suitcase carry, 40 yd', 'Dead bug / ab wheel', 'Side plank'], [
 ['4 × 10', '3 × 5 ea', '3 × 5', '3 ea', '3 × 10 dead bug', '3 × 30 s ea'],
 ['5 × 10', '4 × 5 ea', '4 × 5', '4 ea', '3 × 8 wheel', '3 × 40 s ea'],
 ['5 × 10', '4 × 5 ea', '4 × 5', '4 ea', '3 × 10 wheel', '3 × 45 s ea'],
 ['5 × 8', '4 × 4 ea', '4 × 4', '4 ea', '3 × 10 wheel', '3 × 45 s ea']])
SAT = (['Machine chest press', 'Seated cable row', 'Dumbbell lateral raise', 'EZ-bar curl', 'Dip or close-grip push-up', 'Hammer curl', 'Hanging knee raise'], [
 ['3 × 12', '3 × 12', '3 × 15', '3 × 12', '3 × 10', '2 × 12', '3 × 10'],
 ['3 × 10', '3 × 10', '4 × 15', '3 × 10', '3 × 12', '3 × 12', '3 × 12'],
 ['4 × 12', '4 × 12', '4 × 15', '4 × 12', '4 × 12', '3 × 12', '3 × 15'],
 ['3 × 10', '3 × 10', '3 × 15', '3 × 10', '3 × 10', '2 × 12', '3 × 12']])
SUN = (['Leg press', '45° back extension', 'Seated leg curl', 'Single-leg dumbbell RDL', 'Hip abduction machine', 'Cable crunch', 'Farmer carry, 40 yd'], [
 ['4 × 12', '3 × 12', '3 × 12', '3 × 10 ea', '3 × 15', '3 × 12', '3'],
 ['4 × 10', '3 × 10, +load', '3 × 12', '3 × 8 ea', '3 × 15', '3 × 15', '4'],
 ['4 × 12', '3 × 10, +load', '3 × 15', '3 × 10 ea', '3 × 20', '3 × 15', '4'],
 ['3 × 10', '3 × 10, +load', '3 × 10', '3 × 8 ea', '3 × 15', '3 × 12', '4']])
LIFT = ('2 WU = two warm-up sets before the work sets: about 50% × 5, then 75% × 3. The first lift each day is the heaviest. '
        'ea = each side. Stop 1–3 reps short of failure. Add weight when every set hits the target. Deload weeks: 2 work sets per lift, same weight.')
SUPERSET = 'Superset = one set of each, back to back, then rest.'
workouts = {
 'LA': dict(name='Lower A · heavy', short='Low A', focus='Monday', notes=[LIFT], versions=table(*LA)),
 'UA': dict(name='Upper A · push', short='Up A', focus='Tuesday', notes=[LIFT], versions=table(*UA)),
 'LB': dict(name='Lower B · volume', short='Low B', focus='Wednesday', notes=[LIFT], versions=table(*LB)),
 'UB': dict(name='Upper B · pull', short='Up B', focus='Thursday', notes=[LIFT, SUPERSET], versions=table(*UB)),
 'Ath': dict(name='Athletic + core', short='Athl', focus='Friday · 25 min', notes=[LIFT], versions=table(*ATH)),
 'Sat': dict(name='Gym · upper + arms', short='Gym U', focus='Saturday · then walk outside', notes=[LIFT], versions=table(*SAT)),
 'Sun': dict(name='Gym · legs + core', short='Gym L', focus='Sunday · then walk outside', notes=[LIFT], versions=table(*SUN)),
}

# ---- weeks, phases, routines, notes ----
weeks = []
for n, kind, *_, goal in W:
    w = dict(number=n, start=iso(wk_start(n)), goalLb=goal)
    if 'D' in kind: w['down'] = True
    if 'T' in kind: w['test'] = True
    weeks.append(w)

phases = [
 dict(name='Phase 1 · Base', start='2026-12-14', end='2027-03-07', summary='Baseline tests, learn the loads, start the cut. Run intervals build to 5 × 4 min, bike to 3 × 13 × 30/15.'),
 dict(name='Phase 2 · Build', start='2027-03-08', end='2027-05-30', summary='Heavier lifting, 6 × 4 and 5 × 5 min run intervals. The cut ends May 16; recomp calories from May 17.'),
 dict(name='Phase 3 · Peak', start='2027-05-31', end='2027-08-22', summary='Recomp calories and the most lifting volume of the year. Hill intervals and 70-minute Friday runs.'),
 dict(name='Phase 4 · Strength', start='2027-08-23', end='2027-11-28', summary='Heaviest lifting; VO2 work held at two sessions a week. Final tests the week of Nov 8.'),
]

routines = [
 dict(name='Warm-up + scoliosis', minutes=25, when='Every AM, 30 min on Wednesdays. Then go straight into the day’s first lift.', start='2026-12-14', end='2027-11-28', steps=[
   'Bike or row, easy, 5 min', 'Self-correction holds (PT’s) 4 × 30 s', 'Rotational breathing, left ribs, 2 min', 'Foam-roller thoracic extension 1 × 10',
   'Open book, full arc 1 × 8 ea', 'Dead hang, self-corrected 2 × 30 s',
   'One round: cat-camel 10 · world’s greatest stretch 3 ea · band pull-apart 15 · glute bridge 10 · leg swings 10 ea',
   'Wednesdays add (5 min): prone Y, T, W 2 × 8 each · cable ER at 90° 2 × 12 ea · serratus wall slide 2 × 10']),
]

effort = [
 dict(term='Zone 2', meaning='3–4 out of 10, full conversation.'),
 dict(term='Long reps', meaning='Run intervals and hills: 90–95% of max heart rate, 8–9 out of 10; jog 3 min between.'),
 dict(term='30/15', meaning='30 s hard, 15 s easy; 3 min easy between sets.'),
 dict(term='PM', meaning='Optional second session, 60 min. The day counts as done without it.'),
]

CHANGE_CUT = ['Losing under 0.5 lb a week for two weeks: cut 150 kcal on weekdays. Over 1.5 lb a week: add 200.',
 'Lifts down 10% for two weeks, or resting heart rate up 7 beats: drop the PM sessions for a week.',
 'Back pain 2 points above your usual for 48 hours: cut that week’s lifting sets by a third.',
 'Numbness or weakness in a leg or arm, chest pain or fainting: stop and get seen.']
CHANGE_RECOMP = ['Weight more than 2 lb off 196 for two weeks: adjust weekdays by 150–200 kcal.',
 'A lift stalls for 3 weeks: add a set or switch to a close variation.',
 'Back pain 2 points above your usual for 48 hours: cut that week’s lifting sets by a third.',
 'Numbness or weakness in a leg or arm, chest pain or fainting: stop and get seen.']
TESTS = ['Weight average', 'Waist: in', 'Resting heart rate', 'Cooper 12 min: mi', 'VO2 estimate', 'Bike 20 min: W',
         'Trap bar 5RM: lb', 'Pull-ups', 'Incline DB 8RM: lb']

def month(start, end, bullets): return dict(title='This month', start=start, end=end, bullets=bullets)
notes = [
 dict(title='When to change the plan', start='2026-12-14', end='2027-05-16', bullets=CHANGE_CUT),
 dict(title='When to change the plan', start='2027-05-17', end='2027-11-28', bullets=CHANGE_RECOMP),
 dict(title='Set up this week', start='2026-12-14', end='2026-12-20', bullets=[
   'Heart-rate strap or watch for intervals', 'A 400 m track or treadmill for the Cooper test',
   'Optional: lab VO2max test and DEXA scan as a baseline', 'Book a Schroth or SEAS PT; their program replaces the scoliosis placeholder',
   'Log every session and your daily weight in your app']),
 month('2026-12-14', '2026-12-31', ['Dec 14–20 is test week 1: trap-bar 5RM Mon, Cooper test Tue, pull-ups and incline 8RM Thu. Your Dec 9 bike test is the bike baseline.',
   'Lift with 2–3 reps in reserve while you find your loads.', 'The cut starts now, at about 1 lb a week.', 'Holiday weeks stay normal: move a session, don’t drop it.']),
 month('2027-01-01', '2027-01-31', ['Jan 4–10 is a deload: 2 work sets per lift, no PM sessions.', 'From Jan 11: run intervals 4 × 4 min, bike 3 × 10 × 30/15, Friday runs 50 min.', 'Deload week starts Feb 1.']),
 month('2027-02-01', '2027-02-28', ['Feb 1–7 is a deload.', 'From Feb 8: 5 × 4 min runs, full 3 × 13 bike sets, Friday runs 55 min.', 'Mar 1–7 is a deload and test week 12.']),
 month('2027-03-01', '2027-03-31', ['Mar 1–7: deload and tests. Goal for Mar 7: about 207 lb.', 'Phase 2 from Mar 8: trap bar 5 × 5, Nordic curls, Friday runs 60 min.', 'Deload week starts Mar 29.']),
 month('2027-04-01', '2027-04-30', ['From Apr 5: run intervals 6 × 4 min.', 'Add weight when every set hits the top of the range.', 'Deload week starts Apr 26.']),
 month('2027-05-01', '2027-05-31', ['From May 3: 5 × 5 min runs and 65-minute Friday runs.', 'The cut ends Sun, May 16, at about 196 lb. Recomp calories from May 17.', 'May 24–30: deload and test week 24. Phase 3 starts May 31.']),
 month('2027-06-01', '2027-06-30', ['Phase 3: four sets on most lifts, the most volume of the year.', 'Friday runs hold at 70 min.', 'Deload week starts Jun 21. From Jun 28: hills 6 × 4 min and 4 × 11 bike sets.']),
 month('2027-07-01', '2027-07-31', ['Hill intervals and 4 × 11 bike sets through Jul 18.', 'Deload week starts Jul 19.', 'From Jul 26: back to 5 × 5 min run intervals.']),
 month('2027-08-01', '2027-08-31', ['Aug 16–22: deload and test week 36.', 'Phase 4 from Aug 23: trap bar 5 × 3, pull-ups with load, Friday runs 60 min.', 'VO2 work stays at two sessions a week.']),
 month('2027-09-01', '2027-09-30', ['Deload week starts Sep 13.', 'From Sep 20: run intervals 4 × 5 min.', 'Weight should sit near 196 lb while the waist keeps shrinking.']),
 month('2027-10-01', '2027-10-31', ['Deload week starts Oct 11.', 'From Oct 18: back to 5 × 4 min runs.', 'Book any lab retests (VO2max, DEXA) for the week of Nov 8.']),
 month('2027-11-01', '2027-11-28', ['Nov 8–14: deload and final test week 48.', 'Weeks 49–50 (Nov 15–28) repeat Phase 4 doses.', 'Use the week 48 numbers to set next year’s targets.']),
 dict(title='Every session', bullets=['Every AM starts with the 25-minute warm-up + scoliosis block (30 on Wednesdays), then straight into the first lift.',
   'The first lift each day is the heaviest, with 2 warm-up sets (about 50% × 5, then 75% × 3).',
   'Weekends: walk outside after the gym, then mobility.']),
 dict(title='PM sessions · optional, 60 min', bullets=['Mon: Z2 bike 45 + stretch 15 · Tue: walk 60 · Wed: easy run 40–45 + mobility to 60 · Thu: Z2 bike 45 + arms or abs 15 · Fri: stretch 30 + walk 30.',
   'None in deload weeks.']),
 dict(title='Mobility and flexibility', bullets=['90/90 hip switches · couch stretch · hamstring stretch · lat stretch on a bench · doorway pec stretch · side-lying thoracic rotation · child’s pose side reach.',
   'Weekends after the gym: 45–60 s each. Friday PM: 2 rounds of 90 s each.']),
 dict(title='Food', bullets=['Two meals: recovery bowl after the AM session, big dinner. Protein 200 g every day.',
   'Cut: weekdays 3,100 · deload weekdays 2,900 · weekends 2,700 kcal.',
   'Recomp from May 17: weekdays 3,600 · deload weekdays 3,400 · weekends 3,100 kcal.',
   'PM session days: +200 kcal in the cut (1 cup of rice), +400 in the recomp (2 cups).']),
]
for n, kind, *_ in W:
    if 'T' in kind:
        s = wk_start(n)
        notes.append(dict(title=f'Test week numbers · week {n}', start=iso(s), end=iso(s + dt.timedelta(days=6)), bullets=TESTS))

# ---- food (from the meal plan) ----
BOWL = ('1 cup plain nonfat Greek yogurt, 2 scoops whey, 1 cup frozen wild blueberries, ½ cup dry oats, 1 tbsp ground '
        'flaxseed, 1 tbsp natural cocoa powder, 1 oz walnuts. Coffee or green tea. About 840 kcal, 84 g protein. The only yogurt of the day.')
GREENS = 'Plus the greens: 3 cups spinach or arugula, 1 cup cherry tomatoes, 1 oz pumpkin seeds, 1 tbsp extra-virgin olive oil and vinegar.'
PLATES = {
 'salmon': ('Dinner: salmon', '11 oz cooked salmon, 1 cup cooked lentils, 20 oz baked sweet potato, 2 cups broccoli, 1 tbsp olive oil. '
            + GREENS + ' 1,880 kcal, 117 g protein with the greens.'),
 'chicken': ('Dinner: chicken burrito bowl', '9 oz cooked chicken breast, 1 cup black beans, 2.5 cups cooked brown rice, 2 cups sautéed peppers '
             'and onions, ½ avocado, ½ cup salsa, 1 tbsp olive oil. ' + GREENS + ' 1,890 kcal, 124 g protein with the greens.'),
 'steak': ('Dinner: steak and potatoes', '10 oz cooked top sirloin, 20 oz baked potatoes, 1 cup cooked spinach with garlic, ½ avocado, 2 tbsp olive oil. '
           + GREENS + ' 1,830 kcal, 118 g protein with the greens.'),
}
PLATE_BY_WEEKDAY = ['salmon', 'chicken', 'salmon', 'chicken', 'steak', 'salmon', 'chicken']  # Mon..Sun
# What to add by day: (recovery bowl, during the AM session, dinner), by target.
ADDS = {
 'cut-wk': ('1 banana', None, '1.5 cups rice'), 'cut-dl': (None, None, '1 cup rice'), 'cut-we': (None, None, None),
 'rc-wk': ('2 bananas', '50 g carbs', '2.5 cups rice'), 'rc-dl': ('1 banana', None, '3 cups rice'), 'rc-we': ('1 banana', None, '1.5 cups rice'),
}
def meals_for(date, target, pm):
    bowl, during, dinner = ADDS[target]
    plate_name, _ = PLATES[PLATE_BY_WEEKDAY[D(date).weekday()]]
    if pm:
        extra = '2 cups' if target.startswith('rc') else '1 cup'
        dinner = f'{dinner} (+{extra} with the PM session)' if dinner else f'{extra} rice with the PM session'
    out = [dict(name='Recovery bowl', **({'add': bowl} if bowl else {}))]
    if during: out.append(dict(name='During AM session', add=during))
    out.append(dict(name=plate_name, **({'add': dinner} if dinner else {})))
    return out
for d in days:
    d['meals'] = meals_for(d['date'], d['target'], any(it.get('optional') for it in d['items']))
FOOD = dict(recipes={
 'Recovery bowl': 'Within an hour after your morning session (weekends: after the gym and the walk). ' + BOWL,
 'During AM session': 'Sports drink or gels, sipped during training.',
 **{name: food for name, food in PLATES.values()},
}, notes=[
 'Two meals and no lunch: the recovery bowl within an hour after your morning session, then dinner. Protein 200 g a day: about 84 g after training, 115 to 125 g at dinner.',
 'Before training: water, and coffee or green tea if you like. Training on an empty stomach is fine for most sessions.',
 'Weekday sessions run 95 to 120 minutes. If the back half drags, sip 25 to 50 g of carbs during and take the same off dinner (50 g is 1 cup of rice).',
 'Finish dinner 2 to 3 hours before bed. Sleep matters for testosterone.',
 'Optional, for tendons: 15 g of collagen or gelatin with a kiwi or an orange on waking, 30 to 60 minutes before training. About 100 kcal; don’t count it toward protein.',
 'Carb blocks, about 200 kcal each: 1 cup cooked rice · 8 oz baked potato or sweet potato (in place of a cup of rice) · 2 bananas · ½ cup dry oats and 1 tbsp honey · 50 g carbs of sports drink or gels.',
 'Two meals make it easy to under-eat. Weigh and log the food for the first two weeks, then spot-check.',
])
notes += [
 dict(title='Meal plan', bullets=['Two meals a day: a recovery bowl after training, then dinner with greens on the plate. The day’s meals and what to add are on Today.',
   'Dinners: salmon Mon, Wed, Sat · chicken burrito bowl Tue, Thu, Sun · steak and potatoes Fri. Swap dinners between days as you like; keep salmon at least twice a week.',
   'Fat is about 33 to 40% of calories, mostly olive oil, nuts, seeds, fish and avocado. Get antioxidants from food, not high-dose vitamin C and E pills.']),
 dict(title='Prep once, eat all week', bullets=['Bake all the chicken at 425°F for 20 to 25 minutes, to 165°F inside; slice into three containers.',
   'Cook about 6.5 cups of dry rice (about 20 cups cooked). Put 2.5 cups in each chicken container and portion the rest by day: 1.5 cups for each weekday, plus 1 cup for each PM session (2 cups in the recomp).',
   'Simmer 1¼ cups of dry lentils in 4 cups of water for 20 to 25 minutes: about 3 cups, one for each salmon night.',
   'Bake the sweet potatoes at 400°F for 45 to 60 minutes, or microwave one each salmon night for 8 to 10 minutes.',
   'Rinse the beans and wash the greens, so dinner’s greens take two minutes.',
   'Recovery bowl: stir the whey into the yogurt, then add the frozen berries, raw oats, flax, cocoa and walnuts. Mixing it the night before softens the oats.',
   'Salmon: 400°F for 12 to 15 minutes, until it flakes and reads 145°F. Steak: sear 3 to 5 minutes a side, to at least 145°F, rest 3 minutes.']),
 dict(title='Weekly groceries (cut period)', bullets=['Fish and meat: salmon, three 14 oz fillets (about 2.6 lb) · chicken breast 2.25 lb · one 13 to 14 oz top sirloin',
   'Dairy and protein: plain nonfat Greek yogurt, two 32 oz tubs · whey, 14 scoops a week',
   'Produce: 8 bananas · 4.5 lb sweet potatoes · 1.5 lb russet or gold potatoes · two 16 oz tubs of spinach or arugula · 4 pints cherry tomatoes · 2 avocados · 1 head garlic',
   'Frozen: wild blueberries about 2.5 lb (7 cups) · broccoli, two 12 oz bags · pepper and onion mix, two 14 to 16 oz bags · chopped spinach, one 10 oz bag',
   'Cans and jars: black beans, two 15 oz · salsa, one 16 oz jar',
   'Pantry: dry lentils (1 lb, about 2 weeks) · oats (42 oz, about 4 weeks) · rice (5 lb, about 2 weeks) · walnuts and pumpkin seeds (1 lb each, about 2 weeks) · ground flaxseed (keep it in the fridge) · natural cocoa · extra-virgin olive oil, about 8 oz a week · vinegar · coffee or green tea · seasonings',
   'Optional: collagen or gelatin, and kiwis or oranges',
   'From May 17 (recomp): add about 7 more bananas, 8 more cups of cooked rice and sports drink for about 250 g of carbs a week.']),
]

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'recomp-vo2max-2027', 'name': 'Recomp + VO2max',
 'description': '50 weeks, Mon, Dec 14, 2026 to Sun, Nov 28, 2027. Every AM: the warm-up + scoliosis block, then the main work. PM sessions are optional, 60 min.',
 'start': '2026-12-14', 'end': '2027-11-28',
 'phases': phases, 'weeks': weeks, 'targets': T, 'workouts': workouts, 'routines': routines,
 'effort': effort, 'notes': notes, 'days': days, 'food': FOOD,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
