"""
Writes src/plans/clean-sheet-36wk.json from the printed 36-Week Clean-Sheet calendar (launch week Tue, Dec 15, 2026,
then weeks 1–36 from Mon, Dec 21 to Sun, Aug 29, 2027), transcribed below week by week.
Run: python3 -I scripts/make-clean-sheet-plan.py src/plans/clean-sheet-36wk.json
"""
import json, datetime as dt, sys

D = dt.date.fromisoformat
iso = lambda d: d.isoformat()
START = D('2026-12-21')
B2_FROM, B3_FROM = D('2027-03-15'), D('2027-06-07')

# ---- weeks: (number, kind, goal lb) ----
# kind: '' normal, 'T' test, 'D' deload (+ diet break), 'R' reverse diet.
W = [
 (1, '', 219.2), (2, '', 218.7), (3, '', 217.3), (4, '', 216.0), (5, '', 214.6), (6, 'D', 214.6),
 (7, '', 213.3), (8, '', 211.9), (9, '', 210.6), (10, '', 209.2), (11, 'D', 209.2), (12, 'T', 207.9),
 (13, '', 206.7), (14, '', 205.5), (15, '', 204.3), (16, '', 203.1), (17, '', 201.9), (18, 'D', 201.9),
 (19, '', 200.7), (20, '', 199.5), (21, '', 198.3), (22, '', 197.1), (23, 'D', 197.1), (24, 'T', 195.9),
 (25, '', 195.0), (26, '', 194.1), (27, '', 193.2), (28, '', 192.3), (29, '', 191.4), (30, 'D', 191.4),
 (31, '', 190.5), (32, '', 189.6), (33, '', 188.7), (34, 'R', 188.4), (35, 'D', 188.4), (36, 'T', 188.4),
]
def wk_start(n): return START + dt.timedelta(weeks=n - 1)
def block(d): return 3 if d >= B3_FROM else 2 if d >= B2_FROM else 1

# ---- daily food targets: (key, label, kcal, protein, carbs, fat). High = Mon/Tue/Wed/Fri/Sat, Low = Thu/Sun. ----
T = {}
for key, label, kcal, p, c, f in [
 ('b1-hi', 'Cut high day', 2550, 205, 255, 75), ('b1-lo', 'Cut low day', 2200, 205, 170, 75),
 ('b1-dl-hi', 'Deload high day (diet break)', 3050, 205, 380, 75), ('b1-dl-lo', 'Deload low day (diet break)', 2650, 205, 280, 75),
 ('b2-hi', 'Cut high day', 2400, 200, 235, 70), ('b2-lo', 'Cut low day', 2050, 200, 155, 70),
 ('b2-dl-hi', 'Deload high day', 2900, 200, 360, 70), ('b2-dl-lo', 'Deload low day', 2500, 200, 260, 70),
 ('b3-hi', 'Shred high day', 2250, 200, 215, 65), ('b3-lo', 'Shred low day', 1950, 200, 145, 65),
 ('b3-dl-hi', 'Deload high day (diet break)', 2800, 200, 355, 65), ('b3-dl-lo', 'Deload low day (diet break)', 2400, 200, 255, 65),
 ('rev-hi', 'Reverse diet high day', 2500, 200, 260, 70), ('rev-lo', 'Reverse diet low day', 2150, 200, 175, 70),
 ('dl35-hi', 'Deload high day', 2750, 200, 315, 75), ('dl35-lo', 'Deload low day', 2400, 200, 225, 75),
 ('mt-hi', 'Maintenance high day', 2900, 200, 350, 75), ('mt-lo', 'Maintenance low day', 2500, 200, 250, 75)]:
    t = dict(label=label, kcal=kcal)
    for k, v in (('protein', p), ('carbs', c), ('fat', f)):
        if v is not None: t[k] = v
    T[key] = t
PM_NOTE = 'PM session: +200 kcal of carbs only for 45+ min of moderate cardio (swim, spin or steep incline, RPE 4+). Walks and sauna add nothing.'
FUEL_NOTE = 'Pre-AM fuel on high days: 30–40 g fast carbs + 25 g whey, counted in the day’s total.'
for k, t in T.items():
    # As scheduled, no PM session reaches the 45 min the +200 kcal rule asks for, so days show the fuel note only.
    t['notes'] = [FUEL_NOTE] if k.endswith('-hi') else []

def targets_for(n, kind, mon):
    """(high, low) target keys for a week."""
    if n == 34: return 'rev-hi', 'rev-lo'
    if n == 35: return 'dl35-hi', 'dl35-lo'
    if n == 36: return 'mt-hi', 'mt-lo'
    b = 'b1' if n == 11 else f'b{block(mon)}'  # week 11's deload eats like Block 1
    return (f'{b}-dl-hi', f'{b}-dl-lo') if kind == 'D' else (f'{b}-hi', f'{b}-lo')

# ---- items ----
def lift(key, title, detail=None):
    it = dict(type='strength', title=title, workout=key)
    if detail: it['detail'] = detail
    return it
def lab(key, title, minutes=35): return dict(type='mobility', title=title, minutes=minutes, workout=key)
def flex(detail=None):
    it = dict(type='mobility', title='Full flex', minutes=30, workout='Flex')
    if detail: it['detail'] = detail
    return it
