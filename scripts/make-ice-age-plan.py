"""
Writes src/plans/ice-age-50k.json from the printed Ice Age 50K calendar, transcribed below week by week.
Run: python3 scripts/make-ice-age-plan.py src/plans/ice-age-50k.json
"""
import json, datetime as dt, sys
D = lambda s: dt.date.fromisoformat(s)
iso = lambda d: d.isoformat()

# ---- daily targets (from the calendar fronts) ----
T = {
 'p1-rest':  dict(label='Rest day', kcal=2300, protein=200, carbs=195, fat=80),
 'p1-train': dict(label='Training day', kcal=2700, protein=200, carbs=295, fat=80),
 'p1-long':  dict(label='Long-run day', kcal=3100, protein=200, carbs=385, fat=85),
 'p2-rest':  dict(label='Rest day', kcal=2700, protein=200, carbs=285, fat=85),
 'p2-train': dict(label='Training day', kcal=3000, protein=200, carbs=350, fat=90),
 'p2-long':  dict(label='Long-run day', kcal=3500, protein=200, carbs=460, fat=95),
 'p3-rest':  dict(label='Rest day', kcal=3000, protein=190, carbs=345, fat=95),
 'p3-train': dict(label='Training day', kcal=3300, protein=190, carbs=420, fat=95),
 'p3-long':  dict(label='Long-run day', kcal=3700, protein=190, carbs=510, fat=100),
 'pk-rest':  dict(label='Rest day', kcal=3200, protein=190, carbs=385, fat=100),
 'pk-train': dict(label='Training day', kcal=3550, protein=190, carbs=470, fat=100),
 'pk-long':  dict(label='Long-run day', kcal=4000, protein=180, carbs=595, fat=100),
 'tp-rest':  dict(label='Rest day', kcal=3000, protein=190, carbs=345, fat=95),
 'tp-train': dict(label='Training day', kcal=3300, protein=190, carbs=420, fat=95),
 'carb-load': dict(label='Carb load', protein=150, carbs='720–810', fat=60),
 'race':     dict(label='Race fuel', note='50 g carbs / hr'),
}

def period(d):
    if d <= D('2027-01-10'): return 'p1'
    if d <= D('2027-03-07'): return 'p2'
    if d <= D('2027-03-28'): return 'p3'
    if d <= D('2027-04-18'): return 'pk'
    return 'tp'

# ---- items ----
def BIG(m=None, light=False): return dict(type='strength', title='Big lifts', workout='Big', **({'minutes': m} if m else {}), **({'detail': 'light, 80% of usual weights'} if light else {}))
def SM(m): return dict(type='strength', title='Small muscles', workout='Small', minutes=m)
def ATH(m): return dict(type='strength', title='Athleticism', workout='Athl', minutes=m)
def ATH_NJ(m): return dict(type='strength', title='Athleticism, no jumps', workout='AthlNJ', minutes=m)
def easy(mi, strides=False): return dict(type='run', title='Easy run', miles=mi, **({'detail': '+ strides'} if strides else {}))
def run(mi, strides=False): return dict(type='run', title='Run', miles=mi, **({'detail': '+ strides'} if strides else {}))
def hills(mi, reps): return dict(type='run', title='Hills', miles=mi, detail=reps)
def steady(mi, reps): return dict(type='run', title='Steady run', miles=mi, detail=reps)
def long(mi, hm, fuel=None):
    h, m = hm.split(':')
    return dict(type='run', title='Long run', miles=mi, minutes=int(h)*60+int(m), **({'fuel': f'{fuel} g carbs/hr'} if fuel else {}))
def bike(m): return dict(type='bike', title='Bike/incline', minutes=m)
def hike(m): return dict(type='hike', title='Hike', minutes=m)

def sco(): return dict(type='strength', title='Scoliosis work', workout='Scol', minutes=30)
def fri(m): return [bike(m), sco()]

