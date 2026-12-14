import { expect, test, type Page } from '@playwright/test'

/** The app as it opens on a given morning of the plan, with any security-policy or script error failing the test. */
async function open(page: Page, when = '2026-12-14T08:00:00') {
  await page.clock.install({ time: new Date(when) })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('dialog', (d) => void d.accept())
  await page.goto('/')
  return errors
}
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name })
const saved = async (page: Page) => JSON.parse((await page.evaluate(() => localStorage.getItem('durata-v2')))!).state

const KEY = 'recomp-vo2max-2027|2026-12-14'

test('today: check off a lifting day, a run and the routines, and it’s all still there after a reload', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText('Week 1 of 50 · Test week')).toBeVisible()
  // The day's food, right on Today.
  const food = page.getByRole('region', { name: 'Food' })
  await expect(food.getByText('3,100 kcal · 200 g protein')).toBeVisible()
  await expect(food.getByText('Weekday')).toBeVisible()
  // Monday: salmon, and what a cut weekday adds (plus a cup of rice with the PM session).
  await expect(food.getByText('Recovery bowl', { exact: true })).toBeVisible()
  await expect(food.getByText('+ 1 banana')).toBeVisible()
  await expect(food.getByText('Dinner: salmon')).toBeVisible()
  await expect(food.getByText('+ 1.5 cups rice (+1 cup with the PM session)')).toBeVisible()
  await expect(food.getByText(/11 oz cooked salmon/)).toHaveCount(0)
  // What's in each meal, a tap away, and it stays open.
  await food.getByRole('button', { name: 'What’s in each meal' }).click()
  await expect(food.getByText(/^11 oz cooked salmon, 1 cup cooked lentils/)).toBeVisible()
  await expect(food.getByText(/^Two meals and no lunch/)).toBeHidden()
  await food.getByText('Food tips').click()
  await expect(food.getByText(/^Two meals and no lunch/)).toBeVisible()
  await expect(food.getByText(/^Doing the PM session\?/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Food' }).getByText(/^11 oz cooked salmon/)).toBeVisible()
  await page.getByRole('region', { name: 'Food' }).getByRole('button', { name: 'Hide details' }).click()

  // Lower A, Phase 1: tick an exercise and log a set.
  const a = page.getByRole('region', { name: 'Lower A · heavy' })
  await expect(a.getByText('Monday · Phase 1 · 0 of 6 exercises')).toBeVisible()
  await a.getByRole('checkbox', { name: 'Trap-bar deadlift done' }).click()
  await a.getByRole('button', { name: /Trap-bar deadlift/ }).click()
  await a.getByLabel('Trap-bar deadlift set 1 weight').fill('185')
  await a.getByLabel('Trap-bar deadlift set 1 reps').fill('6')
  await expect(a.getByText('1 of 6 exercises')).toBeVisible()

  // Every exercise ticked marks the workout done.
  for (const name of ['Rear-foot split squat', 'Hip thrust', 'Hamstring curl, slider / Nordic', 'Standing calf raise', 'Pallof press']) {
    await a.getByRole('checkbox', { name: `${name} done` }).click()
  }
  await expect(a.getByRole('checkbox', { name: 'Lower A · heavy done' })).toHaveAttribute('aria-checked', 'true')

  // The Z2 run: done, with what it came to.
  const run = page.getByRole('region', { name: 'Z2 run' })
  await run.getByRole('checkbox', { name: 'Z2 run done' }).click()
  await run.getByLabel('Z2 run miles').fill('2.2')
  await run.getByLabel('Z2 run time').fill('0:26')
  await expect(run.getByText('11:49 /mi')).toBeVisible()

  // The PM session is optional.
  await expect(page.getByRole('region', { name: 'PM: Z2 bike 45 + stretch 15' }).getByText('Optional')).toBeVisible()

  // The warm-up + scoliosis block, and a note.
  await page.getByRole('checkbox', { name: 'Warm-up + scoliosis done' }).click()
  await page.getByLabel('Note').fill('Back 1/10')

  await page.reload()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('6 of 6 exercises')).toBeVisible()
  await expect(page.getByLabel('Z2 run miles')).toHaveValue('2.2')
  await expect(page.getByRole('checkbox', { name: 'Warm-up + scoliosis done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByLabel('Note')).toHaveValue('Back 1/10')
  const s = await saved(page)
  expect(s.logs[KEY]).toMatchObject({ spine: true, routines: { 0: true }, note: 'Back 1/10', items: { 0: { status: 'done', ex: { 0: { done: true, sets: [{ lb: 185, reps: 6 }] } } }, 1: { status: 'done', miles: 2.2, minutes: 26 } } })

  // The calendar shows the day done without the optional PM session.
  await tab(page, 'Calendar').click()
  const week1 = page.getByRole('region', { name: 'Week 1', exact: true })
  await expect(week1.getByText('Test')).toBeVisible()
  await expect(week1.getByRole('button', { name: /Dec 14: Lower A · heavy, Z2 run, PM: Z2 bike 45 \+ stretch 15, done/ })).toBeVisible()
  await expect(week1.getByRole('button', { name: /Dec 15: Cooper 12-min test, Upper A · push, PM: walk, to do/ })).toBeVisible()
  await expect(week1.getByRole('button', { name: /^Dec 14:/ }).getByText('PM', { exact: false })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('skipping, weekends, deloads, phases and recomp calories', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skipped' })).toBeVisible()

  // Saturday: the gym, a walk and mobility, on the weekend food target.
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByRole('heading', { name: 'Sat, Dec 19' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,700 kcal · 200 g protein')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('Dinner: salmon')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Gym · upper + arms' }).getByText('Machine chest press')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Walk' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Mobility' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to today' }).click()

  // A deload day from the calendar: 2 sets per lift, no PM session.
  await tab(page, 'Calendar').click()
  const wk4 = page.getByRole('region', { name: 'Week 4', exact: true })
  await expect(wk4.getByText('Down')).toBeVisible()
  await wk4.getByRole('button', { name: /^Jan 4:/ }).click()
  await expect(page.getByText('Lower A · heavy · 2 work sets per lift, same weight')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,900 kcal · 200 g protein')).toBeVisible()
  await expect(page.getByRole('region', { name: 'PM: Z2 bike 45 + stretch 15' })).toHaveCount(0)

  // Phase 2: heavier lifting.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 13', exact: true }).getByRole('button', { name: /^Mar 8:/ }).click()
  await expect(page.getByRole('heading', { name: 'Mon, Mar 8' })).toBeVisible()
  await expect(page.getByText('Z2 run · 35 min')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('2 WU + 5 × 5')).toBeVisible()
  await expect(page.getByText('Phase 2 · Build')).toBeVisible()

  // Recomp from May 17: more food, and carbs during the AM session.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 23', exact: true }).getByRole('button', { name: /^May 17:/ }).click()
  const food = page.getByRole('region', { name: 'Food' })
  await expect(food.getByText('3,600 kcal · 200 g protein')).toBeVisible()
  await expect(food.getByText('During AM session')).toBeVisible()
  await expect(food.getByText('+ 50 g carbs')).toBeVisible()
})

test('Workout done marks the rest done, but not the optional PM session, and folds the day; Edit opens it again', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByLabel('Z2 run miles').fill('3.1')
  await page.getByLabel('Z2 run time').fill('0:36')
  await page.getByLabel('Note').fill('Felt easy')
  await page.getByRole('button', { name: 'Workout done' }).click()
  const summary = page.getByRole('region', { name: 'Workout summary' })
  await expect(summary.getByText('✓ Lower A · heavy · Test: trap-bar 5RM')).toBeVisible()
  await expect(summary.getByText('3.1 mi · 36 min · 11:37 /mi')).toBeVisible()
  await expect(summary.getByText('Felt easy')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' })).toHaveCount(0)
  expect((await saved(page)).logs[KEY].items[2]).toBeUndefined()
  // The day is done on the week strip, PM session or not.
  await expect(page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Mon, Dec 14, done/ })).toBeVisible()
  await page.reload()
  await expect(summary).toBeVisible()
  await summary.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByRole('checkbox', { name: 'Lower A · heavy done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('button', { name: 'Workout done' })).toBeVisible()
})

test('Missed workout skips what wasn’t done and folds the day as missed', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Missed workout' }).click()
  const summary = page.getByRole('region', { name: 'Workout summary' })
  await expect(summary.getByText('Workout missed')).toBeVisible()
  expect((await saved(page)).logs[KEY]).toMatchObject({ finished: true, items: { 0: { status: 'skipped' }, 1: { status: 'skipped' }, 2: { status: 'skipped' } } })
  await expect(page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Mon, Dec 14, skipped/ })).toBeVisible()
  // Something already done stays done.
  await summary.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skipped' }).click()
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByRole('button', { name: 'Missed workout' }).click()
  await expect(summary.getByText('Workout done')).toBeVisible()
  expect((await saved(page)).logs[KEY].items).toMatchObject({ 0: { status: 'skipped' }, 1: { status: 'done' } })
})

test('weight: weigh-ins against the weekly goal', async ({ page }) => {
  await open(page, '2026-12-15T08:00:00')
  await tab(page, 'Weight').click()
  await page.getByLabel('Weight in lb').fill('221.4')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Week 1: average 221.4 lb · goal 219 lb (2.4 lb over)')).toBeVisible()
  await page.getByLabel('Date').fill('2026-12-14')
  await page.getByLabel('Weight in lb').fill('220')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(/average 220\.7 lb/)).toBeVisible()
  await page.getByRole('button', { name: 'Delete Mon, Dec 14 weigh-in' }).click()
  expect((await saved(page)).weights).toEqual({ '2026-12-15': 221.4 })
})

test('the plan tab: workouts by phase, routines, effort guide and this month’s notes', async ({ page }) => {
  await open(page)
  await tab(page, 'Plan').click()
  const a = page.getByRole('region', { name: 'Lower A · heavy' })
  await expect(a.getByRole('tab', { name: 'Phase 1 (now)' })).toHaveAttribute('aria-selected', 'true')
  await expect(a.getByText('2 WU + 4 × 6', { exact: true })).toBeVisible()
  await a.getByRole('tab', { name: 'Phase 4' }).click()
  await expect(a.getByText('2 WU + 5 × 3', { exact: true })).toBeVisible()
  await expect(page.getByText('Bike or row, easy, 5 min', { exact: true })).toBeVisible()
  await expect(page.getByText('Self-correction holds (PT’s) 4 × 30 s')).toBeVisible()
  await expect(page.getByText('3–4 out of 10, full conversation.')).toBeVisible()
  await expect(page.getByText('Dec 14–20 is test week 1', { exact: false })).toBeVisible()
  await expect(page.getByText('Heart-rate strap or watch for intervals', { exact: true })).toBeVisible()
})

const tinyPlan = {
  format: 'durata-plan', version: 1, id: 'test-10k', name: 'Test 10K', start: '2026-12-14', end: '2026-12-20', phases: [], weeks: [{ number: 1, start: '2026-12-14', miles: 5 }],
  targets: {}, workouts: {}, days: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((date, i) => ({ date, items: i === 0 ? [{ type: 'run', title: 'Tempo run', miles: 5 }] : [] })),
}

test('import a new plan, see what’s wrong with a bad one, and go back', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...tinyPlan, days: [{ date: '2026-12-14', items: [{ type: 'swim' }] }] })) })
  await expect(sheet.getByRole('status')).toContainText('This plan file has problems')
  await expect(sheet.getByRole('status')).toContainText('day 2026-12-14.items[0].title: is missing')
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyPlan)) })
  await expect(sheet.getByRole('status')).toContainText('Now following “Test 10K”: 7 days.')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Tempo run 5 mi')).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Back to Recomp + VO2max' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' })).toBeVisible()
})