def z2(title, m, note=None):
    it = dict(type='other', title=title, minutes=m)
    if note: it['note'] = note
    return it
FINISHER = 'Post-lift Zone 2, low impact: incline, bike or row.'
def finisher(m): return z2('Z2 finisher', m, FINISHER)
def cond(type_, title, detail, note=None, minutes=None):
    it = dict(type=type_, title=title, detail=detail)
    if minutes: it['minutes'] = minutes
    if note: it['note'] = note
    return it
def walk(): return dict(type='hike', title='Walk', detail='easy, 40–60 min')
def pm(type_, title, minutes=None):
    it = dict(type=type_, title=title, optional=True)
    if minutes: it['minutes'] = minutes
    return it
PMS = [pm('hike', 'PM: walk 45–60 min'), pm('other', 'PM: swim + sauna', 35), pm('hike', 'PM: walk + breathing', 45),
       pm('other', 'PM: spin + stretch', 30), pm('hike', 'PM: walk or sauna', 45), pm('hike', 'PM: easy walk', 45), None]

def tue_cond(n, b):
    if b == 1:
        sets = '3 × 8 min' if n <= 5 else '3 × 10 min'
        rpe = 'RPE 7.5–8/10' if n <= 5 else 'RPE 8/10'
        return cond('other', 'Threshold', sets, f'RowErg, bike or incline @ 85–88% HR, {rpe}, ~80–85% of 2k watts; 3 min easy between.')
    if b == 2:
        sets = '2 × 8 × 40/20 s' if n <= 17 else '3 × 8 × 40/20 s'
        rpe = 'RPE 8.5–9/10' if n <= 17 else 'RPE 9/10'
        return cond('other', 'Erg VO2', sets, f'40 s hard / 20 s easy @ 90–95% HR, {rpe}, ~105–110% of 2k watts; 4 min easy between sets.')
    return cond('other', 'Erg VO2', '3 × 6 min', '@ 88–92% HR, RPE 8.5/10, ~90–95% of 2k watts; 3 min easy between.')
def sat_cond(n, b):
    if b == 1:
        if n <= 5: return cond('run', 'Incline VO2', '5 × 3 min', '4–8% grade @ 90–93% HR, RPE 8–8.5/10, ~3k–5k effort; 3 min walk between.')
        return cond('run', 'Incline VO2', '4 × 4 min', '3–6% grade or flat Woodway @ 90–95% HR, RPE 8.5/10, ~5k effort; 3 min easy between.')
    if b == 2:
        if n <= 17: return cond('run', 'Run VO2', '4 × 4 min', '@ 90–95% HR, RPE 8.5–9/10, ~5k pace (1.5-mile test pace + 15–20 s/mi); 3 min jog between.')
        return cond('run', 'Run VO2', '5 × 4 min', 'Woodway, track or hills @ 92–95% HR, RPE 8.5–9/10, ~5k pace (1.5-mile test pace + 15–20 s/mi); 3 min jog between.')
    return cond('run', 'Peak run', '6 × 3 min', '@ 93–97% HR, RPE 9/10, ~3k pace (1.5-mile test pace + 5–10 s/mi); 2.5–3 min jog between.')
def thu_base(b): return z2('Z2 base', {1: 60, 2: 70, 3: 60}[b], 'Incline, bike, row/bike or swim @ 65–75% HR, RPE 3–4/10, conversational.')
Z2_MIN = {1: 30, 2: 35, 3: 30}

days = []
def add(date, items, target, label=None):
    d = dict(date=iso(date), items=items)
    if target: d['target'] = target
    if label: d['label'] = label
    days.append(d)

REST = 'Mandatory full rest'
# Launch week: Mon, Dec 14's heavy leg day was done before the plan; spaced baseline tests Tue to Sat, no PM sessions.
LAUNCH = D('2026-12-14')
add(LAUNCH, [], None, 'Heavy leg day, done before the plan')
for i, (items, tgt, label) in enumerate([
    ([lift('Up', 'Upper push/pull (no legs)', 'Test: iso chest 8RM, iso row 8RM, max chin-ups'), lab('LabA', 'Spine lab A', 25),
      z2('Z2 flush', 20, 'Easy, to respect Monday’s heavy leg day.')], 'b1-hi', None),
    ([cond('other', 'RowErg 2,000 m test', 'time trial', 'Fresh: log the time.') | {'benchmark': 'row_2k'}, lab('LabB', 'Spine lab B')], 'b1-hi', 'Fresh day (no lifting)'),
    ([lift('B', 'Strength B', 'Test: hip thrust 6RM'), z2('Z2 easy', 20)], 'b1-hi', None),
    ([lift('C', 'Strength C', 'Light legs, fresh for Saturday'), finisher(20)], 'b1-hi', None),
    ([cond('run', '1.5-mile run test', 'time trial', 'Log the time and VO2 estimate.') | {'benchmark': 'run_1_5mi'}, flex('+ InBody scan')], 'b1-hi', None),
    ([walk()], 'b1-lo', REST),
], start=1):
    add(LAUNCH + dt.timedelta(days=i), items, tgt, label)

