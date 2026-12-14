import { expect, test, type Page } from '@playwright/test'

/** Open the app on a given morning with any console/CSP/page error failing the test. */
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

test('default 48-week program: <=2-tap set logging (weight/reps/RIR), warm-up, check-in, and persistence', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText('Week 1 of 48 · Test week')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,650 kcal · 205 g protein · 75 g fat')).toBeVisible()

  // Spine warm-up routine on Mon/Tue/Thu/Fri.
  await page.getByRole('checkbox', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep done' }).click()

  // Expand Trap-bar deadlift, log weight, reps, RIR, and 1-tap complete set 1.
  const lowerA = page.getByRole('region', { name: 'Lower A · heavy' })
  await expect(lowerA.getByText('Monday · Heavy strength · Phase 1 · 0 of 8 exercises')).toBeVisible()
  await lowerA.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 weight').fill('225')
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 reps').fill('6')
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 RIR').fill('2')
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) set 1 done' }).click()
  await expect(lowerA.getByText('PR e1RM 270 lb')).toBeVisible()

  // Superset completion pill & exercise checkbox.
  await lowerA.getByRole('button', { name: 'SS-1', exact: true }).click()
  await expect(lowerA.getByRole('button', { name: '✓ SS-1', exact: true })).toBeVisible()
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) done' }).click()
  await expect(lowerA.getByText('1 of 8 exercises')).toBeVisible()

  // Daily check-in (weight, resting HR, back & shoulder pain).
  const ci = page.getByRole('region', { name: 'Daily check-in' })
  await ci.getByRole('button', { name: /Daily check-in/ }).click()
  await ci.getByLabel('Check-in weight').fill('219.8')
  await ci.getByLabel('Check-in resting HR').fill('54')
  await ci.getByLabel('Back pain score').fill('1')
  await ci.getByLabel('Shoulder pain score').fill('2')
  await page.getByLabel('Note').fill('Strong baseline')

  // Reload verifies full 4-layer persistence.
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('PR e1RM 270 lb')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Daily check-in' }).getByText(/219\.8 lb/)).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('Strong baseline')

  const s = await saved(page)
  expect(s.activeProgramId).toBe('durata-cut-vo2max-spine-48wk-2026')
  expect(s.set_logs[0]).toMatchObject({ exercise_key: 'trap_bar_deadlift', weight_lb: 225, reps: 6, rir: 2, completed: true })
  expect(s.daily_checkins['2026-12-14']).toMatchObject({ weight_lb: 219.8, resting_hr_bpm: 54, back_pain: 1, shoulder_pain: 2 })
  expect(errors).toEqual([])
})

test('week structure: Wednesday thoracic mobility, Saturday run warm-up + Cooper test, Sunday mandatory rest, deload & Phase 4 reverse diet', async ({ page }) => {
  await open(page)

  // Wednesday: Thoracic mobility & core checklist, no lifting warm-up.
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
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,200 kcal')).toBeVisible()

  // Deload week 6: 2 work sets per lift, diet break 3,100 kcal.
  await tab(page, 'Calendar').click()
  const wk6 = page.getByRole('region', { name: 'Week 6', exact: true })
  await expect(wk6.getByText('Deload')).toBeVisible()
  await wk6.getByRole('button', { name: /^Jan 18:/ }).click()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('3,100 kcal')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText(/Deload · 0 of 8 exercises/)).toBeVisible()

  // Phase 4 reverse diet Week 37 (Aug 23): 2,550 kcal.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 37', exact: true }).getByRole('button', { name: /^Aug 23:/ }).click()
  await expect(page.getByRole('region', { name: 'Food' }).getByText('2,550 kcal')).toBeVisible()
})

test('mid-plan adaptability: exercise swap (today & future) and day shift without losing history', async ({ page }) => {
  await open(page)

  // Log set on Week 1 Monday.
  const lowerA = page.getByRole('region', { name: 'Lower A · heavy' })
  await lowerA.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 weight').fill('235')
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) set 1 done' }).click()

  // Navigate to Week 2 Monday (Dec 21) and swap Trap-bar deadlift for All future weeks.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 2', exact: true }).getByRole('button', { name: /^Dec 21:/ }).click()
  const wk2Lower = page.getByRole('region', { name: 'Lower A · heavy' })
  await wk2Lower.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await wk2Lower.getByRole('button', { name: 'Swap' }).click()

  const swapDialog = page.getByRole('dialog', { name: 'Swap exercise' })
  await swapDialog.getByRole('radio', { name: 'All future weeks' }).click()
  await swapDialog.getByLabel('Or enter a custom exercise').fill('Hex bar box squat')
  await swapDialog.getByRole('button', { name: 'Use' }).click()

  await expect(wk2Lower.getByText('Hex bar box squat')).toBeVisible()
  await expect(wk2Lower.getByText('Swapped (future)')).toBeVisible()

  // Past Week 1 Monday still shows original Trap-bar deadlift AND its PR.
  await page.getByRole('button', { name: 'Back to today' }).click()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('Trap-bar deadlift (high handles)')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('PR e1RM 274.2 lb')).toBeVisible()

  // Shift Week 2 Mon (Dec 21) <-> Tue (Dec 22) and verify swap + undo.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 2', exact: true }).getByRole('button', { name: /^Dec 21:/ }).click()
  await page.getByRole('button', { name: 'Shift day' }).click()
  const shiftDialog = page.getByRole('dialog', { name: 'Shift scheduled day' })
  await shiftDialog.getByLabel('Shift target date').fill('2026-12-22')
  await shiftDialog.getByRole('button', { name: 'Apply shift' }).click()
  await expect(page.getByRole('region', { name: 'Upper A · push' })).toBeVisible()
  await page.getByRole('button', { name: /Undo shift/ }).click()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' })).toBeVisible()
})