# Each week, Tuesday to Sunday (Monday is the one rest day). Friday is low impact: bike or incline walk, then scoliosis
# work. Lifting: big lifts Tuesday, small muscles Wednesday, athleticism Thursday.
W = [
 # wk, [Tue, Wed, Thu, Fri, Sat (long run), Sun]
 (1, [[BIG(50), easy(3)], [SM(25), easy(2)], [ATH(35), run(3, True)], fri(45), [long(5, '1:00')], [hike(75)]]),
 (2, [[BIG(50), easy(3)], [SM(25), easy(3)], [ATH(35), run(3, True)], fri(45), [long(6, '1:12')], [hike(90)]]),
 (3, [[BIG(50), easy(4)], [SM(25), easy(3)], [ATH(35), run(3, True)], fri(60), [long(7, '1:24')], [hike(90)]]),
 (4, [[BIG(50), easy(3)], [SM(25), easy(2)], [ATH(35), run(2, True)], fri(45), [long(5, '1:00')], [hike(60)]]),
 (5, [[BIG(50), easy(4)], [SM(25), easy(3)], [ATH(35), run(4, True)], fri(60), [long(8, '1:36', 30)], [hike(90)]]),
 (6, [[BIG(50), easy(4)], [SM(25), easy(4)], [ATH(35), run(4, True)], fri(60), [long(9, '1:48', 30)], [hike(90)]]),
 (7, [[hills(5, '6×60 s'), BIG(45)], [easy(5), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(10, '2:00', 30)], [hike(90)]]),
 (8, [[hills(6, '7×60 s'), BIG(45)], [easy(5), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(11, '2:12', 30)], [hike(90)]]),
 (9, [[hills(6, '8×75 s'), BIG(45)], [easy(6), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(12, '2:24', 30)], [hike(90)]]),
 (10, [[hills(6, '6×60 s'), BIG(45)], [bike(45), SM(25)], [easy(4, True), ATH(35)], fri(45), [long(9, '1:48', 30)], [hike(60)]]),
 (11, [[hills(6, '8×90 s'), BIG(45)], [easy(6), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(13, '2:36', 40)], [easy(3), hike(60)]]),
 (12, [[hills(7, '9×90 s'), BIG(45)], [easy(6), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(14, '2:48', 40)], [easy(4), hike(60)]]),
 (13, [[hills(7, '10×90 s'), BIG(45)], [easy(6), SM(25)], [easy(4, True), ATH(35)], fri(60), [long(15, '3:00', 40)], [easy(5), hike(60)]]),
 (14, [[hills(6, '6×75 s'), BIG(45)], [bike(45), SM(25)], [easy(4, True), ATH(35)], fri(45), [long(11, '2:12', 40)], [easy(4), hike(60)]]),
 (15, [[steady(7, '2×10 min'), BIG(35)], [easy(6), SM(25)], [easy(3), ATH(30)], fri(45), [long(18, '3:36', 50)], [easy(6)]]),
 (16, [[hills(7, '8×90 s'), BIG(35)], [easy(6), SM(25)], [easy(3), ATH(30)], fri(45), [long(20, '4:00', 50)], [easy(6)]]),
 (17, [[steady(8, '2×15 min'), BIG(35)], [easy(6), SM(25)], [easy(3), ATH(30)], fri(45), [long(20, '4:00', 50)], [easy(8)]]),
 (18, [[hills(6, '6×60 s'), BIG(35)], [bike(45), SM(25)], [easy(4), ATH(30)], fri(30), [long(13, '2:36', 50)], [easy(4)]]),
 (19, [[steady(8, '3×12 min'), BIG(35)], [easy(6), SM(25)], [easy(3), ATH(30)], fri(45), [long(22, '4:24', 50)], [easy(8)]]),
 (20, [[hills(8, '8×90 s'), BIG(35)], [easy(6), SM(25)], [ATH_NJ(25)], fri(45), [long(24, '4:48', 50)], [easy(6)]]),
 (21, [[easy(6, True), BIG(light=True)], [easy(5)], [easy(3)], fri(30), [long(14, '2:48', 50)], [easy(4)]]),
 (22, [[easy(5, True), BIG(light=True)], [easy(4)], [easy(3)], fri(30), [long(8, '1:36', 30)], [hike(45)]]),
]
WEEKS = [  # number, miles, long, goal lb
 (1,13,'5 mi',215.5),(2,15,'6 mi',214.5),(3,17,'7 mi',213),(4,12,'5 mi',211.5),(5,19,'8 mi',210),(6,21,'9 mi',208.5),
 (7,24,'10 mi',207.5),(8,26,'11 mi',206.5),(9,28,'12 mi',205.5),(10,19,'9 mi',204.5),(11,32,'13 mi',203.5),(12,35,'14 mi',202.5),
 (13,37,'15 mi',201.5),(14,25,'11 mi',200.5),(15,40,'18 mi',200),(16,42,'20 mi',199.5),(17,45,'20 mi',199),(18,27,'13 mi',199),
 (19,47,'22 mi',199),(20,44,'24 mi',199),(21,32,'14 mi',199),(22,20,'8 mi',199),(23,40,'Race',199),
]
DOWN = {4, 10, 14, 18}
start = D('2026-11-30')
days = []
def target_for(d, items):
    p = period(d)
    if not items: return f'{p}-rest'
    if p == 'tp': return 'tp-train'
    if any(i.get('title') == 'Long run' for i in items): return f'{p}-long'
    # Sundays in the peak blocks are long days too (back-to-back weekends).
    if d.weekday() == 6 and p in ('p3', 'pk'): return f'{p}-long'
    return f'{p}-train'