for n, kind, goal in W:
    mon = wk_start(n)
    b = block(mon)
    hi, lo = targets_for(n, kind, mon)
    if kind == 'T':
        week = [
            [lift('A', 'Strength A', 'Test: leg press 6RM, iso chest 8RM'), finisher(20)],
            [cond('other', 'RowErg 2,000 m test', 'time trial', 'Log the time.') | {'benchmark': 'row_2k'}, lab('LabA', 'Spine lab A')],
            [lift('B', 'Strength B', 'Test: hip thrust 6RM, iso row 8RM'), finisher(20)],
            [z2('Z2 base', 40, 'Incline, bike, row/bike or swim @ 65–75% HR.'), lab('LabB', 'Spine lab B')],
            [lift('C', 'Strength C', 'Test: max chin-ups'), finisher(20)],
            [cond('run', '1.5-mile run test', 'time trial', 'Log the time and VO2 estimate.') | {'benchmark': 'run_1_5mi'}, flex('+ InBody scan')],
            [] if n == 36 else [walk()],
        ]
        labels = [None] * 6 + [REST + (' · Plan complete!' if n == 36 else '')]
    elif kind == 'D':
        dl = '2 work sets per lift, normal weight'
        week = [
            [lift('A', 'Strength A', dl), z2('Z2 easy', 20)],
            [cond('other', 'Erg strides', '25 min easy + 6 × 20 s openers', minutes=25), lab('LabA', 'Spine lab A')],
            [lift('B', 'Strength B', dl), z2('Z2 easy', 20)],
            [z2('Z2 easy', 40), lab('LabB', 'Spine lab B')],
            [lift('C', 'Strength C', dl), z2('Z2 easy', 20)],
            [cond('run', 'Easy run + strides', '25 min easy + 4 × 20 s strides', minutes=30), flex()],
            [walk()],
        ]
        labels = [None] * 6 + [REST]
    else:
        week = [
            [lift('A', 'Strength A'), finisher(Z2_MIN[b])],
            [tue_cond(n, b), lab('LabA', 'Spine lab A')],
            [lift('B', 'Strength B'), finisher(Z2_MIN[b])],
            [thu_base(b), lab('LabB', 'Spine lab B')],
            [lift('C', 'Strength C'), finisher(Z2_MIN[b])],
            [sat_cond(n, b), flex()],
            [walk()],
        ]
        if n == 1: week[0][0]['detail'] = 'Test: leg press 6RM'  # logged fresh after the launch week
        week = [items + ([PMS[i]] if PMS[i] else []) for i, items in enumerate(week)]
        labels = [None] * 6 + [REST]
    for i, items in enumerate(week):
        add(mon + dt.timedelta(days=i), items, lo if i in (3, 6) else hi, labels[i])

# ---- workouts (from the backs), one version per block ----
BL = [('Block 1', '2026-12-14', '2027-03-14'), ('Block 2', '2027-03-15', '2027-06-06'), ('Block 3', '2027-06-07', '2027-08-29')]
WU = '2 WU + '
def ex(key, name, rx, ss=None):
    first = rx.removeprefix(WU).split(' ')[0]
    e = dict(name=f'{ss} · {name}' if ss else name, prescription=rx, sets=int(first) if first.isdigit() else 1,
             exercise_key=key, deload_sets=2)
    if ss: e['superset_group'] = ss
    return e
def table(rows):
    """rows: (key, name, superset, [Block 1, Block 2, Block 3 doses]); the first two are the day's main lifts (2 WU)."""
    out = []
    for bi, (label, s, e) in enumerate(BL):
        exs = []
        for i, (key, name, ss, doses) in enumerate(rows):
            rx = (WU if ss is None else '') + doses[bi]
            exs.append(ex(key, name, rx, ss))
        out.append(dict(label=label, start=s, end=e, exercises=exs))
    return out