test('Workout done and Missed workout fold the day into a summary and Edit reopens it', async ({ page }) => {
  await open(page)
  await page.getByLabel('Note').fill('Felt solid')
  await page.getByRole('button', { name: 'Workout done' }).click()
  const summary = page.getByRole('region', { name: 'Workout summary' })
  await expect(summary.getByText('Workout done')).toBeVisible()
  await expect(summary.getByText('Felt solid')).toBeVisible()
  await summary.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('button', { name: 'Missed workout' })).toBeVisible()
  await page.getByRole('button', { name: 'Missed workout' }).click()
  await expect(summary).toBeVisible()
})

test('weight & benchmarks: weigh-ins against weekly goal + Cooper 12-min auto VO2max benchmark', async ({ page }) => {
  await open(page, '2026-12-15T08:00:00')
  await tab(page, 'Weight').click()
  await page.getByLabel('Weight in lb').fill('221.4')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Week 1: average 221.4 lb · goal 220 lb (1.4 lb over)')).toBeVisible()

  // Log a Cooper 12-min run benchmark and verify estimated VO2max renders.
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await bm.getByLabel('Benchmark value').fill('1.55')
  await expect(bm.getByText('Estimated VO2max: 44.5 ml/kg/min')).toBeVisible()
  await bm.getByRole('button', { name: 'Log' }).click()
  await expect(bm.getByText(/1\.55 miles · VO2max 44\.5/)).toBeVisible()
})

test('cross-program history: switch to Recomp + VO2max, import a new plan, and keep PRs intact', async ({ page }) => {
  const errors = await open(page)

  // Log Trap-bar deadlift on 48-week program.
  const lowerA = page.getByRole('region', { name: 'Lower A · heavy' })
  await lowerA.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 weight').fill('250')
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) set 1 done' }).click()

  // Switch to archived Recomp + VO2max (50-week) via Settings.
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  await sheet.getByRole('radio', { name: /Recomp \+ VO2max/ }).click()
  await sheet.getByRole('button', { name: 'Close' }).click()

  // On Recomp + VO2max, Trap-bar deadlift STILL displays the cross-program PR e1RM!
  await expect(page.getByText('Week 1 of 50 · Test week')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('PR e1RM 291.7 lb')).toBeVisible()

  // Import a bad plan file -> shows clear errors; import a valid plan -> activates while keeping set_logs.
  await page.getByRole('button', { name: 'Settings' }).click()
  const tinyPlan = {
    format: 'durata-plan', version: 1, id: 'test-10k', name: 'Test 10K', start: '2026-12-14', end: '2026-12-20', phases: [], weeks: [{ number: 1, start: '2026-12-14', miles: 5 }],
    targets: {}, workouts: {}, days: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((date, i) => ({ date, items: i === 0 ? [{ type: 'run', title: 'Tempo run', miles: 5 }] : [] })),
  }
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...tinyPlan, days: [{ date: '2026-12-14', items: [{ type: 'swim' }] }] })) })
  await expect(sheet.getByRole('status')).toContainText('This plan file has problems')
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyPlan)) })
  await expect(sheet.getByRole('status')).toContainText('Now following “Test 10K”')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Tempo run 5 mi')).toBeVisible()
  expect((await saved(page)).set_logs).toHaveLength(1)
  expect(errors).toEqual([])
})

test('export a v2 backup and restore all 4 layers cleanly', async ({ page }) => {
  await open(page)
  await page.getByRole('checkbox', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep done' }).click()
  const lowerA = page.getByRole('region', { name: 'Lower A · heavy' })
  await lowerA.getByRole('button', { name: /Trap-bar deadlift \(high handles\)/ }).click()
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 weight').fill('240')
  await lowerA.getByLabel('Trap-bar deadlift (high handles) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Trap-bar deadlift (high handles) set 1 done' }).click()

  await page.getByRole('button', { name: 'Settings' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export a backup/ }).click()])
  expect(download.suggestedFilename()).toBe('durata-backup-2026-12-14.json')
  const file = await download.path()

  await page.evaluate(() => localStorage.removeItem('durata-v2'))
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep done' })).toHaveAttribute('aria-checked', 'false')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Restore a backup').setInputFiles(file)
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByRole('status')).toHaveText('Backup restored.')
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('checkbox', { name: 'AM Spine-Safe Warm-Up + Flat-Back / Right-Thoracic Prep done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('region', { name: 'Lower A · heavy' }).getByText('PR e1RM 280 lb')).toBeVisible()
})

test('before the plan starts, Today says when it does', async ({ page }) => {
  await open(page, '2026-12-05T08:00:00')
  await expect(page.getByText('48-Week Fat Loss, VO2max, Strength & Thoracic Spine Recomp starts Mon, Dec 14')).toBeVisible()
  await expect(page.getByText('In 9 days. Week 1 is on the Calendar tab.')).toBeVisible()
})
