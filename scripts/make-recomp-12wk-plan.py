"""
Writes src/plans/recomp-12wk.json from the 12-Week Body Recomposition, Strength & VO2max Plan (PDF, 5 pages).
The PDF leaves the start date blank; it starts Mon, Dec 21, 2026 and runs 12 weeks to Sun, Mar 14, 2027.
Run: python3 -I scripts/make-recomp-12wk-plan.py src/plans/recomp-12wk.json
"""
import json, datetime as dt, sys

D = dt.date.fromisoformat
iso = lambda d: d.isoformat()
START = D('2026-12-21')
WEEKS = 12
DELOADS = {5, 10}
def wk_start(n): return START + dt.timedelta(weeks=n - 1)
END = wk_start(WEEKS) + dt.timedelta(days=6)

# ---- workouts (section 3): one version for all 12 weeks; RPE, rest and cue in each exercise's note ----
def ex(key, name, rx, rpe, rest, cue, ss=None):
    first = rx.split(' ')[0]
    sets = int(first)
    e = dict(name=f'{ss} · {name}' if ss else name, prescription=rx, sets=sets, exercise_key=key,
             deload_sets=max(1, round(sets * 0.55)), note=f'RPE {rpe} · rest {rest}. {cue}')
    if ss: e['superset_group'] = ss
    return e
def workout(name, short, focus, exercises):
    return dict(name=name, short=short, focus=focus, notes=[DOUBLE_PROGRESSION, DELOAD_NOTE],
                versions=[dict(label='Weeks 1–12', start=iso(START), end=iso(END), exercises=exercises)])
DOUBLE_PROGRESSION = ('Double progression: once every set hits the top of the rep range at the target RPE, add 2.5–5 lb (upper) '
                      'or 5–10 lb (lower) the next week.')