A = [
 ('pendulum_squat', 'Pendulum squat or 45° leg press', None, ['4 × 8–10', '5 × 6–8', '4 × 4–6']),  # +1 set in Blocks 1–2 (printed 3, 4): more quad volume for strength
 ('iso_lateral_chest_press', 'Iso-lateral chest press', None, ['3 × 8–10', '4 × 6–8', '4 × 5–7']),
 ('one_arm_lat_pulldown', '1-arm kneeling lat pulldown', 'SS-1', ['3 × 10–12 ea', '3 × 8–10', '3 × 8–10']),
 ('straight_arm_rope_pulldown', 'Straight-arm rope pulldown', 'SS-1', ['3 × 12–15', '3 × 10–12', '3 × 10–12']),
 ('seated_leg_curl', 'Seated leg curl', 'SS-2', ['3 × 10–12', '3 × 8–10', '3 × 8–10']),
 ('bear_plank_rib_breath', 'Bear plank + posterior rib breath', 'SS-2', ['3 × 35 s', '3 × 40 s', '3 × 45 s']),
 ('one_arm_cable_lateral_raise', '1-arm cable lateral raise', 'SS-3', ['3 × 12–15 ea', '3 × 12–15', '3 × 12–15']),
 ('tall_kneeling_pallof_hold', 'Tall-kneeling cable Pallof hold', 'SS-3', ['3 × 30 s ea', '3 × 35 s', '3 × 40 s']),
]
B = [
 ('glute_drive_hip_thrust', 'Glute drive / hip thrust', None, ['3 × 8–10', '4 × 6–8', '4 × 5–7']),
 ('iso_lateral_chest_supported_row', 'Iso-lateral chest-supported row', None, ['3 × 8–10', '4 × 6–8', '4 × 5–7']),
 ('incline_neutral_db_press', '45° incline neutral DB press', 'SS-1', ['3 × 8–10', '3 × 6–8', '4 × 5–7']),
 ('incline_y_t_w', 'Incline chest-supported Y-T-W', 'SS-1', ['3 × 8', '3 × 8–10', '3 × 10']),
 ('kickstand_db_rdl', 'Kickstand single-leg DB RDL', 'SS-2', ['3 × 8–10 ea', '3 × 8–10', '3 × 6–8']),
 ('single_leg_db_calf_raise', 'Single-leg DB calf raise', 'SS-2', ['3 × 12–15 ea', '3 × 10–12', '4 × 10–12']),
 ('one_arm_face_pull_er', '1-arm cable face pull to ER', 'SS-3', ['3 × 15 ea', '3 × 15', '4 × 15']),
 ('kneeling_rope_cable_crunch', 'Kneeling rope cable crunch', 'SS-3', ['3 × 12–15', '3 × 12–15', '3 × 10–12']),
]
C = [
 ('front_foot_elevated_reverse_lunge', 'Front-foot elevated DB reverse lunge', None, ['4 × 8–10 ea', '5 × 8–10 ea', '4 × 6–8 ea']),  # +1 set in Blocks 1–2 (printed 3, 4)
 ('neutral_grip_chin_up', 'Neutral-grip chin-up', None, ['3 × 6–8', '4 × 6–8', '4 × 5–7']),
 ('one_arm_split_stance_cable_press', '1-arm split-stance cable press', 'SS-1', ['3 × 10–12 ea', '3 × 8–10', '3 × 8–10']),
 ('one_arm_cable_rear_delt_fly', '1-arm cable rear-delt fly', 'SS-1', ['3 × 12–15 ea', '3 × 12–15', '4 × 12–15']),
 ('cable_rope_hammer_curl', 'Cable rope hammer curl', 'SS-2', ['3 × 10–12', '3 × 10–12 ea', '4 × 8–10 ea']),
 ('cable_overhead_rope_triceps_ext', 'Cable overhead rope triceps ext', 'SS-2', ['3 × 10–12', '3 × 10–12 ea', '4 × 8–10 ea']),
 ('heavy_turf_sled_push', 'Heavy turf sled push', 'SS-3', ['4 × 20 yd', '4 × 20 yd', '5 × 20 yd']),
 ('asymmetric_kb_suitcase_carry', 'Asymmetric KB suitcase carry (L-bias)', 'SS-3', ['3 × 40 yd', '3 × 40 yd', '4 × 40 yd']),
]
LIFT = ('2 WU = two warm-up sets before the work sets: 50% × 6, then 75% × 3. SS = superset: one set of each, back to back, then rest. '
        'ea = each side. Add weight when all sets hit the top of the range. Deload weeks: 2 work sets per lift at normal weight.')

def lab_table(rows):
    return [dict(label=label, start=s, end=e, exercises=[ex(k, nm, doses[bi], None) | {'deload_sets': None} for k, nm, doses in rows])
            for bi, (label, s, e) in enumerate(BL)]
LAB_A = [
 ('wall_thoracic_flexion_breath', 'Wall thoracic flexion + posterior rib breath', ['3 × 6 breaths'] * 3),
 ('r_bolster_left_open_book', 'R-side bolster, left-concave + LEFT open book', ['3 × 8 L'] * 3),
 ('quadruped_rib_push_up_thread', 'Quadruped rib push-up + LEFT thread-the-needle', ['3 × 8'] * 3),
 ('foam_roller_serratus_wall_slide', 'SS-1 · Foam-roller serratus wall slide (band)', ['3 × 10'] * 3),
 ('side_lying_db_er', 'SS-1 · Side-lying DB ER (3 sets R / 2 sets L)', ['3 × 12–15'] * 3),
 ('self_corrected_dead_hang', 'Self-corrected axial elongation dead hang', ['3 × 30 s', '3 × 35 s', '3 × 40 s']),
]
LAB_B = [
 ('wall_heel_dig_breath', '90/90 wall heel-dig breath (left ribs)', ['3 × 6 breaths'] * 3),
 ('bench_dowel_lat_stretch', 'Bench dowel lat & posterior rib stretch', ['3 × 45 s'] * 3),
 ('doorway_pec_minor_stretch', 'Doorway pec minor stretch (R-bias)', ['2 × 60 s R / 1 × 45 s L'] * 3),
 ('prone_scapular_cars', 'Prone scapular CARs (swimmers)', ['2 × 6'] * 3),
 ('half_kneeling_anti_rotation_chop', 'Half-kneeling slow cable anti-rotation chop', ['3 × 10 ea'] * 3),
 ('asym_side_plank', 'SS-1 · Asymmetric side plank (3 R-down / 2 L-down)', ['3 × 30 s', '3 × 35 s', '3 × 40 s']),  # printed 45 s; 40 s keeps the +5 s a block of every other hold
 ('copenhagen_adductor_plank', 'SS-1 · Copenhagen adductor plank', ['3 × 20 s ea', '3 × 25 s ea', '3 × 30 s ea']),
]
FLEX = [(k, nm, ['2 × 60 s ea'] * 3) for k, nm in [
 ('hip_90_90', '90/90 hips'), ('couch_stretch', 'Couch stretch'), ('hamstring_pnf_soleus', 'Hamstring PNF + soleus'),
 ('childs_pose_reach_right', 'Child’s pose reaching RIGHT'), ('right_pec_stretch', 'R-pec stretch')]] + [
 ('breathing_or_sauna', 'Breathing or sauna', ['5–15 min'] * 3)]