test('export a backup and restore it', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByRole('checkbox', { name: 'Warm-up + scoliosis done' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export a backup/ }).click()])
  expect(download.suggestedFilename()).toBe('durata-backup-2026-12-14.json')
  const file = await download.path()
  // Clear the log, then restore it from the file.
  await page.evaluate(() => localStorage.removeItem('durata-v2'))
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Z2 run done' })).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Restore a backup').setInputFiles(file)
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByRole('status')).toHaveText('Backup restored.')
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('checkbox', { name: 'Z2 run done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('checkbox', { name: 'Warm-up + scoliosis done' })).toHaveAttribute('aria-checked', 'true')
})

test('before the plan starts, Today says when it does', async ({ page }) => {
  await open(page, '2026-12-05T08:00:00')
  await expect(page.getByText('Recomp + VO2max starts Mon, Dec 14')).toBeVisible()
  await expect(page.getByText('In 9 days. Week 1 is on the Calendar tab.')).toBeVisible()
})

test('selectable 48-week program: switch in Settings, inspect warmups/workouts/calendar/weight/plan, and keep logs separate', async ({ page }) => {
  const errors = await open(page)
  // Log something on the default 50-week plan first.
  await page.getByLabel('Note').fill('50-week note')

  // Switch to the bundled 48-week program via Settings.
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  const programs = sheet.getByRole('radiogroup', { name: 'Programs' })
  await expect(programs.getByRole('radio', { name: /Recomp \+ VO2max/ })).toHaveAttribute('aria-checked', 'true')
  await programs.getByRole('radio', { name: /48-Week Fat Loss, VO2max, Strength & Thoracic Spine Recomp/ }).click()
  await expect(sheet.getByRole('status')).toContainText('336 days')
  await sheet.getByRole('button', { name: 'Close' }).click()

  // Today (Mon, Dec 14): Week 1 of 48, spine warm-up, Lower A with coaching cues, and empty note isolated from the 50-week plan.
  await expect(page.getByText('Week 1 of 48 · Test week')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,650 kcal · 205 g protein · 75 g fat')).toBeVisible()
  await expect(page.getByRole('region', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep' })).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('')

  const lowerA = page.getByRole('region', { name: 'Lower A · heavy' })
  await expect(lowerA.getByText('Monday · Heavy strength · Phase 1 · 0 of 8 exercises')).toBeVisible()
  await lowerA.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await expect(lowerA.getByText(/Station: Life Time platform \+ trap bar/)).toBeVisible()
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) done' }).click()
  await page.getByLabel('Note').fill('48-week note')

  // Wednesday: structured Thoracic mobility & core workout with 7 exercises and no separate lifting warm-up.
  await page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Wed, Dec 16/ }).click()
  await expect(page.getByRole('region', { name: 'Thoracic mobility & core' }).getByText('0 of 7 exercises')).toBeVisible()
  await expect(page.getByRole('region', { name: /AM Spine-Safe Warm-Up/ })).toHaveCount(0)

  // Saturday: AM Run/VO2max Warm-Up + Cooper 12-Minute Run Test + Athletic finisher.
  await page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Sat, Dec 19/ }).click()
  await expect(page.getByRole('region', { name: 'AM Run/VO2max Warm-Up + Spine Elongation Prep' })).toBeVisible()
  await expect(page.getByRole('region', { name: /Cooper 12-Minute Run Test/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Athletic finisher & mobility' })).toBeVisible()

  // Sunday: mandatory full rest day.
  await page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Sun, Dec 20/ }).click()
  await expect(page.getByText('Rest day', { exact: true })).toBeVisible()

  // Reload preserves the selected 48-week program and its log.
  await page.reload()
  await expect(page.getByText('Week 1 of 48 · Test week')).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('48-week note')
  expect((await saved(page)).bundledId).toBe('durata-cut-vo2max-spine-48wk-2026')

  // Calendar shows 48 weeks and Weight shows 220 lb Week 1 goal.
  await tab(page, 'Calendar').click()
  await expect(page.getByRole('region', { name: 'Week 48', exact: true })).toBeVisible()
  await tab(page, 'Weight').click()
  await expect(page.getByText('Week 1: no weigh-ins yet · goal 220 lb')).toBeVisible()

  // Plan tab shows both warm-up routines, auto-regulation rules, and Switch plan button.
  await tab(page, 'Plan').click()
  await expect(page.getByText('AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep · 20 min')).toBeVisible()
  await expect(page.getByText('AM Run/VO2max Warm-Up + Spine Elongation Prep · 20 min')).toBeVisible()
  await expect(page.getByText('Auto-regulation & safety rules')).toBeVisible()

  // Switching back to Recomp + VO2max restores the original 50-week note.
  await page.getByRole('button', { name: 'Switch plan' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('radio', { name: /Recomp \+ VO2max/ }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()
  await tab(page, 'Today').click()
  await expect(page.getByText('Week 1 of 50 · Test week')).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('50-week note')
  expect(errors).toEqual([])
})
