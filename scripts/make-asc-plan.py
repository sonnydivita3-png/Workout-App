"""
Writes src/plans/asc-prep.json from the printed ASC surgery prep calendar (49 weeks, Dec 7, 2026 to surgery on
Nov 15, 2027), transcribed below week by week.
Run: python3 scripts/make-asc-plan.py src/plans/asc-prep.json
"""
import json, datetime as dt, sys

D = dt.date.fromisoformat
iso = lambda d: d.isoformat()
START = D('2026-12-07')

# ---- items ----
def strength(key, title, minutes=None, detail=None):
    it = dict(type='strength', title=title, workout=key)
    if minutes: it['minutes'] = minutes
    if detail: it['detail'] = detail
    return it
def A(detail=None, light=False): return strength('A', 'Strength A (light)' if light else 'Strength A', detail=detail)
def B(detail=None, light=False): return strength('B', 'Strength B (light)' if light else 'Strength B', detail=detail)
def SCOL(): return strength('Scol', 'Scoliosis + shoulder', 40)
def TEND(light=False): return strength('Tend', 'Tendon + small muscles (light)' if light else 'Tendon + small muscles', 35)
def ATHL(): return strength('Athl', 'Athleticism', 30)
def BAL(): return strength('Athl', 'Balance + get-ups', 30)
def z2run(m): return dict(type='run', title='Z2 run', minutes=m)
def z2bike(m): return dict(type='bike', title='Z2 bike', minutes=m)
def intervals(spec): return dict(type='bike', title='Bike intervals', detail=spec)
def biketest(): return dict(type='bike', title='Bike test', minutes=20)
def long(m, mi): return dict(type='run', title='Long run', minutes=m, detail=f'run ≤ {mi} mi, then hike')
def mob(m=None): return dict(type='mobility', title='Mobility', **({'minutes': m} if m else {}))
def postop(): return dict(type='other', title='Post-op skills', minutes=5)
def pickups(): return dict(type='run', title='Run + pickups', minutes=30, detail='6 pickups')
def hills(spec): return dict(type='run', title='Hills', detail=spec)
def easy(m=30): return dict(type='run', title='Easy run', minutes=m)
def walk(spec): return dict(type='hike', title='Walk', detail=spec)