DELOAD_NOTE = 'Deload weeks 5 and 10: cut working sets by 40–50% and keep effort at RPE 6–7.'
workouts = {
 'UA': workout('Upper Body A', 'Up A', 'Monday · strength focus', [
   ex('incline_db_press', 'Incline dumbbell press (30°)', '4 × 6–8', '8', '2.5 min', 'Plant feet firmly; keep ribcage stacked, no excessive lumbar arch.'),
   ex('chest_supported_row', 'Chest-supported T-bar or machine row', '4 × 6–8', '8–8.5', '2.5 min', 'Eliminates lower-back fatigue; pause 1 s at full scapular retraction.'),
   ex('pull_up_or_lat_pulldown', 'Weighted pull-ups or neutral-grip lat pulldown', '3 × 8–10', '8', '2 min', 'Full stretch at top for gentle spinal decompression; control the descent.'),
   ex('seated_db_shoulder_press', 'Seated dumbbell shoulder press (high incline)', '3 × 8–10', '8', '2 min', 'Bench at 75–80°; keep back flush against the pad throughout.'),
   ex('cable_face_pull', 'Cable face pulls', '3 × 12–15', '8.5', '90 s', 'Pull to forehead level with external rotation; posture reinforcement.'),
   ex('ez_bar_curl', 'EZ-bar curl', '3 × 10–12', '9', '90 s', 'Brace core; avoid swinging the torso.', 'SS-1'),
   ex('rope_triceps_pushdown', 'Rope triceps pushdown', '3 × 10–12', '9', '90 s', 'Superset with the curl.', 'SS-1'),
 ]),
 'LA': workout('Lower Body A', 'Low A', 'Tuesday · quad & glute focus', [
   ex('belt_or_hack_squat', 'Belt squat or hack squat', '4 × 6–8', '8', '3 min', 'Heavy quad loading without axial spinal compression. Full controlled depth.'),
   ex('bulgarian_split_squat', 'Bulgarian split squat (DB or Smith)', '3 × 8–10 / leg', '8', '2 min', 'Corrects side-to-side imbalances; slight forward torso lean for glutes.'),
   ex('seated_leg_curl', 'Seated leg curl', '3 × 10–12', '8.5', '90 s', 'Lock the thigh pad down firmly; 2-second eccentric on every rep.'),
   ex('leg_extension', 'Leg extension', '3 × 12–15', '9', '90 s', 'Pause 1 s at full lockout; control the lowering.'),
   ex('calf_raise', 'Standing or seated calf raise', '4 × 10–15', '9', '75 s', '2-second pause in the bottom stretch to eliminate Achilles bounce.'),
   ex('cable_pallof_press', 'Cable Pallof press', '3 × 10 / side', '8', '60 s', 'Anti-rotation core stability; hold 2 s at full arm extension.'),
 ]),
 'UB': workout('Upper Body B', 'Up B', 'Thursday · hypertrophy focus', [
   ex('machine_chest_press', 'Machine chest press or flat DB press', '4 × 8–10', '8.5', '2 min', 'Smooth tempo; keep shoulder blades retracted against the pad.'),
   ex('single_arm_cable_row', 'Single-arm cable row (seated or half-kneeling)', '4 × 10–12 / side', '8.5', '90 s', 'Addresses left/right thoracic asymmetry; resist torso twisting.'),
   ex('cable_fly', 'Cable flye or pec deck', '3 × 12–15', '9', '90 s', 'Deep controlled stretch across the chest; zero shoulder rolling.'),
   ex('single_arm_lat_pulldown', 'Single-arm lat pulldown (cable)', '3 × 10–12 / side', '8.5', '90 s', 'Drive the elbow toward the hip; keep the torso upright and braced.'),
   ex('cable_lateral_raise', 'Cable lateral raise', '4 × 12–15', '9', '75 s', 'Set the pulley at wrist height; lead with the elbows, avoid shrugging.'),
   ex('incline_db_curl', 'Incline DB curl', '3 × 10–12', '9', '90 s', 'Keep upper arms locked in position.', 'SS-1'),
   ex('overhead_cable_triceps_ext', 'Overhead cable triceps extension', '3 × 10–12', '9', '90 s', 'Superset with the curl; keep upper arms locked in position.', 'SS-1'),
 ]),
 'LB': workout('Lower Body B', 'Low B', 'Friday · posterior chain & hinge focus', [
   ex('trap_bar_deadlift', 'Trap bar deadlift (high handles)', '4 × 5–6', '7.5–8', '3 min', 'Neutral grip keeps the load centered over the hips, reducing spinal shear.'),
   ex('back_extension_45', '45° back extension (glute/hamstring bias)', '3 × 10–12', '8', '2 min', 'Stop at neutral spine (do not hyperextend); squeeze glutes at the top.'),
   ex('leg_press', 'Leg press (high & wide foot placement)', '3 × 10–12', '8.5', '2 min', 'Keep lower back and tailbone pressed firmly into the seat pad.'),
   ex('lying_leg_curl', 'Lying leg curl', '3 × 10–12', '8.5', '90 s', 'Press hips into the bench; prevent the lower back from arching during the curl.'),
   ex('hip_abduction', 'Hip abduction machine or cable kickback', '3 × 12–15', '8.5', '75 s', 'Builds glute medius strength for pelvic stability.'),
   ex('hanging_knee_raise', 'Hanging knee raise or captain’s chair', '3 × 10–15', '8.5', '75 s', 'Decompresses the spine while training the anterior core; curl the pelvis smoothly.'),
 ]),
}

# ---- conditioning (section 4) and the 12-week roadmap (section 6) ----
def vo2(n):
    if n in DELOADS: return dict(type='other', title='Z2 easy (replaces intervals)', minutes=30, note='Deload: 30 min easy Zone 2, 60–70% HRmax.')
    reps = '4 × 3 min' if n <= 4 else '4 × 4 min' if n <= 9 else '5 × 4 min'
    return dict(type='other', title='VO2 intervals', detail=reps, minutes=45 if n <= 4 else 50,
                note='10 min warm-up, then 3 min easy active recovery between reps, 10 min cool-down. 85–95% HRmax, RPE 8.5–9 '
                     '(breathing heavy, unable to speak in sentences). Bike, rower, incline treadmill or elliptical.'
                     + (' Weeks 11–12: 5 × 4 min, or 4 × 4 min at higher average wattage or pace.' if n >= 11 else ''))
def sat_z2(n):
    m = 30 if n == 10 else 45 if n <= 5 else 50 if n <= 7 else 55 if n <= 9 else 60
    return dict(type='other', title='Z2 aerobic base', minutes=m,
                note='Continuous steady state on bike, incline treadmill or rower. 65–75% HRmax: nasal breathing or full-sentence conversational pace.')
def pm_z2(where): return dict(type='other', title=f'PM: Zone 2 ({where})', detail='30–40 min easy flush', optional=True,
                              note='60–70% HRmax, conversational, zero leg burn. Add these on high-energy weeks to widen the deficit.')