SPINE = 'Flat-back safe: no foam-roller thoracic extension, no right-side open-book cranking.'

def clean(versions):
    for v in versions:
        for e in v['exercises']:
            if e.get('deload_sets') is None: e.pop('deload_sets', None)
    return versions
LAUNCH_UP = dict(name='Upper push/pull (no legs)', short='Upper', focus='Tuesday', notes=[
    '2 WU = two warm-up sets; work up to the 8RM across the work sets. Chin-ups: 1 warm-up set, 1 max set, 1 back-off set.'],
  versions=[dict(label='Launch', start='2026-12-15', end='2026-12-15', exercises=[
    dict(name='Iso-lateral chest press', prescription='2 WU + 3 × 8, to an 8RM', sets=3, exercise_key='iso_lateral_chest_press'),
    dict(name='Iso-lateral chest-supported row', prescription='2 WU + 3 × 8, to an 8RM', sets=3, exercise_key='iso_lateral_chest_supported_row'),
    dict(name='Neutral-grip chin-up', prescription='1 WU + 1 max + 1 back-off', sets=2, exercise_key='neutral_grip_chin_up'),
    dict(name='1-arm cable face pull to ER', prescription='3 × 15 ea', sets=3, exercise_key='one_arm_face_pull_er')])])
routines = [dict(name='Spine primer', minutes=15, when='Every AM, before the main work (20 min on Saturday)', start='2026-12-15', end='2027-08-29', steps=[
  'Row or bike, 5 min easy', 'Wall thoracic flexion + left-rib breath, 2 × 5 breaths', 'LEFT-only open book, 1 × 8', 'Serratus wall slide, 2 × 8',
  'Dead hang, 2 × 25 s', '90/90 hips 6 ea + glute bridge 10 + band pull-apart 15',
  'Saturday adds 5 min: leg swings and A-marches, then a 12 min jog with 4 × 20 s strides'])]
# The primer runs on every training day, not on the Sunday rest day or before the plan.
for d in days:
    if d['items']: d['routines'] = [0] if D(d['date']).weekday() != 6 else []
workouts = {
 'A': dict(name='Strength A', short='Str A', focus='Monday · quad, push, pull', notes=[LIFT], versions=table(A)),
 'B': dict(name='Strength B', short='Str B', focus='Wednesday · hinge, row, incline', notes=[LIFT], versions=table(B)),
 'C': dict(name='Strength C', short='Str C', focus='Friday · unilateral, pull, arms, turf', notes=[LIFT], versions=table(C)),
 'LabA': dict(name='Spine lab A', short='Lab A', focus='Tuesday', notes=[SPINE], versions=clean(lab_table(LAB_A))),
 'LabB': dict(name='Spine lab B', short='Lab B', focus='Thursday', notes=[SPINE], versions=clean(lab_table(LAB_B))),
 'Flex': dict(name='Full flex', short='Flex', focus='Saturday', versions=clean(lab_table(FLEX))),
}

workouts['Up'] = LAUNCH_UP  # the one-day launch session goes last on the Plan tab

# ---- weeks, phases, notes ----
weeks = []
for n, kind, goal in W:
    w = dict(number=n, start=iso(wk_start(n)), goalLb=goal)
    if kind == 'D': w['down'] = True
    if kind == 'T': w['test'] = True
    weeks.append(w)

phases = [
 dict(name='Launch week', start='2026-12-14', end='2026-12-20',
      summary='Starts Tue, Dec 15: upper-only push/pull with the chest, row and chin-up tests after Monday’s heavy leg day, then a fresh 2k row Wednesday and spaced tests Thu and Sat.'),
 dict(name='Block 1 · Engine & cut base', start='2026-12-21', end='2027-03-14',
      summary='Baseline tests, iso-lateral full-body lifting (8–12 reps), threshold and incline VO2. Steady ~1.3 lb a week.'),
 dict(name='Block 2 · VO2max intensification', start='2027-03-15', end='2027-06-06',
      summary='Heavy full-body (4 × 6–8), erg 40/20s and run VO2max, 70-min Thursday Zone 2. Break 200 lb.'),
 dict(name='Block 3 · Final shred & maintain strength', start='2027-06-07', end='2027-08-29',
      summary='Maintain strength (4 × 4–7), fast 6 × 3 min runs, ~0.9 lb a week. Reverse diet weeks 34–36, final benchmarks Aug 23–29.'),
]

