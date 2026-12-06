import { expect, test, type Page } from '@playwright/test'

/** The app as it opens on a given morning of the plan, with any security-policy or script error failing the test. */
async function open(page: Page, when = '2026-12-08T08:00:00') {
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

test('today: check off a lifting day, a run and the routines, and it’s all still there after a reload', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText('Week 1 of 49 · Test week')).toBeVisible()
  // The day's food, right on Today.
  const food = page.getByRole('region', { name: 'Food' })
  await expect(food.getByText('3,200 kcal · 200 g protein')).toBeVisible()
  await expect(food.getByText('Training day')).toBeVisible()
  // Tuesday: the chicken burrito bowl, and what a cut training day adds.
  await expect(food.getByText('Recovery bowl', { exact: true })).toBeVisible()
  await expect(food.getByText('+ 1 banana')).toBeVisible()
  await expect(food.getByText('Dinner: chicken burrito bowl')).toBeVisible()
  await expect(food.getByText('+ 2 cups rice')).toBeVisible()
  await expect(food.getByText(/6 oz cooked chicken breast/)).toHaveCount(0)
  // What's in each meal, a tap away, and it stays open.
  await food.getByRole('button', { name: 'What’s in each meal' }).click()
  await expect(food.getByText(/^6 oz cooked chicken breast, 1 cup black beans/)).toBeVisible()
  await expect(food.getByText(/^Two meals and no lunch/)).toBeHidden()
  await food.getByText('Food tips').click()
  await expect(food.getByText(/^Two meals and no lunch/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Food' }).getByText(/^6 oz cooked chicken breast/)).toBeVisible()
  await page.getByRole('region', { name: 'Food' }).getByRole('button', { name: 'Hide details' }).click()

  // Strength A, Phase 1: tick an exercise and log a set.
  const a = page.getByRole('region', { name: 'Strength A' })
  await expect(a.getByText('Tuesday · lower-body bias · Phase 1 · 0 of 9 exercises')).toBeVisible()
  await a.getByRole('checkbox', { name: 'Trap-bar deadlift done' }).click()
  await a.getByRole('button', { name: /Trap-bar deadlift/ }).click()
  await a.getByLabel('Trap-bar deadlift set 1 weight').fill('185')
  await a.getByLabel('Trap-bar deadlift set 1 reps').fill('8')
  await expect(a.getByText('1 of 9 exercises')).toBeVisible()

  // Every exercise ticked marks the workout done.
  for (const name of ['Rear-foot split squat', 'Hip thrust', '45° back extension', 'Calf raise, 3 s up / 3 s down', 'Chest-supported row', 'Incline dumbbell press', 'Suitcase carry, 40 yd', 'Pallof press']) {
    await a.getByRole('checkbox', { name: `${name} done` }).click()
  }
  await expect(a.getByRole('checkbox', { name: 'Strength A done' })).toHaveAttribute('aria-checked', 'true')

  // The Z2 run: done, with what it came to.
  const run = page.getByRole('region', { name: 'Z2 run' })
  await run.getByRole('checkbox', { name: 'Z2 run done' }).click()
  await run.getByLabel('Z2 run miles').fill('2.2')
  await run.getByLabel('Z2 run time').fill('0:26')
  await expect(run.getByText('11:49 /mi')).toBeVisible()

  // The warm-up and tonight's breathwork, and a note.
  await page.getByRole('checkbox', { name: 'Warm-up done' }).click()
  await page.getByRole('checkbox', { name: 'Breathwork done' }).click()
  await page.getByLabel('Note').fill('Back 1/10')

  await page.reload()
  await expect(page.getByRole('region', { name: 'Strength A' }).getByText('9 of 9 exercises')).toBeVisible()
  await expect(page.getByLabel('Z2 run miles')).toHaveValue('2.2')
  await expect(page.getByRole('checkbox', { name: 'Breathwork done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByLabel('Note')).toHaveValue('Back 1/10')
  const s = await saved(page)
  expect(s.logs['asc-prep-2027|2026-12-08']).toMatchObject({ spine: true, routines: { 0: true, 1: true }, note: 'Back 1/10', items: { 0: { status: 'done', ex: { 0: { done: true, sets: [{ lb: 185, reps: 8 }] } } }, 1: { status: 'done', miles: 2.2, minutes: 26 } } })

  // The calendar shows the day done, the Saturday's length and the bridge week before week 1.
  await tab(page, 'Calendar').click()
  const week1 = page.getByRole('region', { name: 'Week 1', exact: true })
  await expect(week1.getByText('Test')).toBeVisible()
  await expect(week1.getByText(/Sat 75 min/)).toBeVisible()
  await expect(week1.getByRole('button', { name: /Dec 8: Strength A, Z2 run, done/ })).toBeVisible()
  await expect(week1.getByRole('button', { name: /Dec 11: rest, rest day/ })).toBeVisible()
  await expect(week1.getByRole('button', { name: /Dec 7: Z2 run, Tendon \+ small muscles, missed/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bridge week' })).toBeVisible()
  expect(errors).toEqual([])
})

test('skipping, rest days, other days, phases and surgery day', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skipped' })).toBeVisible()

  // Friday is the rest day: breathwork, no warm-up, the rest-day food target.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next day' }).click()
  await expect(page.getByRole('heading', { name: 'Fri, Dec 11' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,800 kcal · 200 g protein')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('Dinner: steak and potatoes')).toBeVisible()
  await expect(page.locator('p').getByText('Rest day', { exact: true })).toBeVisible()
  await expect(page.getByText('Rest · walk 30–45 min, optional')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Breathwork done' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Warm-up done' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to today' }).click()

  // A Phase 2 day from the calendar: heavier lifting.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 13', exact: true }).getByRole('button', { name: /^Mar 2:/ }).click()
  await expect(page.getByRole('heading', { name: 'Tue, Mar 2' })).toBeVisible()
  await expect(page.getByText('Z2 run · 30 min')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Strength A' }).getByText('4 × 5')).toBeVisible()
  await expect(page.getByText('Phase 2 · Build')).toBeVisible()

  // From Aug 30, breathwork is morning and night.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 39', exact: true }).getByRole('button', { name: /^Aug 31:/ }).click()
  await expect(page.getByRole('checkbox', { name: 'Breathwork · morning done' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Breathwork · night done' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Post-op skills' })).toBeVisible()

  // Surgery day.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Surgery and recovery' }).first().getByRole('button', { name: /^Nov 15:/ }).click()
  await expect(page.getByText('Surgery', { exact: true })).toBeVisible()
  await expect(page.getByText('ASC surgery', { exact: true })).toBeVisible()
})

test('Workout done marks the rest done and folds the day; Edit opens it again', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByLabel('Z2 run miles').fill('3.1')
  await page.getByLabel('Z2 run time').fill('0:36')
  await page.getByLabel('Note').fill('Felt easy')
  await page.getByRole('button', { name: 'Workout done' }).click()
  const summary = page.getByRole('region', { name: 'Workout summary' })
  await expect(summary.getByText('✓ Strength A · trap-bar test set')).toBeVisible()
  await expect(summary.getByText('3.1 mi · 36 min · 11:37 /mi')).toBeVisible()
  await expect(summary.getByText('Felt easy')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Strength A' })).toHaveCount(0)
  // Strength A wasn't ticked, so Workout done counted it as done; the day is done on the week strip.
  await expect(page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Tue, Dec 8, done/ })).toBeVisible()
  await page.reload()
  await expect(summary).toBeVisible()
  await summary.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('region', { name: 'Strength A' }).getByRole('checkbox', { name: 'Strength A done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('button', { name: 'Workout done' })).toBeVisible()
})

test('Missed workout skips what wasn’t done and folds the day as missed', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Missed workout' }).click()
  const summary = page.getByRole('region', { name: 'Workout summary' })
  await expect(summary.getByText('Workout missed')).toBeVisible()
  expect((await saved(page)).logs['asc-prep-2027|2026-12-08']).toMatchObject({ finished: true, items: { 0: { status: 'skipped' }, 1: { status: 'skipped' } } })
  await expect(page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Tue, Dec 8, skipped/ })).toBeVisible()
  // Something already done stays done.
  await summary.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('button', { name: 'Skipped' }).click()
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByRole('button', { name: 'Missed workout' }).click()
  await expect(summary.getByText('Workout done')).toBeVisible()
  expect((await saved(page)).logs['asc-prep-2027|2026-12-08'].items).toMatchObject({ 0: { status: 'skipped' }, 1: { status: 'done' } })
})

test('weight: weigh-ins against the weekly goal', async ({ page }) => {
  await open(page)
  await tab(page, 'Weight').click()
  await page.getByLabel('Weight in lb').fill('221.4')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Week 1: average 221.4 lb · goal 220 lb (1.4 lb over)')).toBeVisible()
  await page.getByLabel('Date').fill('2026-12-07')
  await page.getByLabel('Weight in lb').fill('220')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(/average 220\.7 lb/)).toBeVisible()
  await page.getByRole('button', { name: 'Delete Mon, Dec 7 weigh-in' }).click()
  expect((await saved(page)).weights).toEqual({ '2026-12-08': 221.4 })
})

test('the plan tab: workouts by phase, routines, effort guide and this month’s notes', async ({ page }) => {
  await open(page)
  await tab(page, 'Plan').click()
  const a = page.getByRole('region', { name: 'Strength A' })
  await expect(a.getByRole('tab', { name: 'Phase 1 (now)' })).toHaveAttribute('aria-selected', 'true')
  await expect(a.getByText('4 × 8')).toBeVisible()
  await a.getByRole('tab', { name: 'Taper' }).click()
  await expect(a.getByText('2 × 5 light')).toBeVisible()
  await expect(page.getByText('Cat-camel 10', { exact: true })).toBeVisible()
  await expect(page.getByText('Wind-down, 4 s in, 6–8 s out, 2 min')).toBeVisible()
  await expect(page.getByText('3–4 out of 10, full conversation.')).toBeVisible()
  await expect(page.getByText('Week 1 starts Mon, Dec 7 with baseline tests', { exact: false })).toBeVisible()
  await expect(page.getByText('Buy a breathing trainer that reads max pressure', { exact: true })).toBeVisible()
})

const tinyPlan = {
  format: 'durata-plan', version: 1, id: 'test-10k', name: 'Test 10K', start: '2026-12-07', end: '2026-12-13', phases: [], weeks: [{ number: 1, start: '2026-12-07', miles: 5 }],
  targets: {}, workouts: {}, days: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((date, i) => ({ date, items: i === 1 ? [{ type: 'run', title: 'Tempo run', miles: 5 }] : [] })),
}

test('import a new plan, see what’s wrong with a bad one, and go back', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...tinyPlan, days: [{ date: '2026-12-07', items: [{ type: 'swim' }] }] })) })
  await expect(sheet.getByRole('status')).toContainText('This plan file has problems')
  await expect(sheet.getByRole('status')).toContainText('day 2026-12-07.items[0].title: is missing')
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyPlan)) })
  await expect(sheet.getByRole('status')).toContainText('Now following “Test 10K”: 7 days.')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Tempo run 5 mi')).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Back to ASC surgery prep' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('region', { name: 'Strength A' })).toBeVisible()
})

test('export a backup and restore it', async ({ page }) => {
  await open(page)
  await page.getByRole('region', { name: 'Z2 run' }).getByRole('checkbox', { name: 'Z2 run done' }).click()
  await page.getByRole('checkbox', { name: 'Breathwork done' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export a backup/ }).click()])
  expect(download.suggestedFilename()).toBe('durata-backup-2026-12-08.json')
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
  await expect(page.getByRole('checkbox', { name: 'Breathwork done' })).toHaveAttribute('aria-checked', 'true')
})

test('before the plan starts, Today says when it does; the bridge week says what it is', async ({ page }) => {
  await open(page, '2026-11-21T08:00:00')
  await expect(page.getByText('ASC surgery prep starts Mon, Nov 30')).toBeVisible()
  await expect(page.getByText('In 9 days. Week 1 is on the Calendar tab.')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-02T08:00:00'))
  await page.reload()
  await expect(page.getByText('Bridge week: old plan, kept light')).toBeVisible()
  await expect(page.getByText('Bridge week', { exact: true })).toBeVisible()
})