def pm_mobility(): return dict(type='mobility', title='PM: light mobility', optional=True)
def lift(key, title, n):
    it = dict(type='strength', title=title, workout=key)
    if n in DELOADS: it['detail'] = 'deload: cut sets by ' + ('40–50%' if n == 5 else '50%') + ', RPE 6–7'
    return it

days = []
for n in range(1, WEEKS + 1):
    mon = wk_start(n)
    dl = n in DELOADS
    week = [
        ([lift('UA', 'Upper Body A', n)] + ([] if dl else [pm_z2('incline walk or bike')]), None),
        ([lift('LA', 'Lower Body A', n)] + ([] if dl else [pm_mobility()]), None),
        ([vo2(n), dict(type='mobility', title='Core & mobility')], None),
        ([lift('UB', 'Upper Body B', n)] + ([] if dl else [pm_z2('rower, bike or walk')]), None),
        ([lift('LB', 'Lower Body B', n)] + ([] if dl else [pm_mobility()]), None),
        ([sat_z2(n), dict(type='strength', title='Weak-point arms & delts', optional=True)], None),
        ([dict(type='other', title='Steps', detail='8,000–10,000, easy')], 'Full rest & recovery'),
    ]
    for i, (items, label) in enumerate(week):
        d = dict(date=iso(mon + dt.timedelta(days=i)), items=items, target='day')
        # The warm-up runs before every AM strength or conditioning session (Mon–Sat), not on Sunday.
        d['routines'] = [0] if i < 6 else []
        if label: d['label'] = label
        days.append(d)

weeks = []
for n in range(1, WEEKS + 1):
    w = dict(number=n, start=iso(wk_start(n)))
    if n in DELOADS: w['down'] = True
    weeks.append(w)

def wk_range(a, b): return iso(wk_start(a)), iso(wk_start(b) + dt.timedelta(days=6))
phases = [
 dict(name='Mesocycle 1 · Foundation', start=wk_range(1, 4)[0], end=wk_range(1, 4)[1],
      summary='Establish clean spine-friendly technique; start at RPE 7.5 and build to RPE 8.5 by week 4. 4 × 3 min VO2max intervals; 45 min Saturday Zone 2.'),
 dict(name='Deload 1', start=wk_range(5, 5)[0], end=wk_range(5, 5)[1],
      summary='Cut working sets by 40–50% and cap effort at RPE 6–7; keep weights moderate. Wednesday intervals become 30 min easy Zone 2.'),
 dict(name='Mesocycle 2 · Intensification', start=wk_range(6, 9)[0], end=wk_range(6, 9)[1],
      summary='Push progressive overload on primary lifts; add 1 set to lagging muscle groups if recovering well. Full 4 × 4 min intervals; 50–55 min Saturday Zone 2.'),
 dict(name='Deload 2', start=wk_range(10, 10)[0], end=wk_range(10, 10)[1],
      summary='Cut working sets by 50% (RPE 6–7); prioritize sleep, spine mobility and hydration. 30 min easy Zone 2 only, no intervals.'),
 dict(name='Mesocycle 3 · Peak & consolidate', start=wk_range(11, 12)[0], end=wk_range(11, 12)[1],
      summary='Set 12-week rep/load PRs on primary movements with strict form. Test peak 4 × 4 or 5 × 4 min VO2max output; 60 min Zone 2 base.'),
]

routines = [dict(name='Scoliosis & spine warm-up', minutes=12, when='Before every AM strength or conditioning session',
                 start=iso(START), end=iso(END), steps=[
  '90/90 positional breathing, 6–8 slow breaths: feet on wall or bench, knees at 90°. Inhale through the nose expanding the back ribs; full slow exhale to set the ribs down.',
  'Cat-cow (segmental), 8–10 reps: slow, pain-free thoracic and lumbar flexion and extension; don’t force end-range lumbar extension.',
  'Dead bug (slow tempo), 2 × 6 / side: press the lower back gently into the floor; extend opposite arm and leg with a 3-second exhale, zero pelvic tilt.',
  'Side plank (knees or feet), 2 × 25–30 s / side: stack shoulders and hips cleanly; even breathing.',
  'Bird-dog (pause at top), 2 × 6 / side: reach the heel back rather than up; hold 2 s at full extension with level hips and neutral neck.',
  'Band pull-aparts and glute bridge, 2 × 12 each: prime upper-back posture and glute engagement before the first compound lift.'])]