for wk, (tue, wed, thu, fr, sat, sun) in W:
    mon = start + dt.timedelta(weeks=wk - 1)
    plan = {0: [], 1: tue, 2: wed, 3: thu, 4: fr, 5: sat, 6: sun}
    for i in range(7):
        d = mon + dt.timedelta(days=i)
        items = plan[i]
        day = dict(date=iso(d), target=target_for(d, items), items=items)
        days.append(day)

# Week 23: race week (May 3–9)
race = [
 ('2027-05-03', [], 'tp-rest', 'Race week'),
 ('2027-05-04', [easy(4, True)], 'tp-rest', None),
 ('2027-05-05', [easy(3)], 'tp-rest', None),
 ('2027-05-06', [easy(2)], 'carb-load', None),
 ('2027-05-07', [], 'carb-load', 'Rest or a 15-minute shakeout'),
 ('2027-05-08', [dict(type='race', title='Ice Age Trail 50K', miles=31, detail='La Grange', fuel='50 g carbs/hr')], 'race', 'Race day'),
 ('2027-05-09', [], None, 'Recover: walk, eat and sleep. No running this week.'),
]
for date, items, tgt, label in race:
    day = dict(date=date, items=items)
    if tgt: day['target'] = tgt
    if label: day['label'] = label
    days.append(day)

# ---- strength workouts (from the backs) ----
def ex(name, rx, sets): return dict(name=name, prescription=rx, sets=sets)
BIG_p1 = [ex('Trap-bar deadlift', '4 × 5', 4), ex('Rear-foot split squat', '3 × 8 ea', 3), ex('Hip thrust', '3 × 8', 3), ex('Chest-supported row', '4 × 8', 4),
          ex('Incline dumbbell press', '3 × 8', 3), ex('Landmine press, kneeling', '3 × 8 ea', 3), ex('Lat pulldown', '3 × 10', 3)]
BIG_p2 = [ex('Trap-bar deadlift', '4 × 4–5', 4), ex('Rear-foot split squat', '3 × 6 ea', 3), ex('Hip thrust', '3 × 8', 3), ex('Chest-supported row', '3 × 8', 3),
          ex('Incline dumbbell press', '3 × 8', 3), ex('Landmine press, kneeling', '3 × 8 ea', 3), ex('Lat pulldown', '3 × 8', 3)]
BIG_p3 = [ex('Trap-bar deadlift', '2 × 4–5', 2), ex('Rear-foot split squat', '2 × 6 ea', 2), ex('Hip thrust', '2 × 8', 2), ex('Chest-supported row', '2 × 8', 2),
          ex('Incline dumbbell press', '2 × 8', 2), ex('Landmine press, kneeling', '2 × 8 ea', 2), ex('Lat pulldown', '2 × 8', 2)]
BIG_tp = [ex('Trap-bar deadlift', '2 × 5', 2), ex('Rear-foot split squat', '2 × 6 ea', 2), ex('Chest-supported row', '2 × 8', 2), ex('Incline dumbbell press', '2 × 8', 2)]
def SM_list(n):
    return [ex('Glute med raise, down and back', f'{n} × 15 ea', n), ex('External rotation, band', f'{n} × 15 ea', n), ex('Face pull', f'{n} × 15', n),
            ex('Seated calf raise', f'{n} × 15', n), ex('Tibialis raise', '2 × 20', 2), ex('Copenhagen plank, 20 s', '2 ea', 2),
            ex('Short-foot + toe yoga', '2 × 10', 2), ex('Neck: chin tuck, 4-way hold', '2 rounds', 2), ex('Optional: curl + rope pushdown', '2 × 12–15', 2)]
ATH_p1 = [ex('Pogo hops', '2 × 15', 2), ex('Snap-down to stick', '3 × 5', 3), ex('Lateral bound, stick', '2 × 5 ea', 2), ex('Balance reach, 3 ways', '2 × 5 ea', 2),
          ex('Single-leg RDL', '3 × 8 ea', 3), ex('Lateral step-down', '3 × 10 ea', 3), ex('Hamstring curl', '3 × 6–8 slider', 3), ex('Single-leg calf raise', '3 × 12 ea', 3)]