effort = [
 dict(term='Zone 2', meaning='65–75% of max heart rate, RPE 3–4/10, conversational.'),
 dict(term='Threshold', meaning='85–88% of max heart rate, RPE 7.5–8/10.'),
 dict(term='VO2', meaning='Use the session’s RPE, watt or pace target first: heart rate lags on short reps.'),
 dict(term='PM', meaning='Optional 45–60 min fat-loss or recovery session. The day counts as done without it.'),
]

CHANGE = ['Cut pace: under 0.7 lb a week (14-day average) → cut 150 kcal on high days or add 2k steps. Over 1.6 lb a week → add 150–200 kcal of carbs.',
 'Fatigue: lifts down 10% or more for 2 weeks, or resting HR up 7 bpm → drop the PM sessions for a week.',
 'Spine/pain: back, rib or right-shoulder pain up 2 points for 48 hours → cut sets by a third, shift cardio to bike or swim.',
 'Red flags: limb numbness or weakness, chest pain or fainting → stop and get seen.']
TESTS = ['Weight average: lb', 'Waist: in', 'Resting HR: bpm', 'Leg press 6RM: lb', 'Iso chest 8RM: lb', 'Hip thrust 6RM: lb',
         'Iso row 8RM: lb', 'Max chin-ups', '2k row: time', '1.5 mi: time / VO2 estimate']

def month(start, end, bullets): return dict(title='This month', start=start, end=end, bullets=bullets)
notes = [
 dict(title='When to change the plan', start='2026-12-14', end='2027-08-29', bullets=CHANGE),
 dict(title='Every day', bullets=['AM (90–120 min): the 15-min spine primer (20 min on Saturday), the main work, then Zone 2 or the spine lab.',
   'PM (45–60 min): optional fat-loss or recovery session.', 'Sunday: mandatory full rest; an easy walk is fine.']),
 dict(title='Set up this week', start='2026-12-14', end='2026-12-20', bullets=[
   'Book a 3D Schroth or SEAS PT evaluation (50° R-thoracic + flat back)', 'Schedule a baseline InBody scan at Life Time Brookfield (Sat, Dec 19)',
   'HR strap or watch for intervals; log daily weight and lifts in Durata']),
 month('2026-12-14', '2027-01-03', ['Tue, Dec 15 (start): upper-only push/pull with the iso chest and row 8RM and max chin-up tests, spine lab A (25 min) and a 20 min Zone 2 flush.',
   'Wed, Dec 16: fresh 2,000 m row test and spine lab B, no lifting. Thu: hip thrust 6RM. Fri: light legs. Sat: 1.5-mile run test + InBody. Leg press 6RM is logged fresh on Mon, Dec 21.',
   'Dec 21 (week 1): full Block 1 rhythm begins. Holiday weeks stay normal: shift a day if needed, don’t drop it.']),
 month('2027-01-04', '2027-01-31', ['Weeks 2–5: build consistency on 3 × 8 min threshold and 5 × 3 min incline VO2. Add weight when all sets hit the top of the range.',
   'Jan 25–31 (week 6): true deload + maintenance diet break. Expect the scale to hold flat around 214.6 lb.']),
 month('2027-02-01', '2027-02-28', ['Feb 1: threshold expands to 3 × 10 min; Saturday VO2 to 4 × 4 min.',
   'Four straight push weeks after the January deload. Mar 1: deload + diet break (week 11), then a fresh retest week (week 12).']),
 month('2027-03-01', '2027-03-31', ['Mar 1–7 (week 11): true deload + diet break.', 'Mar 8–14 (week 12, test): fresh retest week; log all benchmarks.',
   'Mar 15 (Block 2): calories step to 2,400 / 2,050; Tuesday switches to 40/20 s erg VO2max; main lifts move to 4 × 6–8.']),
 month('2027-04-01', '2027-04-30', ['Crossing below 200 lb by early May.', 'Apr 19–25 (week 18): deload + diet break.',
   'Then VO2max steps up to 3 × 8 × 40/20 s and 5 × 4 min runs.']),
 month('2027-05-01', '2027-05-31', ['Peak Block 2 VO2max: 3 × 8 × 40/20 s and 5 × 4 min runs.', 'May 24–30 (week 23): deload before the week 24 retests starting May 31.']),
 month('2027-06-01', '2027-06-30', ['May 31–Jun 6 (week 24, test): fresh retests.', 'Jun 7 (Block 3): final shred (~0.9 lb a week), peak strength 4 × 4–7, fast 6 × 3 min runs.',
   'Keep protein at 200 g and fat at 65 g or more.']),
 month('2027-07-01', '2027-07-31', ['Crossing below 190 lb.', 'Jul 12–18 (week 30): deload + maintenance diet break.', 'Protect sleep and hydration in the summer heat.']),
 month('2027-08-01', '2027-08-29', ['Aug 9–15 (week 34): reverse diet starts.', 'Aug 16–22 (week 35): deload.',
   'Aug 23–29 (week 36): final benchmarks. Target ~186–188 lb at ~10% body fat.',
   'Use the week 36 InBody, 2k row, 1.5-mile run and 6/8RM numbers to set the next block.']),
 dict(title='Food', bullets=['Pre-AM fuel on high days (Mon, Tue, Wed, Fri, Sat): 30–40 g fast carbs + 25 g whey, counted in the day’s total.',
   'Then a recovery bowl, an afternoon anchor meal and a big dinner.', 'Creatine 5 g, vitamin D3, omega-3 and electrolytes daily.',
   'PM sessions: eat the listed calories. The +200 kcal of carbs is only for 45+ min of moderate cardio (swim, spin or steep incline, RPE 4+): the scheduled 35 min swim and 30 min spin don’t reach it, so add it only if you stretch one to 45 min. Walks and sauna add nothing.',
   'Why 2,550 / 2,200: maintenance with the AM sessions alone is about 3,050 kcal at 220 lb, so the 2,450 average is a ~600 kcal daily deficit (~1.2 lb a week). Earlier 3,100–3,200 plans assumed lifting 7 days a week plus 5 PM sessions (~3,650).']),
]
notes.append(dict(title='Baseline test numbers · launch week', start='2026-12-14', end='2026-12-21', bullets=[
    'Weight average: lb', 'Waist: in', 'Resting HR: bpm', 'Iso chest 8RM (Tue): lb', 'Iso row 8RM (Tue): lb', 'Max chin-ups (Tue)',
    '2k row (Wed): time', 'Hip thrust 6RM (Thu): lb', '1.5 mi / VO2 (Sat): time', 'Leg press 6RM (Mon, Dec 21): lb']))