effort = [
 dict(term='RPE', meaning='Rate of perceived exertion, 1–10. RPE 8 = hard, with a couple of reps left; RPE 9 = one rep left.'),
 dict(term='VO2max intervals', meaning='85–95% HRmax, RPE 8.5–9: breathing heavy, unable to speak in sentences.'),
 dict(term='Zone 2', meaning='65–75% HRmax (Saturday) or 60–70% (PM): nasal breathing or full-sentence conversation.'),
 dict(term='PM', meaning='Optional. The day counts as done without it.'),
]

notes = [
 dict(title='Core execution rule', bullets=['Every AM training session begins with the 10–12 minute scoliosis & spine warm-up.',
   'Never rush the setup or load a movement if you feel asymmetrical pinching or sharp spinal discomfort; substitute a supported machine or cable variation.']),
 dict(title='Conditioning', bullets=['Polarized: one high-intensity VO2max session a week (Wednesday) plus low-intensity Zone 2 (Saturday AM and optional Mon/Thu PM).',
   'Use low-impact modes (stationary bike, rowing erg, incline treadmill walk or elliptical) to protect the spine and joints.',
   'VO2max: weeks 1–4 4 × 3 min, weeks 6–9 4 × 4 min, weeks 11–12 5 × 4 min or higher average wattage or pace.',
   'Saturday Zone 2: 45 min in week 1, adding 5 min every 2–3 weeks up to 60 min while keeping heart rate steady.']),
 dict(title='Recomposition check-in', bullets=['Weigh yourself 3–4 mornings a week and track the weekly average alongside waist measurements and gym performance.',
   'If the average weight is unchanged for 2–3 weeks and the waist isn’t shrinking, trim 150–200 kcal a day from fats or carbs while keeping protein at 200 g.']),
 dict(title='Hydration & electrolytes', bullets=['3.5–4.5 liters of water a day, with added sodium/electrolytes around AM training and VO2max sessions.']),
]

T = {'day': dict(label='Every day', protein=200, notes=[
  'A modest deficit, typically 200–400 kcal below maintenance. The plan doesn’t set a calorie number.',
  'Protein 200 g a day across two anchor meals (95–105 g each).'])}
MEALS = [dict(name='Pre-AM training (optional)'), dict(name='Meal 1: post-training anchor', add='95–105 g protein'),
         dict(name='Meal 2: evening anchor', add='95–105 g protein')]
for d in days: d['meals'] = MEALS
FOOD = dict(recipes={
 'Pre-AM training (optional)': 'Fasted, or 20–30 g protein. Water + 500–1,000 mg sodium + black coffee or caffeine. If energy dips on heavy lower or VO2max days, add 25–30 g quick carbs (e.g. a banana) before the session.',
 'Meal 1: post-training anchor': 'Late morning or midday. Center it on lean whole-food protein (e.g. 10–12 oz chicken breast, lean beef, turkey or fish, or 8 oz meat + 1 scoop whey or Greek yogurt). Pair it with most of the day’s carbs (rice, potatoes, oats, fruit) to refill glycogen and fuel recovery.',
 'Meal 2: evening anchor': 'Dinner. A second high-protein anchor (lean meat, eggs or egg whites, fish, or cottage cheese/casein) + high-volume fibrous vegetables + healthy fats (olive oil, avocado, nuts) for satiety and hormone support.',
}, notes=['Two-meal structure, 200 g protein: it simplifies adherence, controls appetite and maximizes muscle protein synthesis around the AM training window.'])

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'recomp-strength-vo2-12wk-2027', 'name': '12-Week Recomp, Strength & VO2max',
 'description': '12 weeks, Mon, Dec 21, 2026 to Sun, Mar 14, 2027. Upper/lower strength 4 days, one VO2max session, Saturday Zone 2, '
                'optional PM Zone 2. Deloads weeks 5 and 10. 200 g protein, two meals.',
 'start': iso(START), 'end': iso(END),
 'phases': phases, 'weeks': weeks, 'targets': T, 'workouts': workouts, 'routines': routines,
 'effort': effort, 'notes': notes, 'days': days, 'food': FOOD,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print(len(days), 'days', days[0]['date'], days[-1]['date'])