ATH_p2 = [ex('Pogo hops', '3 × 20', 3), ex('Snap-down to stick', '2 × 5', 2), ex('Lateral bound, stick', '3 × 5 ea', 3), ex('Low box jump', '3 × 5', 3),
          ex('Balance reach, 3 ways', '2 × 5 ea', 2), ex('Single-leg RDL', '3 × 8 ea', 3), ex('Lateral step-down', '3 × 10 ea', 3), ex('Hamstring curl', '3 × 6–8 Nordic', 3),
          ex('Single-leg calf raise', '3 × 12 ea', 3)]
ATH_p3 = [ex('Pogo hops', '2 × 20', 2), ex('Snap-down to stick', '2 × 5', 2), ex('Lateral bound, stick', '2 × 5 ea', 2), ex('Low box jump', '2 × 5', 2),
          ex('Balance reach, 3 ways', '2 × 5 ea', 2), ex('Single-leg RDL', '2 × 8 ea', 2), ex('Lateral step-down', '2 × 10 ea', 2), ex('Hamstring curl', '2 × 6–8 Nordic', 2),
          ex('Single-leg calf raise', '2 × 12 ea', 2)]
# "No jumps" (Apr 15): Phase 3 without the jumps (pogo hops, lateral bounds, box jumps).
ATH_nj = [e for e in ATH_p3 if e['name'] not in ('Pogo hops', 'Lateral bound, stick', 'Low box jump')]
def SCO_list(n):
    return [ex('Side-lying rib breathing', '2 × 10', 2), ex('One-arm cable row, kneeling', f'{n} × 10 ea', n), ex('Pallof press', f'{n} × 10 ea', n),
            ex('Side plank, 30 s', f'{n} ea', n), ex('Bird-dog, 5 s hold', '2 × 8 ea', 2), ex('Dead bug', f'{n} × 8 ea', n), ex('Suitcase carry, 40 yd', f'{n} ea', n),
            ex('Dead hang', '3 × 20–30 s', 3)]
SET_NOTE = 'ea = each side. Stop big lifts 2–3 reps short of failure. Weaker side first, match reps. Rest fully between jump sets.'
workouts = {
 'Big': dict(name='Big lifts', short='Big', focus='Tuesday · heavy', notes=[SET_NOTE], versions=[
    dict(label='Phase 1', start='2026-11-30', end='2027-01-10', exercises=BIG_p1),
    dict(label='Phase 2', start='2027-01-11', end='2027-03-07', exercises=BIG_p2),
    dict(label='Phase 3', start='2027-03-08', end='2027-04-18', exercises=BIG_p3),
    dict(label='Taper', start='2027-04-19', end='2027-05-09', note='Light: 80% of your usual weights.', exercises=BIG_tp)]),
 'Small': dict(name='Small muscles', short='Small', focus='Wednesday · light', notes=[SET_NOTE], versions=[
    dict(label='Phase 1–2', start='2026-11-30', end='2027-03-07', exercises=SM_list(3)),
    dict(label='Phase 3', start='2027-03-08', end='2027-04-18', exercises=SM_list(2))]),
 'Athl': dict(name='Athleticism', short='Athl', focus='Thursday · jumps first', notes=[SET_NOTE, 'Thursday adds low box jumps and more pogo hops from Phase 2, if your back allows.'], versions=[
    dict(label='Phase 1', start='2026-11-30', end='2027-01-10', exercises=ATH_p1),
    dict(label='Phase 2', start='2027-01-11', end='2027-03-07', exercises=ATH_p2),
    dict(label='Phase 3', start='2027-03-08', end='2027-04-18', exercises=ATH_p3)]),
 'AthlNJ': dict(name='Athleticism, no jumps', short='Athl', focus='Thursday, Apr 15', notes=[SET_NOTE], versions=[
    dict(label='Phase 3, no jumps', start='2027-04-12', end='2027-04-18', exercises=ATH_nj)]),
 'Scol': dict(name='Scoliosis work', short='Scol', focus='Friday · until the PT plan', notes=[SET_NOTE], versions=[
    dict(label='Phase 1–2', start='2026-11-30', end='2027-03-07', exercises=SCO_list(3)),
    dict(label='Phase 3 and taper', start='2027-03-08', end='2027-05-09', exercises=SCO_list(2))]),
}