for n, kind, _ in W:
    if kind == 'T':
        s = wk_start(n)
        title = 'Final benchmark numbers · week 36' if n == 36 else f'Test week numbers · week {n}'
        bullets = TESTS if n != 36 else TESTS[:1] + ['Body fat %'] + TESTS[1:]
        notes.append(dict(title=title, start=iso(s), end=iso(s + dt.timedelta(days=6)), bullets=bullets))

# ---- meals: each day type's targets, built from the foods of the earlier menu ----
# Per portion: (kcal, protein, carbs, fat). Cooked weights for meat and starch.
F = {
 'whey': (120, 24, 3, 1.5), 'yogurt': (130, 23, 9, 0), 'blueberries': (80, 0.7, 19, 0.5), 'oats': (150, 5, 27, 3),
 'flax': (37, 1.3, 2, 3), 'walnuts': (185, 4.3, 4, 18.5), 'banana': (121, 1.5, 31, 0.4), 'honey': (64, 0, 17, 0),
 'chicken_oz': (47, 8.8, 0, 1.0), 'salmon_oz': (48, 7.7, 0, 1.6), 'sirloin_oz': (51, 8.5, 0, 1.9),
 'rice_cup': (205, 4.3, 45, 0.4), 'sweet_potato_oz': (25.6, 0.6, 5.9, 0), 'potato_oz': (26.6, 0.7, 6.0, 0),
 'veg': (110, 7.4, 22, 1.2), 'greens': (48, 3.9, 9.1, 0.4), 'oil_tbsp': (119, 0, 0, 13.5),
}
DINNERS = [('salmon', 'sweet_potato_oz', 'sweet potato'), ('chicken', 'rice_cup', 'rice'), ('salmon', 'sweet_potato_oz', 'sweet potato'),
           ('chicken', 'rice_cup', 'rice'), ('sirloin', 'potato_oz', 'potatoes'), ('salmon', 'sweet_potato_oz', 'sweet potato'),
           ('chicken', 'rice_cup', 'rice')]  # Mon..Sun, the earlier rotation: salmon Mon/Wed/Sat, steak Fri
DINNER_NAME = {'salmon': 'Dinner: salmon', 'chicken': 'Dinner: chicken burrito bowl', 'sirloin': 'Dinner: steak and potatoes'}
def total(parts):
    return [round(sum(F[k][i] * q for k, q in parts), 1) for i in range(4)]
def amt(x):
    whole, frac = int(x), x - int(x)
    f = {0: '', 0.25: '¼', 0.5: '½', 0.75: '¾'}[round(frac * 4) / 4]
    return (str(whole) if whole else '') + f or '0'