# ---- weeks: (number, kind, Sat min, goal lb, Tue run, Wed, Wed bike, Fri run, Sat long, Sat cap mi, Sun) ----
# kind: '' normal, 'D' deload, 'T' test. Wed: 'test' or intervals spec. Sun: 'pickups', 'easy' or hills spec.
W = [
 (1, 'T', 75, 220, 25, 'test', 15, 50, 75, 8, 'pickups'),
 (2, '', 80, 219.5, 25, '6 × 1 min', 15, 50, 80, 8, 'pickups'),
 (3, '', 85, 219, 25, '6 × 1 min', 15, 50, 85, 8, 'pickups'),
 (4, 'D', 60, 218, 20, '4 × 1 min', 15, 40, 60, 6, 'easy'),
 (5, '', 90, 217.5, 25, '4 × 3 min', 15, 50, 90, 8, '8 × 1 min'),
 (6, '', 95, 217, 25, '4 × 3 min', 15, 50, 95, 8, '8 × 1 min'),
 (7, '', 100, 216.5, 25, '4 × 3 min', 15, 50, 100, 8, '8 × 1 min'),
 (8, 'D', 70, 216, 20, '3 × 3 min', 15, 40, 70, 6, 'easy'),
 (9, '', 100, 215.5, 25, '4 × 4 min', 15, 50, 100, 8, '8 × 1 min'),
 (10, '', 105, 214.5, 25, '4 × 4 min', 15, 50, 105, 8, '8 × 1 min'),
 (11, '', 105, 214, 25, '4 × 4 min', 15, 50, 105, 8, '8 × 1 min'),
 (12, 'T', 75, 213.5, 20, 'test', 15, 40, 75, 6, 'easy'),
 (13, '', 105, 213, 30, '4 × 4 min', 20, 55, 105, 10, '10 × 1 min'),
 (14, '', 110, 212.5, 30, '4 × 4 min', 20, 55, 110, 10, '10 × 1 min'),
 (15, '', 115, 212, 30, '4 × 4 min', 20, 55, 115, 10, '10 × 1 min'),
 (16, '', 120, 211, 30, '4 × 4 min', 20, 55, 120, 10, '10 × 1 min'),
 (17, 'D', 75, 210.5, 20, '3 × 3 min', 15, 40, 75, 6, 'easy'),
 (18, '', 120, 210, 30, '4 × 4 min', 20, 55, 120, 10, '10 × 1 min'),
 (19, '', 125, 209.5, 30, '4 × 4 min', 20, 55, 125, 10, '10 × 1 min'),
 (20, '', 130, 209, 30, '4 × 4 min', 20, 55, 130, 10, '10 × 1 min'),
 (21, 'D', 75, 208, 20, '3 × 3 min', 15, 40, 75, 6, 'easy'),
 (22, '', 130, 207.5, 30, '4 × 4 min', 20, 55, 130, 10, '10 × 1 min'),
 (23, '', 135, 207, 30, '4 × 4 min', 20, 55, 135, 10, '10 × 1 min'),
 (24, '', 135, 206.5, 30, '4 × 4 min', 20, 55, 135, 10, '10 × 1 min'),
 (25, 'T', 75, 206, 20, 'test', 15, 40, 75, 6, 'easy'),
 (26, '', 135, 205.5, 35, '5 × 4 min', 20, 60, 135, 12, '12 × 1 min'),
 (27, '', 140, 204.5, 35, '5 × 4 min', 20, 60, 140, 12, '12 × 1 min'),
 (28, '', 150, 204, 35, '5 × 4 min', 20, 60, 150, 12, '12 × 1 min'),
 (29, '', 155, 203.5, 35, '5 × 4 min', 20, 60, 155, 12, '12 × 1 min'),
 (30, 'D', 75, 203, 20, '3 × 3 min', 15, 40, 75, 6, 'easy'),
 (31, '', 150, 202.5, 35, '5 × 4 min', 20, 60, 150, 12, '12 × 1 min'),
 (32, '', 160, 202, 35, '5 × 4 min', 20, 60, 160, 12, '12 × 1 min'),
 (33, '', 165, 201, 35, '5 × 4 min', 20, 60, 165, 12, '12 × 1 min'),
 (34, 'D', 75, 200.5, 20, '3 × 3 min', 15, 40, 75, 6, 'easy'),
 (35, '', 160, 200, 35, '5 × 4 min', 20, 60, 160, 12, '12 × 1 min'),
 (36, '', 165, 200, 35, '5 × 4 min', 20, 60, 165, 12, '12 × 1 min'),
 (37, '', 165, 200, 35, '5 × 4 min', 20, 60, 165, 12, '12 × 1 min'),
 (38, 'T', 75, 200, 20, 'test', 15, 40, 75, 6, 'easy'),
 (39, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (40, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (41, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (42, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (43, 'D', 75, 200, 20, '3 × 3 min', 15, 40, 75, 6, 'easy'),
 (44, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (45, '', 120, 200, 30, '4 × 4 min', 20, 55, 120, 8, '8 × 1 min'),
 (46, '', 110, 200, 30, '4 × 4 min', 20, 55, 110, 8, '8 × 1 min'),
 (47, 'T', 75, 200, 20, 'test', 15, 40, 75, 6, 'easy'),
]

def wk_start(n): return START + dt.timedelta(weeks=n - 1)
POSTOP_FROM = D('2027-08-30')
MAINT_FROM = D('2027-08-02')

# ---- daily food targets (kcal, protein 200 g every day) ----
T = {}
for key, label, kcal in [
 ('cut-rest', 'Friday rest', 2800), ('cut-train', 'Training day', 3200), ('cut-sat', 'Saturday', 3600),
 ('dl-train', 'Training day, deload week', 3000), ('dl-sat', 'Saturday, deload week', 3200),
 ('mt-rest', 'Friday rest, maintenance', 3100), ('mt-train', 'Training day, maintenance', 3500), ('mt-sat', 'Saturday, maintenance', 4100),
 ('tp-rest', 'Friday rest, taper', 3100), ('tp-train', 'Training day, taper', 3300), ('tp-sat', 'Saturday, taper', 3500)]:
    T[key] = dict(label=label, kcal=kcal, protein=200)

def targets_for(n, kind, d):
    if d >= MAINT_FROM and n >= 35: base = 'mt'
    else: base = 'dl' if kind == 'D' or (kind == 'T' and n > 1) else 'cut'
    rest = 'cut-rest' if base in ('cut', 'dl') else 'mt-rest'
    return rest, f'{base}-train', f'{base}-sat'

days = []
def add(date, items, target=None, label=None):
    day = dict(date=iso(date), items=items)
    if target: day['target'] = target
    if label: day['label'] = label
    days.append(day)

# Bridge week: finish the old plan, kept light.
for i in range(7):
    add(D('2026-11-30') + dt.timedelta(days=i), [], label='Bridge week: old plan, kept light')

for n, kind, satmin, goal, tue_run, wed, wed_bike, fri_run, long_min, cap, sun in W:
    mon = wk_start(n)
    test = kind == 'T'
    po = mon >= POSTOP_FROM
    rest_t, train_t, sat_t = targets_for(n, kind, mon)
    # The final test week (Oct 25) has no trap-bar test.
    a_detail = 'trap-bar test set' if test and n != 47 else None
    # Monday: Z2 run + tendon work. Friday: the rest day.
    week = [
        ([z2run(fri_run), TEND()], train_t, None),
        ([A(a_detail), z2run(tue_run)] + ([postop()] if po else []), train_t, None),
        ([biketest() if wed == 'test' else intervals(wed), SCOL(), z2bike(wed_bike)], train_t, None),
        ([B('plank, calf, hang tests' if test else None), z2bike(20)] + ([postop()] if po else []), train_t, None),
        ([], rest_t, 'Rest · walk 30–45 min, optional' + (' · post-op skills, 5 min' if po else '')),
        ([long(long_min, cap), mob(10)], sat_t, None),
        ([ATHL(), pickups() if sun == 'pickups' else easy() if sun == 'easy' else hills(sun), mob(20)], train_t, None),
    ]
    for i, (items, tgt, label) in enumerate(week):
        add(mon + dt.timedelta(days=i), items, tgt, label)

# Weeks 48–49: taper, then surgery on Mon, Nov 15.
mon = wk_start(48)
for i, (items, tgt, label) in enumerate([
    ([z2run(40), TEND(light=True)], 'tp-train', None),
    ([A(light=True), z2run(20), postop()], 'tp-train', None),
    ([intervals('3 × 3 min'), SCOL(), z2bike(15)], 'tp-train', None),
    ([B(light=True), z2bike(20), postop()], 'tp-train', None),
    ([], 'tp-rest', 'Rest · walk 30–45 min, optional · post-op skills, 5 min'),
    ([long(75, 5), mob(10)], 'tp-sat', None),
    ([BAL(), hills('6 × 1 min'), mob(20)], 'tp-train', None),
]):
    add(mon + dt.timedelta(days=i), items, tgt, label)
mon = wk_start(49)
for i, (items, tgt, label) in enumerate([
    ([z2run(40), TEND(light=True)], 'tp-train', None),
    ([A(light=True), z2run(20), postop()], 'tp-train', None),
    ([intervals('3 × 3 min'), SCOL(), z2bike(15)], 'tp-train', None),
    ([B(light=True), z2bike(20), postop()], 'tp-train', 'Last lifting day'),
    ([], 'tp-rest', 'Rest · walk 30–45 min, optional · post-op skills, 5 min'),
    ([walk('45–60 min')], 'tp-sat', None),
    ([walk('20 min')], 'tp-train', 'Surgery tomorrow'),
]):
    add(mon + dt.timedelta(days=i), items, tgt, label)
add(D('2027-11-15'), [], label='ASC. Breathe, walk and rest as the team directs.')
for i in range(1, 21):
    add(D('2027-11-15') + dt.timedelta(days=i), [], label='Recovery: your team’s plan')

# ---- workouts (from the backs), one version per phase ----
def ex(name, rx):
    n = rx.split('×')[0].strip().split(' ')[0]
    sets = int(n) if n.isdigit() else int(rx.split(' ')[0]) if rx.split(' ')[0].isdigit() else 1
    return dict(name=name, prescription=rx, sets=sets)

PH = [('Phase 1', '2026-12-07', '2027-02-28'), ('Phase 2', '2027-03-01', '2027-05-30'), ('Phase 3', '2027-05-31', '2027-08-29'),
      ('Phase 4', '2027-08-30', '2027-10-31'), ('Taper', '2027-11-01', '2027-11-14')]

def table(names, cols):
    """One version per phase from a table: names, and each phase's doses (None: not that phase)."""
    out = []
    for (label, s, e), doses in zip(PH, cols):
        if doses is None: continue
        exs = [ex(nm, d) for nm, d in zip(names, doses) if d]
        out.append(dict(label=label, start=s, end=e, exercises=exs))
    return out

A_NAMES = ['Trap-bar deadlift', 'Rear-foot split squat', 'Hip thrust', '45° back extension', 'Calf raise, 3 s up / 3 s down',
           'Chest-supported row', 'Incline dumbbell press', 'Suitcase carry, 40 yd', 'Pallof press']
A_COLS = [
 ['4 × 8', '3 × 10 ea', '3 × 10', '3 × 12', '4 × 10', '4 × 10', '3 × 10', '3 ea', '3 × 10 ea'],
 ['4 × 5', '3 × 8 ea', '4 × 8', '3 × 10 +load', '4 × 8', '4 × 8', '4 × 8', '4 ea', '3 × 10 ea'],
 ['5 × 3–5', '4 × 6 ea', '4 × 6', '3 × 8 +load', '4 × 6', '4 × 6', '4 × 6', '4 ea', '3 × 12 ea'],
 ['3 × 5, ~85%', '3 × 6 ea', '3 × 8', '3 × 10', '3 × 8', '3 × 8', '3 × 8', '3 ea', '3 × 10 ea'],
 ['2 × 5 light', '2 × 6 ea', '2 × 8', '2 × 10', '2 × 8', '2 × 8', '2 × 8', '2 ea', '2 × 10 ea'],
]
B_NAMES = ['Goblet or belt squat', 'Single-leg RDL', 'Lateral step-down', 'Hamstring curl', 'Lat pulldown / pull-up', 'Kneeling 1-arm cable row',
           'Kneeling landmine press', 'Push-up plus', 'Curl + rope pushdown', 'Farmer carry, 40 yd', 'Side plank']
B_COLS = [
 ['3 × 10', '3 × 10 ea', '3 × 10 ea', '3 × 6–8 slider', '4 × 10', '3 × 12 ea', '3 × 10 ea', '3 × 12', '3 × 12', '3', '3 × 30 s ea'],
 ['4 × 8', '3 × 8 ea', '3 × 10 ea +DB', '3 × 5 Nordic', '4 × 8', '3 × 10 ea', '3 × 8 ea', '3 × 15', '3 × 10', '4', '3 × 40 s ea'],
 ['4 × 6', '4 × 6 ea', '3 × 8 ea +DB', '3 × 5 Nordic', '4 × 6', '3 × 8 ea', '4 × 6 ea', '3 × 15 +load', '3 × 10', '4', '3 × 45 s ea'],
 ['3 × 8', '3 × 8 ea', '3 × 10 ea', '2 × 5 Nordic', '3 × 8', '3 × 10 ea', '3 × 8 ea', '3 × 12', '2 × 12', '3', '3 × 40 s ea'],
 ['2 × 8', '2 × 8 ea', '2 × 10 ea', None, '2 × 8', '2 × 10 ea', '2 × 8 ea', '2 × 10', None, '2', '2 × 30 s ea'],
]
SCOL_NAMES = ['Self-correction holds (PT’s)', 'Foam-roller thoracic extension', 'Quadruped reach-through', 'Open book, full arc',
              'Dead hang, self-corrected', 'Shoulder CARs', 'Wall slide with lift-off', 'Prone Y, T, W', 'Cable ER at 90°',
              'Serratus wall slide', 'Pec and lat stretch']
SCOL_DOSES = ['5 × 30 s', '2 × 10', '2 × 8 ea', '2 × 8 ea', '3 × 20–30 s', '2 × 5 ea', '2 × 10', '2 × 8 each', '3 × 12 ea, +1 right', '2 × 10', '2 × 45 s ea']
TEND_NAMES = ['Spanish squat hold', '1-leg calf raise, slow', 'Seated calf raise, heavy', 'Tibialis raise', 'Copenhagen plank',
              'Glute med raise, ankle wt', 'Face pull', 'Plate pinch or wrist roller', 'Neck, light band, 4 ways']
TEND_COLS = [
 ['4 × 30 s', '3 × 12 ea', '3 × 12', '3 × 20', '3 × 20 s ea', '3 × 15 ea', '3 × 15', '3 × 30 s', '2 × 12'],
 ['5 × 45 s', '3 × 10 ea +load', '3 × 10', '3 × 20', '3 × 25 s ea', '3 × 15 ea', '3 × 15', '3 × 40 s', '2 × 12'],
 ['5 × 45 s', '3 × 8 ea +load', '3 × 10', '3 × 20', '3 × 30 s ea', '3 × 15 ea', '3 × 15', '3 × 45 s', '2 × 15'],
 ['4 × 45 s', '3 × 10 ea', '3 × 10', '2 × 20', '3 × 25 s ea', '3 × 15 ea', '3 × 15', '3 × 40 s', '2 × 12'],
 ['3 × 30 s', '2 × 10 ea', '2 × 10', '2 × 15', '2 × 20 s ea', '2 × 15 ea', '2 × 15', '2 × 30 s', '2 × 10'],
]
ATH_NAMES = ['Pogo hops', 'Snap-down to stick', 'Lateral bound to stick', 'Low box jump, step down', 'Balance reach, 3 ways',
             'Shuffle + carioca, 20 yd', 'Turkish get-up, light', 'Floor to stand, no twist']
ATH_COLS = [
 ['2 × 15', '3 × 5', '2 × 5 ea', None, '2 × 5 ea', '3 each', None, '2 × 5'],
 ['3 × 20', '3 × 5', '3 × 5 ea', '3 × 5', '2 × 5 ea', '3 each', '2 × 3 ea', '2 × 5'],
 ['3 × 20', '3 × 5', '3 × 5 ea', '4 × 5', '3 × 5 ea', '4 each', '3 × 3 ea', '2 × 5'],
 ['2 × 20', '2 × 5', '2 × 5 ea', '3 × 5', '2 × 5 ea', '3 each', '2 × 3 ea', '3 × 5'],
 [None, None, None, None, '2 × 5 ea', '2 each', '2 × 2 ea', '3 × 5'],
]
HEAVY = 'ea = each side. Stop heavy sets 2–3 reps short of failure. Add weight when every set hits the top of the range.'
workouts = {
 'A': dict(name='Strength A', short='Str A', focus='Tuesday · lower-body bias', notes=[HEAVY, 'From Aug 30: no true maximums.'], versions=table(A_NAMES, A_COLS)),
 'B': dict(name='Strength B', short='Str B', focus='Thursday · upper body, single leg', notes=[HEAVY, 'From Aug 30: no true maximums.'], versions=table(B_NAMES, B_COLS)),
 'Scol': dict(name='Scoliosis + shoulder', short='Scol', focus='Wednesday · 40 min', notes=['Swap in your PT’s Schroth or SEAS corrections once you have them.'],
              versions=[dict(label='All phases', start='2026-12-07', end='2027-11-14', exercises=[ex(n, d) for n, d in zip(SCOL_NAMES, SCOL_DOSES)])]),
 'Tend': dict(name='Tendon + small muscles', short='Tendon', focus='Monday · 35 min', versions=table(TEND_NAMES, TEND_COLS)),
 'Athl': dict(name='Athleticism', short='Athl', focus='Sunday · before intervals, 30 min', versions=table(ATH_NAMES, ATH_COLS)),
}

# ---- weeks, phases, routines, notes ----
weeks = []
for n, kind, satmin, goal, *_ in W:
    w = dict(number=n, start=iso(wk_start(n)), long=f'{satmin} min', goalLb=goal)
    if kind == 'D': w['down'] = True
    if kind == 'T': w['test'] = True
    weeks.append(w)
weeks.append(dict(number=48, start=iso(wk_start(48)), long='75 min', goalLb=200))
weeks.append(dict(number=49, start=iso(wk_start(49)), long='Walk', goalLb=200))

phases = [
 dict(name='Bridge week', start='2026-11-30', end='2026-12-06', summary='Finish the old plan, kept light. Week 1 starts Mon, Dec 7.'),
 dict(name='Phase 1 · Foundation', start='2026-12-07', end='2027-02-28', summary='Baseline tests, book the medical visits, learn the lifts. Intervals grow to 4 × 4 minutes.'),
 dict(name='Phase 2 · Build', start='2027-03-01', end='2027-05-30', summary='Heavier lifting, longer Saturdays (to 2 h 15 min).'),
 dict(name='Phase 3 · Peak', start='2027-05-31', end='2027-08-29', summary='Heaviest lifting and longest intervals. The cut ends Aug 1; maintenance from Aug 2.'),
 dict(name='Phase 4 · Protect', start='2027-08-30', end='2027-10-31', summary='Hold fitness, train breathing twice a day, practice post-op skills.'),
 dict(name='Phase 5 · Taper', start='2027-11-01', end='2027-11-14', summary='Volume down about 40%. Last lifting Thu, Nov 11. Surgery Mon, Nov 15.'),
 dict(name='Surgery and recovery', start='2027-11-15', end='2027-12-05', summary='Your team’s plan replaces this one.'),
]

routines = [
 dict(name='Warm-up', minutes=15, when='Before every session', start='2026-12-07', end='2027-11-14', steps=[
   'Cat-camel 10', 'Open book 8 ea', 'Child’s pose side reach 3 × 30 s, one extra right', 'Dead hang 3 × 20–30 s', 'Bird-dog 6 ea',
   'Hip flexor stretch 45 s ea', 'Then one easy set each: band external rotation 15 ea, pull-apart 15, chin tucks + neck holds, short-foot 5 × 10 s, glute med raise 15 ea']),
 dict(name='Breathwork', minutes=15, when='Every night, rest days too', daily=True, start='2026-12-07', end='2027-08-29', steps=[
   '90/90 diaphragm breathing, 5 min', 'Rotational breathing into the left ribs, 3 min', 'Side rib expansion, 10 ea, 2 extra right',
   'Breathing trainer, 30 breaths, moderate', 'Wind-down, 4 s in, 6–8 s out, 2 min']),
 dict(name='Breathwork · morning', when='Twice a day from Aug 30', daily=True, start='2027-08-30', end='2027-11-14', steps=[
   'Breathing trainer, 30 breaths; start at 50% of max pressure, +5–10% a week', '90/90 and rotational breathing, 5 min',
   'Incentive spirometer, 10 slow breaths', 'Huff cough, 2 rounds']),
 dict(name='Breathwork · night', when='Twice a day from Aug 30', daily=True, start='2027-08-30', end='2027-11-14', steps=[
   'Breathing trainer, 30 breaths; start at 50% of max pressure, +5–10% a week', '90/90 and rotational breathing, 5 min',
   'Incentive spirometer, 10 slow breaths', 'Huff cough, 2 rounds']),
]

effort = [
 dict(term='Hard', meaning='8–9 out of 10, a few words only.'),
 dict(term='Zone 2', meaning='3–4 out of 10, full conversation.'),
 dict(term='Intervals', meaning='On the bike, Wednesdays. Easy spinning between.'),
 dict(term='Long run', meaning='Run up to the distance shown, then hike the rest of the time.'),
]

CHANGE_CUT = ['Losing under 0.3 lb a week for two weeks: cut 150 kcal on training days. Over 1 lb a week: add 200.',
 'Back score 2 over baseline for 48 hours: cut the next week’s volume by 25%.',
 'Lifts down 10% or resting heart rate up 7 beats: a week at maintenance, one session swapped for rest.',
 'Low mood, low libido or repeated illness: stop the cut and tell your doctor.',
 'Leg numbness or weakness, night pain, chest pain or unusual breathlessness: stop and get seen.']
CHANGE_MAINT = ['Weight drifting more than 2 lb from 200: adjust by 150 to 200 kcal.',
 'Back score 2 over baseline for 48 hours: cut the next week’s volume by 25%.',
 'New pain lasting over 48 hours: drop that movement and tell your PT.',
 'Any illness: rest until well. Protecting the surgery date comes first.',
 'Leg numbness or weakness, night pain, chest pain or unusual breathlessness: stop and get seen.']
TESTS = ['Weight average', 'Resting heart rate', 'Bike 20 min: average watts', 'Trap bar 5 reps: lb', 'Dead hang: seconds',
         'Max inspiratory pressure', 'Side plank L and R', 'Calf raises L and R', 'Back 0–10']

def month(start, end, bullets): return dict(title='This month', start=start, end=end, bullets=bullets)
notes = [
 dict(title='When to change the plan', start='2026-11-30', end='2027-08-01', bullets=CHANGE_CUT),
 dict(title='When to change the plan', start='2027-08-02', end='2027-11-14', bullets=CHANGE_MAINT),
 month('2026-11-30', '2026-12-31', ['Nov 30 to Dec 6: finish the old plan, kept light.', 'Week 1 starts Mon, Dec 7 with baseline tests on Tue, Wed and Thu.',
   'Book blood work, a lung function test, the PT and the surgeon. Buy a breathing trainer that reads max pressure.',
   'Take the two questionnaires (catastrophizing, fear of movement).', 'Lift at 8 to 10 reps; learn every movement. The cut starts at 0.5 to 0.75 lb a week.']),
 dict(title='December checklist', start='2026-11-30', end='2027-01-03', bullets=['Blood work: blood count, ferritin, vitamin D, A1c, lipids',
   'Lung function test (spirometry), max inspiratory pressure if offered', 'Book 3–6 Schroth or SEAS PT visits',
   'Surgeon: date, side, chest tube, bending X-rays, their prehab rules', 'Buy a breathing trainer that reads max pressure',
   'Questionnaires: catastrophizing and fear of movement']),
 month('2027-01-01', '2027-01-31', ['Deload ends Jan 3. From Jan 4, intervals are 4 × 3 min and Sundays are hill repeats.',
   'Swap the Wednesday placeholder for your PT’s Schroth or SEAS corrections.', 'If the catastrophizing score was 30 or more, start pain-focused CBT.', 'Deload week starts Jan 25.']),
 month('2027-02-01', '2027-02-28', ['From Feb 1, Wednesday intervals are 4 × 4 min.', 'Week of Feb 22: deload and test week 12. Retake the fitness tests.', 'Goal for Mar 1: about 213 lb.']),
 month('2027-03-01', '2027-03-31', ['Phase 2: 5 to 8 reps, Nordic curls replace sliders, box jumps join Sunday.', 'Saturdays move to hilly trails. A light pack (up to 15 lb) is optional.', 'Deload week starts Mar 29.']),
 month('2027-04-01', '2027-04-30', ['Keep adding weight when every set hits the top of the rep range.', 'Deload week starts Apr 26.', 'Saturdays build to 130 minutes; take 30 to 60 g of carbs an hour.']),
 month('2027-05-01', '2027-05-31', ['Week of May 24: deload and test week 25. Retake the questionnaires.', 'Goal for May 30: about 205 lb.', 'Phase 3 starts May 31: 3 to 6 reps, 5 × 4 intervals.']),
 month('2027-06-01', '2027-06-30', ['Heaviest lifting: trap bar 5 × 3 to 5, stop with 2 reps left.', 'Repeat blood work this month.', 'Deload week starts Jun 28.']),
 dict(title='June checkpoints', start='2027-06-01', end='2027-06-30', bullets=['Repeat blood work: blood count, ferritin, vitamin D',
   'Check in with your PT on the scoliosis corrections', 'Photograph shoulder and trunk range from the same spot as December']),
 month('2027-07-01', '2027-07-31', ['Longest Saturdays: up to 165 minutes, mostly hiking.', 'Deload week starts Jul 26.', 'The cut ends Sun, Aug 1. Aim for about 200 lb.']),
 month('2027-08-01', '2027-08-31', ['From Aug 2: maintenance calories until surgery.', 'Week of Aug 23: deload and test week 38. Measure max inspiratory pressure.',
   'Phase 4 starts Aug 30: breathing trainer twice a day, post-op skills 3 days a week, no maximal lifts.']),
 month('2027-09-01', '2027-09-30', ['Hold, don’t build. No races, no new sports.', 'Book pre-op labs, a repeat lung test and the anesthesia visit.', 'Deload week starts Sep 27. Set up the house this month.']),
 dict(title='Before surgery', start='2027-08-30', end='2027-11-14', bullets=['Pre-op labs and a repeat lung test', 'Anesthesia visit',
   'Move everyday items to waist-to-shoulder height', 'Shower chair, slip-on shoes, grabber, firm pillow',
   'Practice: log roll, hip hinge, sit-to-stand, car in and out, splinted cough']),
 month('2027-10-01', '2027-10-31', ['From mid-October, hike technical trails instead of running them.', 'Week of Oct 25: deload and final tests. No trap-bar test.', 'Get the team’s list of medicines and supplements to stop.']),
 month('2027-11-01', '2027-11-14', ['Taper Nov 1 to 14: volume down about 40%; keep short hard efforts.', 'Last lifting Thu, Nov 11. Sleep 8 hours or more.', 'Surgery Mon, Nov 15. From then on, your team’s plan replaces this one.']),
 dict(title='Surgery week', start='2027-11-08', end='2027-11-15', bullets=['Follow the team’s fasting and stop-list instructions exactly',
   'Pack: incentive spirometer, slip-on shoes, phone charger, loose shirt that opens in front', 'Breathwork the evening of Nov 14', 'After surgery: walking and breathing as the team directs']),
 dict(title='After surgery', start='2027-11-15', end='2027-12-05', bullets=['Recovery: your team’s plan.']),
 dict(title='Food', bullets=['Two meals: recovery bowl after training, big dinner. Protein 200 g every day.',
   'Cut: Friday rest 2,800 · training 3,200 · Saturday 3,600 kcal. Deload weeks: 2,800 · 3,000 · 3,200.',
   'From Aug 2, maintenance: 3,100 · 3,500 · 4,100. Taper: 3,100 · 3,300 · 3,500.']),
]
for n, kind, *_ in W:
    if kind == 'T':
        s = wk_start(n)
        notes.append(dict(title=f'Test week numbers · week {n}', start=iso(s), end=iso(s + dt.timedelta(days=6)), bullets=TESTS))

# ---- food (from the meal plan) ----
BOWL = ('1 cup plain nonfat Greek yogurt, 1.5 scoops whey, 1 cup frozen wild blueberries, ½ cup dry oats, 1 tbsp ground '
        'flaxseed, 1 tbsp natural cocoa powder, 1 oz walnuts. Coffee or green tea. About 780 kcal, 72 g protein.')
PLATES = {
 'salmon': ('Dinner: salmon', '9 oz cooked salmon, 18 oz baked sweet potato, 2 cups broccoli, 1 tbsp olive oil. 1,160 kcal, 73 g protein.'),
 'chicken': ('Dinner: chicken burrito bowl', '6 oz cooked chicken breast, 1 cup black beans, 1.5 cups cooked brown rice, 2 cups sautéed peppers '
             'and onions, ½ avocado, ½ cup salsa, ½ tbsp olive oil. 1,140 kcal, 81 g protein.'),
 'steak': ('Dinner: steak and potatoes', '7 oz cooked top sirloin, 18 oz baked potatoes, 1 cup cooked spinach with garlic, 2 tbsp olive oil. '
           '1,130 kcal, 77 g protein. The lowest-fiber plate, easier on your gut before Saturday’s long session.'),
}
PLATE_BY_WEEKDAY = ['salmon', 'chicken', 'salmon', 'chicken', 'steak', 'salmon', 'chicken']  # Mon..Sun
SALAD = ('Salad', '3 cups spinach or arugula, 1 cup cherry tomatoes, ½ cup cooked beets, ½ cup chickpeas, 1 tbsp extra-virgin olive oil '
         'with vinegar. 340 kcal, 13 g protein.')
DESSERT = ('Dessert', '1.5 cups plain nonfat Greek yogurt, ½ cup frozen tart cherries, 1 oz pumpkin seeds, 2 tsp honey. 440 kcal, 44 g protein.')
# What to add by day: (recovery bowl, during training, dinner), by target.
ADDS = {
 'cut-rest': ('1 banana', None, None), 'cut-train': ('1 banana', None, '2 cups rice'), 'cut-sat': ('1 banana', '75 g carbs', '2.5 cups rice'),
 'dl-train': ('1 banana', None, '1 cup rice'), 'dl-sat': ('1 banana', None, '2 cups rice'),
 'mt-rest': ('1 banana', None, '1.5 cups rice'), 'mt-train': ('2 bananas', '50 g carbs', '2 cups rice'),
 'mt-sat': ('2 bananas, oats and honey', '100 g carbs', '3 cups rice'),
 'tp-rest': ('1 banana', None, '1.5 cups rice'), 'tp-train': ('2 bananas', None, '2 cups rice'), 'tp-sat': ('2 bananas', None, '3 cups rice'),
}
def meals_for(date, target):
    bowl, during, dinner = ADDS[target]
    rest = target.endswith('-rest')
    plate_name, plate = PLATES[PLATE_BY_WEEKDAY[D(date).weekday()]]
    # Ingredients come from food.recipes, by name; a day lists only its meals and what it adds.
    out = [dict(name='Recovery bowl', add=bowl)]
    if during: out.append(dict(name='During training', add=during))
    out.append(dict(name=plate_name, **({'add': dinner} if dinner else {})))
    out += [dict(name=SALAD[0]), dict(name=DESSERT[0])]
    return out
for d in days:
    if d.get('target') in ADDS: d['meals'] = meals_for(d['date'], d['target'])
SAT_CARBS = 'Saturday’s during-training carbs are a floor. On sessions over 2 hours, go up to 30 to 60 g an hour, and take 1 cup of rice off dinner for every extra 50 g.'
for k in ('cut-sat', 'mt-sat'): T[k]['notes'] = [SAT_CARBS]
for k in ('cut-rest', 'mt-rest', 'tp-rest'): T[k]['notes'] = ['Rest day: the recovery bowl is simply your first meal, at your usual time.']
FOOD = dict(recipes={
 'Recovery bowl': 'Within an hour after training (on Friday, your first meal). ' + BOWL,
 'During training': 'Sports drink or gels, sipped during the session.',
 **{name: food for name, food in PLATES.values()}, SALAD[0]: SALAD[1], DESSERT[0]: DESSERT[1],
}, notes=[
 'Two meals and no lunch: the recovery bowl within an hour after your morning session, then a big dinner. On Friday, the bowl is simply your first meal. Protein 200 g a day.',
 'Before training: water, and coffee or green tea if you like. Training on an empty stomach is fine for most sessions.',
 'If the back half of a weekday session drags, sip 25 to 50 g of carbs during it and take the same off dinner (50 g is 1 cup of rice).',
 'Finish dinner 2 to 3 hours before bed.',
 'Optional, for tendons: 15 g of collagen or gelatin with a kiwi or an orange on waking, 30 to 60 minutes before training. About 100 kcal; don’t count it toward protein.',
 'Carb blocks, about 200 kcal each: 1 cup cooked rice · 8 oz baked potato or sweet potato (in place of a cup of rice) · 2 bananas · ½ cup dry oats and 1 tbsp honey · 50 g carbs of sports drink or gels.',
 'Weigh and log the food for the first two weeks, then spot-check.',
])
notes += [
 dict(title='Meal plan', bullets=['Two meals a day: a recovery bowl after training and a big dinner (plate, salad, dessert). The day’s meals and what to add are on Today.',
   'Dinner plates: salmon Mon, Wed, Sat · chicken burrito bowl Tue, Thu, Sun · steak and potatoes Fri.',
   'Fat is about a third of calories, mostly olive oil, nuts, seeds, fish and avocado. Get antioxidants from food, not high-dose vitamin C and E pills.']),
 dict(title='Prep once, eat all week', bullets=['Bake all the chicken at 425°F for 20 to 25 minutes, to 165°F inside; slice into three containers.',
   'Cook about 6 cups of dry rice (about 17 cups cooked). Put 1.5 cups in each chicken container and portion the rest by day: 2 cups for training days, 2.5 cups for Saturday.',
   'Bake the sweet potatoes at 400°F for 45 to 60 minutes, or microwave one each salmon night for 8 to 10 minutes.',
   'Rinse the beans and chickpeas, drain the beets and wash the greens, so the salad takes two minutes.',
   'Recovery bowl: stir the whey into the yogurt, then add the frozen berries, raw oats, flax, cocoa and walnuts. Mixing it the night before softens the oats.',
   'Salmon: 400°F for 12 to 15 minutes, until it flakes and reads 145°F. Steak: sear 3 to 5 minutes a side, to at least 145°F, rest 3 minutes.',
   'Dessert: yogurt, cherries straight from the freezer, seeds and honey.']),
 dict(title='Weekly groceries (cut period)', bullets=['Fish and meat: salmon, three 12 oz fillets (2.25 lb) · chicken breast 1.5 lb · one 9 to 10 oz top sirloin',
   'Dairy and protein: plain nonfat Greek yogurt, five 32 oz tubs · whey, about 11 scoops',
   'Produce: 8 bananas · 4 lb sweet potatoes · 1.5 lb russet or gold potatoes · two 16 oz tubs of spinach or arugula · 4 pints cherry tomatoes · 2 avocados · 1 head garlic',
   'Frozen: wild blueberries about 2.5 lb (7 cups) · tart cherries 1 lb · broccoli, two 12 oz bags · pepper and onion mix, two 14 to 16 oz bags · chopped spinach, one 10 oz bag',
   'Cans and jars: black beans, two 15 oz · chickpeas, three 15 oz · beets, three 15 oz cans or 8 oz packs · salsa, one 16 oz jar',
   'Pantry: oats (42 oz, about 4 weeks) · rice (5 lb, about 2 weeks) · walnuts and pumpkin seeds (1 lb each, about 2 weeks) · ground flaxseed (keep it in the fridge) · natural cocoa · extra-virgin olive oil, about 7 oz a week · honey, about 5 tbsp a week · vinegar · coffee or green tea · sports drink or gels, 75 g carbs for Saturday · seasonings',
   'Optional: collagen or gelatin, and kiwis or oranges',
   'From Aug 2: add about 6 more bananas, 2 more cups of cooked rice, a little more oats and honey, and sports drink for about 350 g of carbs a week.']),
]

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'asc-prep-2027', 'name': 'ASC surgery prep',
 'description': '49 weeks, Dec 7, 2026 to surgery on Mon, Nov 15, 2027. Every session starts with the 15-minute warm-up; breathwork every night.',
 'start': '2026-11-30', 'end': '2027-12-05',
 'race': dict(date='2027-11-15', name='ASC surgery', detail='Breathe, walk and rest as the team directs.', label='Surgery'),
 'phases': phases, 'weeks': weeks, 'targets': T, 'workouts': workouts, 'routines': routines,
 'effort': effort, 'notes': notes, 'days': days,
 'food': FOOD,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