weeks = []
for n, miles, lng, goal in WEEKS:
    w = dict(number=n, start=iso(start + dt.timedelta(weeks=n - 1)), miles=miles, long=lng, goalLb=goal)
    if n in DOWN: w['down'] = True
    weeks.append(w)

phases = [
 dict(name='Phase 1 · Base', start='2026-11-30', end='2027-01-10', summary='Build the habit, set your baselines, four short lifting days a week. The long run grows to 9 miles.'),
 dict(name='Phase 2 · Build', start='2027-01-11', end='2027-03-07', summary='Tuesday hills, run before you lift, more food. Long runs reach 3 hours; Sunday runs start.'),
 dict(name='Phase 3 · Peak', start='2027-03-08', end='2027-04-18', summary='Back-to-back weekends. Biggest runs Apr 10 and 17. The deficit ends Mar 28.'),
 dict(name='Taper and race', start='2027-04-19', end='2027-05-09', summary='Miles drop, keep the strides. Race Saturday, May 8.'),
]

spine = dict(name='Spine routine', minutes=20, when='Daily, before any session. The add-on every day but Monday.', daily=True, steps=[
 'Side-rib breathing into your left ribs: 10 breaths, 5 s in, 7 s out', 'Cat-camel: 10 slow reps', 'Side-lying open book: 8 each side',
 "Child's pose side reach: 3 × 30 s each way, one extra to the right", 'Dead hang: 3 × 20–30 s', 'Bird-dog: 6 each side, 5 s holds',
 'Half-kneeling hip flexor stretch: 45 s each side',
 'Add-on, 1 easy set each (skip Mondays): band external rotation 15 / arm', 'Add-on: band pull-apart 15', 'Add-on: chin tucks + neck holds',
 'Add-on: short-foot hold', 'Add-on: glute med raise 15 / side'])

effort = [
 dict(term='Easy', meaning='Full sentences, about 120–140 bpm.'),
 dict(term='Strides', meaning='4–6 × 20 s, fast but relaxed.'),
 dict(term='Hills', meaning='60–90 s uphill at 7/10. Walk down.'),
 dict(term='Steady', meaning='10–15 min comfortably hard, 3 min easy between.'),
 dict(term='Long run', meaning='Easy. Power-hike the climbs.'),
]

CHANGE = ['Weight over 0.5 lb a week behind for two weeks: cut 150 kcal. Losing over 2 lb a week: add 200.',
 'Back score 2 over baseline for 48 hours: cut next week’s volume 25%.',
 'Lifts down 10%, or resting heart rate up 7 beats: eat at maintenance and add a rest day.',
 'Low libido, low mood or repeated illness: stop the deficit and tell your doctor.',
 'Leg numbness or weakness, night pain, chest pain or pinpoint bone pain: stop and get seen.']
TIMING = ['Four meals a day, 45–55 g of protein each.', '30–60 g of carbs one to two hours before any run over an hour. Never run Tuesday’s session or the long run fasted.',
 'On runs over 90 minutes, take carbs every hour. They count toward the day.', 'Eat a meal with 40 g or more of protein within two hours after training.']