def day_meals(tkey, weekday):
    t = T[tkey]; hi = tkey.endswith('-hi')
    protein, starch, starch_word = DINNERS[weekday]
    anchor_oz, dinner_oz = (5, 7) if hi else (7, 8)
    fixed = ([('whey', 1), ('banana', 1)] if hi else []) + [('yogurt', 1), ('whey', 1), ('blueberries', 1), ('oats', 1), ('flax', 1),
             ('walnuts', 1), ('chicken_oz', anchor_oz), ('veg', 1), (f'{protein}_oz', dinner_oz), ('greens', 1)]
    k0, p0, c0, f0 = total(fixed)
    # Carbs: extra fruit and honey in the bowl on big-carb days, then rice at the anchor and the dinner starch, in half-cup steps.
    extra = []
    need = t['carbs'] - c0
    if need > 200: extra = [('banana', 1), ('honey', 1)]; need -= 48
    units = max(0.5, round(need / 45.5 * 2) / 2)
    # The dinner starch tops out at 2 cups rice (16 oz potato); the rest goes to the afternoon rice, up to 2.5 cups.
    dinner_units = min(2.0, max(0.5, round(units / 2 * 2) / 2))
    anchor_rice = min(2.5, max(0.5, units - dinner_units))
    starch_q = dinner_units if starch == 'rice_cup' else dinner_units * 8   # 8 oz potato ≈ 1 cup rice
    # Fat: olive oil to the target, in half-tablespoons, split across the anchor and dinner.
    pre_fat = total(fixed + extra + [('rice_cup', anchor_rice), (starch, starch_q)])[3]
    oil = max(0.5, round((t['fat'] - pre_fat) / 13.5 * 2) / 2)
    parts = fixed + extra + [('rice_cup', anchor_rice), (starch, starch_q), ('oil_tbsp', oil)]
    k, p, c, f = total(parts)
    # Carb-heavy days bring extra protein from the starch: trim the afternoon chicken to stay on target.
    trim = min(anchor_oz - 4, max(0, round((p - t['protein']) / F['chicken_oz'][1])))
    if trim:
        anchor_oz -= trim
        parts = [(('chicken_oz', anchor_oz) if (kk == 'chicken_oz' and q == anchor_oz + trim) else (kk, q)) for kk, q in parts]
        k, p, c, f = total(parts)
    target_kcal = t['protein'] * 4 + t['carbs'] * 4 + t['fat'] * 9
    assert abs(p - t['protein']) <= 12 and abs(c - t['carbs']) <= 20 and abs(f - t['fat']) <= 7 and abs(k - target_kcal) <= 110, (tkey, weekday, k, p, c, f, t)
    anchor_oil = 0.5 if oil > 0.5 else 0
    dinner_oil = oil - anchor_oil
    cups = lambda q: f'{amt(q)} cup' + ('' if q <= 1 else 's')
    starch_txt = f'{cups(starch_q)} rice' if starch == 'rice_cup' else f'{int(starch_q)} oz {starch_word}'
    meals = []
    if hi: meals.append(dict(name='Pre-AM fuel'))
    meals.append(dict(name='Recovery bowl', **({'add': '1 banana + 1 tbsp honey'} if extra else {})))
    meals.append(dict(name='Afternoon anchor', add=f'{anchor_oz} oz chicken · {cups(anchor_rice)} rice' + (f' · {amt(anchor_oil)} tbsp olive oil' if anchor_oil else '')))
    meals.append(dict(name=DINNER_NAME[protein], add=f'{dinner_oz} oz {"steak" if protein == "sirloin" else protein} · {starch_txt} · {amt(dinner_oil)} tbsp olive oil'))
    return meals, (round(k), round(p), round(c), round(f))
RECIPES = {
 'Pre-AM fuel': '1 scoop whey in water + 1 large banana, 20–30 min before the AM session: about 35 g fast carbs and 25 g protein, counted in the day’s total.',
 'Recovery bowl': 'Within an hour after the AM session: 1 cup plain nonfat Greek yogurt, 1 scoop whey, 1 cup frozen wild blueberries, ½ cup dry oats, 1 tbsp ground flaxseed, 1 oz walnuts.',
 'Afternoon anchor': 'Chicken breast (cooked weight) and rice, with 2 cups broccoli or peppers. The amounts change with the day.',
 'Dinner: salmon': 'Wild salmon (cooked weight) and baked sweet potato, with the greens: 3 cups spinach or arugula and 1 cup cherry tomatoes, olive oil and vinegar.',
 'Dinner: chicken burrito bowl': 'Chicken breast (cooked weight) and rice with salsa, with the greens: 3 cups spinach or arugula and 1 cup cherry tomatoes, olive oil and vinegar.',
 'Dinner: steak and potatoes': 'Top sirloin (cooked weight, trimmed) and baked potatoes, with the greens: 3 cups spinach or arugula and 1 cup cherry tomatoes, olive oil and vinegar.',
}
FOOD_NOTES = [
 'Four meals: pre-AM fuel (high days only), the recovery bowl after the AM session, an afternoon anchor and a big dinner. Each day’s portions hit that day’s calories and protein, carbs and fat.',
 'Weigh meat and starch cooked. Swap freely: chicken, salmon, steak or 93% lean turkey ounce for ounce; 1 cup rice = 8 oz potato or sweet potato.',
 'Keep salmon at least twice a week. Dinners rotate: salmon Mon, Wed, Sat · chicken burrito bowl Tue, Thu, Sun · steak Fri.',
 'Finish dinner 2–3 hours before bed. Creatine 5 g, vitamin D3, omega-3 and electrolytes daily.',
]
MEAL_CHECK = {}
for d in days:
    if 'target' in d:
        d['meals'], MEAL_CHECK[(d['target'], D(d['date']).weekday())] = day_meals(d['target'], D(d['date']).weekday())

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'clean-sheet-36wk-2027', 'name': '36-Week Clean-Sheet',
 'description': 'Launch week from Tue, Dec 15, 2026, then 36 weeks, Mon, Dec 21 to Sun, Aug 29, 2027, at Life Time Brookfield. Three blocks: engine & cut base, VO2max intensification, final shred & maintain strength.',
 'start': '2026-12-14', 'end': '2027-08-29',
 'phases': phases, 'weeks': weeks, 'targets': T, 'workouts': workouts, 'routines': routines,
 'effort': effort, 'notes': notes, 'days': days,
 'food': dict(recipes=RECIPES, notes=FOOD_NOTES),
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