notes = [
 dict(title='When to change the plan', bullets=CHANGE),
 dict(title='This month', start='2026-11-30', end='2026-12-31', bullets=['Monday is your one rest day. Friday is low impact: bike or incline walk, then scoliosis work.',
   'Lift before you run. Do jumps first, fresh, after a warm-up.', 'Every run is easy: full sentences. Walk hills that break the talk test.',
   'The week of Dec 21 is a down week. Do not add miles.', 'Weigh every morning, compare weekly averages. Weigh and log your food for four weeks.',
   'On snow or ice, wear traction devices and run by time, not miles.']),
 dict(title='Set your baseline by Dec 13', start='2026-11-30', end='2026-12-13', bullets=['Orthopedic spine visit and a new standing X-ray.',
   'Spirometry, a basic lung function test.', '3–6 visits with a scoliosis PT (Schroth or SEAS).', 'Bloodwork: blood count, ferritin, vitamin D, testosterone.']),
 dict(title='This month', start='2027-01-01', end='2027-01-31', bullets=['Through Jan 10, keep the December pattern. From Jan 11, run before you lift.',
   'Long runs over 90 minutes (Jan 2 on): take 30 g of carbs an hour.', 'Tuesday hills from Jan 12: hard but controlled, 7 out of 10. Walk back down.',
   'Food goes up to about 3,000 kcal a day on Jan 11. Eat it.', 'Register for the race and check its cutoff time.']),
 dict(title='This month', start='2027-02-01', end='2027-02-28', bullets=['The week of Feb 1 is a down week: Wednesday is bike and small muscles, no run.',
   'Long runs build to 3:00 on Feb 27.', 'From Feb 13: 40 g of carbs an hour, and Sunday adds an easy run.', 'Thursday adds low box jumps and more pogo hops, if your back allows.',
   'Treadmill hills at 4–8% are fine. Keep treadmill long runs under 90 minutes.', 'Feb 27: first 3-hour long run. Carry two flasks and your own gels.',
   'Film yourself running from behind. Compare left and right side-plank times.', 'Confirm your race entry and the cutoff time.']),
 dict(title='This month', start='2027-03-01', end='2027-03-31', bullets=['The week of Mar 1 is a down week. Peak starts Mar 8.', 'Saturday long runs pass 3 hours. Sunday runs go on rolling trail, on tired legs.',
   'Run every long run in the Southern Kettle Moraine. Include the Nordic loop.', 'Take 50 g of carbs an hour. Practice aid-station food. Do a sweat test.',
   'The deficit ends Mar 28. If you are above 203 lb, do not extend it.', 'Strength drops to two sets. Never lift to soreness.', 'Repeat your bloodwork this month.']),
 dict(title='This month', start='2027-04-01', end='2027-04-30', bullets=['Eat at maintenance all month. No deficit.', 'Apr 10 is 22 miles. Apr 17 is 24 miles, the longest run.',
   'Rehearse race day on Apr 17: breakfast, vest, shoes, fueling.', 'Taper starts Apr 19. Miles drop. Keep the strides.', 'Taper: light big lifts Tuesday at 80% of usual weights, plus Friday scoliosis work.']),
 dict(title='Lifting in the taper', start='2027-04-19', end='2027-05-09', bullets=['Big lifts at 80% of usual weights; no small-muscle or athleticism days.',
   'Light big lifts Tuesday, Apr 27. Scoliosis work Friday, Apr 30. Nothing in race week.']),
 dict(title='This month', start='2027-05-01', end='2027-05-09', bullets=['Race week: no strength work. Friday is rest or a 15-minute shakeout.', 'Thursday and Friday: carb load. Expect the scale to jump 3–4 lb.',
   'Nothing new on race day: shoes, vest, socks and food have all done a long run.', 'After the race: two easy weeks at maintenance.', 'Then a 500 kcal deficit for about seven weeks reaches 10% around mid-July.']),
 dict(title='Food timing', bullets=TIMING),
 dict(title='Race day plan', start='2027-05-03', end='2027-05-09', bullets=['Eat 90–135 g of carbs two to three hours before the start.',
   'Every hour: about 50 g carbs, 15–25 oz fluid, 250–450 mg sodium. Start in the first 30 minutes.', 'The first hour should feel too easy. Keep your heart rate under about 140 through the hilly first section.',
   'Hike every climb from the first mile.', 'Save caffeine for the second half.', 'The race ends with two loops of the runnable Nordic Trail. Use the legs you saved.',
   'Nine aid stations are listed, seven with food. Carry your own gels anyway.', 'Confirm your 50K start time on the race website.',
   'Stop for new leg numbness or weakness, chest pain, or breathlessness out of proportion to the effort.']),
]

plan = {
 'format': 'durata-plan', 'version': 1, 'id': 'ice-age-50k-2027', 'name': 'Ice Age Trail 50K',
 'description': '23 weeks, Nov 30, 2026 to the race on May 8, 2027. Long-run times assume 12:00 a mile.',
 'start': '2026-11-30', 'end': '2027-05-09',
 'race': dict(date='2027-05-08', name='Ice Age Trail 50K', detail='31 miles · La Grange'),
 'phases': phases, 'weeks': weeks, 'targets': T, 'workouts': workouts,
 'routine': spine, 'effort': effort, 'notes': notes, 'days': days,
}
json.dump(plan, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
# Checks against the PDF's week-by-week miles.
for w in weeks:
    s = D(w['start']); tot = sum(i.get('miles', 0) for d in days if s <= D(d['date']) < s + dt.timedelta(days=7) for i in d['items'] if i['type'] in ('run', 'race'))
    if tot != w['miles']: print('MISMATCH week', w['number'], tot, w['miles'])
print(len(days), 'days', days[0]['date'], days[-1]['date'])
