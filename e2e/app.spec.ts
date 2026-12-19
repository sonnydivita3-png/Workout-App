import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/** Open the app on a given morning with any console/CSP/page error failing the test. */
async function open(page: Page, when = '2026-12-21T08:00:00') {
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

test('default weekly program: <=2-tap set logging (weight/reps), check-in, and persistence', async ({ page }) => {
  const errors = await open(page)
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText('Week 1 of 52')).toBeVisible()
  // This plan has no food.
  await expect(page.getByRole('region', { name: 'Food' })).toHaveCount(0)

  // The core & spine warm-up before the session.
  await page.getByRole('checkbox', { name: 'Core & spine warm-up done' }).click()

  // Expand the first lift, log weight and reps, and 1-tap complete set 1. There's no reps-in-reserve field.
  const lowerA = page.getByRole('region', { name: 'Deadlift day' })
  await expect(lowerA.getByText('Every week · 0 of 6 exercises')).toBeVisible()
  await expect(lowerA.getByText('2 warm-up + 5 × 5')).toBeVisible()
  await lowerA.getByRole('button', { name: /Deadlift \(trap bar\)/ }).click()
  await lowerA.getByLabel('Deadlift (trap bar) set 1 weight').fill('225')
  await lowerA.getByLabel('Deadlift (trap bar) set 1 reps').fill('5')
  await expect(lowerA.getByLabel('Deadlift (trap bar) set 1 RIR')).toHaveCount(0)
  await expect(lowerA.getByText(/RIR/)).toHaveCount(0)
  await lowerA.getByRole('checkbox', { name: 'Deadlift (trap bar) set 1 done' }).click()
  await expect(lowerA.getByText('PR e1RM 262.5 lb')).toBeVisible()

  // Exercise checkbox.
  await lowerA.getByRole('checkbox', { name: 'Deadlift (trap bar) done' }).click()
  await expect(lowerA.getByText('1 of 6 exercises')).toBeVisible()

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
  await expect(page.getByRole('checkbox', { name: 'Core & spine warm-up done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('PR e1RM 262.5 lb')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Daily check-in' }).getByText(/219\.8 lb/)).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('Strong baseline')

  const s = await saved(page)
  expect(s.activeProgramId).toBe('weekly-strength-conditioning-2027')
  expect(Object.keys(s.programs)).toEqual(['weekly-strength-conditioning-2027'])
  expect(s.set_logs[0]).toMatchObject({ exercise_key: 'trap_bar_deadlift', weight_lb: 225, reps: 5, completed: true })
  expect(s.set_logs[0].rir).toBeUndefined()
  expect(s.daily_checkins['2026-12-21']).toMatchObject({ weight_lb: 219.8, resting_hr_bpm: 54, back_pain: 1, shoulder_pain: 2 })
  expect(errors).toEqual([])
})

test('week structure: cardio after the lifts, a timed Murph on Saturday, Sunday off', async ({ page }) => {
  const errors = await open(page)
  const week = page.getByRole('navigation', { name: 'This week' })
  await expect(page.getByText('Z2 shake out · 20 min')).toBeVisible()

  // Tuesday: bench, then two 8-minute Tabatas.
  await week.getByRole('button', { name: /Tue, Dec 22/ }).click()
  await expect(page.getByRole('region', { name: 'Bench day' })).toBeVisible()
  await expect(page.getByText('Assault bike Tabata · 20 s hard / 10 s easy · 8 min')).toBeVisible()
  await expect(page.getByText('SkiErg Tabata · 20 s hard / 10 s easy · 8 min')).toBeVisible()

  // Friday: 12-3-30.
  await week.getByRole('button', { name: /Fri, Dec 25/ }).click()
  await expect(page.getByText('12-3-30 · 12% incline, 3 mph · 30 min')).toBeVisible()

  // Saturday: the warm-up, then Murph with a time box. 58.45 means 58:45.
  await week.getByRole('button', { name: /Sat, Dec 26/ }).click()
  await expect(page.getByRole('checkbox', { name: 'Core & spine warm-up done' })).toBeVisible()
  const murph = page.getByRole('region', { name: 'Murph' })
  await expect(murph.getByText(/^1-mile run, 100 pull-ups, 200 push-ups, 300 squats, 1-mile run\./)).toBeVisible()
  await murph.getByLabel('Murph time').fill('58.45')
  await expect(murph.getByText('= 58:45')).toBeVisible()
  await expect(murph.getByText('Saved to benchmarks')).toBeVisible()
  await expect(murph.getByText(/VO2max/)).toHaveCount(0)
  await expect(murph.getByRole('checkbox', { name: 'Murph done' })).toHaveAttribute('aria-checked', 'true')
  expect((await saved(page)).benchmark_logs).toEqual([expect.objectContaining({ date: '2026-12-26', type: 'murph', metric: 'Murph', value: 3525, unit: 's' })])

  // Sunday: rest, no warm-up.
  await week.getByRole('button', { name: /Sun, Dec 27/ }).click()
  await expect(page.getByText('Rest', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Core & spine warm-up done' })).toHaveCount(0)

  // Murph times show in the benchmarks, and can be logged there too.
  await tab(page, 'Weight').click()
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await expect(bm.getByText(/^Dec 26 · 58:45$/)).toBeVisible()
  await bm.getByLabel('Benchmark type').selectOption('murph')
  await bm.getByLabel('Benchmark value').fill('104.30')
  await expect(bm.getByText('= 104:30')).toBeVisible()
  expect(errors).toEqual([])
})

test('mid-plan adaptability: exercise swap (today & future) and day shift without losing history', async ({ page }) => {
  await open(page)

  // Log set on Week 1 Monday.
  const lowerA = page.getByRole('region', { name: 'Deadlift day' })
  await lowerA.getByRole('button', { name: /Deadlift \(trap bar\)/ }).click()
  await lowerA.getByLabel('Deadlift (trap bar) set 1 weight').fill('235')
  await lowerA.getByLabel('Deadlift (trap bar) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Deadlift (trap bar) set 1 done' }).click()

  // Navigate to Week 2 Monday (Dec 28) and swap the first lift for all future weeks.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 2', exact: true }).getByRole('button', { name: /^Dec 28:/ }).click()
  const wk2Lower = page.getByRole('region', { name: 'Deadlift day' })
  await wk2Lower.getByRole('button', { name: /Deadlift \(trap bar\)/ }).click()
  await wk2Lower.getByRole('button', { name: 'Swap' }).click()

  const swapDialog = page.getByRole('dialog', { name: 'Swap exercise' })
  await swapDialog.getByRole('radio', { name: 'All future weeks' }).click()
  await swapDialog.getByLabel('Or enter a custom exercise').fill('Hex bar box squat')
  await swapDialog.getByRole('button', { name: 'Use' }).click()

  await expect(wk2Lower.getByText('Hex bar box squat')).toBeVisible()
  await expect(wk2Lower.getByText('Swapped (future)')).toBeVisible()

  // Past Week 1 Monday still shows the original lift AND its PR.
  await page.getByRole('button', { name: 'Back to today' }).click()
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('Deadlift (trap bar)')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('PR e1RM 274.2 lb')).toBeVisible()

  // Shift Week 2 Mon (Dec 28) <-> Tue (Dec 29) and verify swap + undo.
  await tab(page, 'Calendar').click()
  await page.getByRole('region', { name: 'Week 2', exact: true }).getByRole('button', { name: /^Dec 28:/ }).click()
  await page.getByRole('button', { name: 'Shift day' }).click()
  const shiftDialog = page.getByRole('dialog', { name: 'Shift scheduled day' })
  await shiftDialog.getByLabel('Shift target date').fill('2026-12-29')
  await shiftDialog.getByRole('button', { name: 'Apply shift' }).click()
  await expect(page.getByRole('region', { name: 'Bench day' })).toBeVisible()
  await page.getByRole('button', { name: /Undo shift/ }).click()
  await expect(page.getByRole('region', { name: 'Deadlift day' })).toBeVisible()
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

test('weight & benchmarks: weekly weigh-in average + Cooper 12-min auto VO2max benchmark', async ({ page }) => {
  await open(page, '2026-12-22T08:00:00')
  await tab(page, 'Weight').click()
  await page.getByLabel('Weight in lb').fill('221.4')
  await page.getByRole('button', { name: 'Save' }).click()
  // This plan sets no weekly weight goals.
  await expect(page.getByText('Week 1: average 221.4 lb', { exact: true })).toBeVisible()

  // Log a Cooper 12-min run benchmark and verify estimated VO2max renders.
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await bm.getByLabel('Benchmark type').selectOption('cooper_12min')
  await bm.getByLabel('Benchmark value').fill('1.55')
  await expect(bm.getByText('Estimated VO2max: 44.5 ml/kg/min')).toBeVisible()
  await bm.getByRole('button', { name: 'Log' }).click()
  await expect(bm.getByText(/1\.55 miles · VO2max 44\.5/)).toBeVisible()
})

test('cross-program history: import a new plan, switch back, and keep PRs intact', async ({ page }) => {
  const errors = await open(page)

  // Log the first lift on the weekly program.
  const lowerA = page.getByRole('region', { name: 'Deadlift day' })
  await lowerA.getByRole('button', { name: /Deadlift \(trap bar\)/ }).click()
  await lowerA.getByLabel('Deadlift (trap bar) set 1 weight').fill('250')
  await lowerA.getByLabel('Deadlift (trap bar) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Deadlift (trap bar) set 1 done' }).click()

  // Import a bad plan file -> shows clear errors; import a valid plan -> activates while keeping set_logs.
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  const tinyPlan = {
    format: 'durata-plan', version: 1, id: 'test-10k', name: 'Test 10K', start: '2026-12-21', end: '2026-12-27', phases: [], weeks: [{ number: 1, start: '2026-12-21', miles: 5 }],
    targets: {}, workouts: {}, days: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'].map((date, i) => ({ date, items: i === 0 ? [{ type: 'run', title: 'Tempo run', miles: 5 }] : [] })),
  }
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...tinyPlan, days: [{ date: '2026-12-21', items: [{ type: 'swim' }] }] })) })
  await expect(sheet.getByRole('status')).toContainText('This plan file has problems')
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyPlan)) })
  await expect(sheet.getByRole('status')).toContainText('Now following “Test 10K”')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Tempo run 5 mi')).toBeVisible()
  expect((await saved(page)).set_logs).toHaveLength(1)

  // Switch back to the weekly program: the logged set and its PR are still there.
  await page.getByRole('button', { name: 'Settings' }).click()
  await sheet.getByRole('radio', { name: /Weekly Strength/ }).click()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Week 1 of 52')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('PR e1RM 291.7 lb')).toBeVisible()
  expect(errors).toEqual([])
})

test('export coaching snapshot and full v2 backup / restore cleanly across Settings and Progress', async ({ page }) => {
  const errors = await open(page)
  await page.getByRole('checkbox', { name: 'Core & spine warm-up done' }).click()
  const lowerA = page.getByRole('region', { name: 'Deadlift day' })
  await lowerA.getByRole('button', { name: /Deadlift \(trap bar\)/ }).click()
  await lowerA.getByLabel('Deadlift (trap bar) set 1 weight').fill('240')
  await lowerA.getByLabel('Deadlift (trap bar) set 1 reps').fill('5')
  await lowerA.getByRole('checkbox', { name: 'Deadlift (trap bar) set 1 done' }).click()

  // Log check-in + Cooper benchmark so all 4 layers are populated.
  const ci = page.getByRole('region', { name: 'Daily check-in' })
  await ci.getByRole('button', { name: /Daily check-in/ }).click()
  await ci.getByLabel('Check-in weight').fill('219.4')
  await ci.getByLabel('Check-in resting HR').fill('53')
  await ci.getByLabel('Back pain score').fill('1')

  await tab(page, 'Weight').click()
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await bm.getByLabel('Benchmark type').selectOption('cooper_12min')
  await bm.getByLabel('Benchmark value').fill('1.55')
  await bm.getByRole('button', { name: 'Log' }).click()

  // 1) Export Coaching Snapshot (JSON) from Progress/Weight view and validate JSON contents.
  const snapSection = page.getByRole('region', { name: 'Progress snapshot' })
  const [snapDownload] = await Promise.all([
    page.waitForEvent('download'),
    snapSection.getByRole('button', { name: 'Export Coaching Snapshot (JSON)' }).click(),
  ])
  expect(snapDownload.suggestedFilename()).toBe('durata-coaching-snapshot-2026-12-21.json')
  const snapJson = JSON.parse(readFileSync((await snapDownload.path())!, 'utf8'))
  expect(snapJson.format).toBe('durata-coaching-snapshot')
  expect(snapJson.version).toBe(1)
  expect(snapJson.active_program.id).toBe('weekly-strength-conditioning-2027')
  expect(snapJson.rolling_4_weeks).toHaveLength(4)
  expect(snapJson.rolling_4_weeks[3]).toMatchObject({ avg_weight_lb: 219.4, avg_resting_hr_bpm: 53, avg_back_pain: 1, checkin_days: 1 })
  expect(snapJson.latest_benchmarks.cooper_12min).toMatchObject({ miles: 1.55, est_vo2max: 44.5 })
  expect(snapJson.lift_progression[0]).toMatchObject({ exercise_key: 'trap_bar_deadlift', best_e1rm_lb: 280 })
  expect(Array.isArray(snapJson.auto_regulation_flags)).toBe(true)

  // 2) Export Coaching Snapshot + Full Backup (JSON) from Settings.
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  const [settingsSnap] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: /Export Coaching Snapshot \(JSON\)/ }).click(),
  ])
  expect(settingsSnap.suggestedFilename()).toBe('durata-coaching-snapshot-2026-12-21.json')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: /Full Backup \(JSON\)/ }).click(),
  ])
  expect(download.suggestedFilename()).toBe('durata-backup-2026-12-21.json')
  const file = (await download.path())!
  const backupJson = JSON.parse(readFileSync(file, 'utf8'))
  expect(backupJson.format).toBe('durata-backup')
  expect(backupJson.version).toBe(2)
  expect(backupJson.set_logs).toHaveLength(1)
  expect(backupJson.benchmark_logs).toHaveLength(1)
  expect(backupJson.daily_checkins['2026-12-21']).toMatchObject({ weight_lb: 219.4, resting_hr_bpm: 53 })

  // 3) Wipe localStorage, reload, and verify 100% restore via Settings.
  await page.evaluate(() => localStorage.removeItem('durata-v2'))
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Core & spine warm-up done' })).toHaveAttribute('aria-checked', 'false')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Restore a backup').setInputFiles(file)
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByRole('status')).toHaveText('Backup restored.')
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click()

  await expect(page.getByRole('checkbox', { name: 'Core & spine warm-up done' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('PR e1RM 280 lb')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Daily check-in' }).getByText(/219\.4 lb/)).toBeVisible()
  await tab(page, 'Weight').click()
  await expect(page.getByRole('region', { name: 'Benchmark logs' }).getByText(/1\.55 miles · VO2max 44\.5/)).toBeVisible()
  expect(errors).toEqual([])
})

test('time trials: enter the time on Today, see the VO2max estimate, and find it in the benchmarks', async ({ page }) => {
  const errors = await open(page)
  // The bundled plan has no time trials, so import one that does.
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  const testPlan = {
    format: 'durata-plan', version: 1, id: 'test-run', name: 'Test run', start: '2026-12-21', end: '2026-12-21', phases: [], weeks: [], targets: {}, workouts: {},
    days: [{ date: '2026-12-21', items: [{ type: 'run', title: '1.5-mile run test', detail: 'time trial', benchmark: 'run_1_5mi' }] }],
  }
  await sheet.getByLabel('Import a plan file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(testPlan)) })
  await sheet.getByRole('button', { name: 'Close' }).click()
  const run = page.getByRole('region', { name: '1.5-mile run test' })
  // The time box is there before the test is marked done.
  // A phone's number pad has no colon, so 11.30 means 11:30.
  await run.getByLabel('1.5-mile run test time').fill('11.30')
  await expect(run.getByText('= 11:30')).toBeVisible()
  await expect(run.getByText('VO2max ≈ 45.5')).toBeVisible()
  await expect(run.getByText('Saved to benchmarks')).toBeVisible()
  await expect(run.getByRole('checkbox', { name: '1.5-mile run test done' })).toHaveAttribute('aria-checked', 'true')
  // Fixing a typo replaces the entry instead of adding a second one.
  await run.getByLabel('1.5-mile run test time').fill('11,45')
  const s = await saved(page)
  expect(s.benchmark_logs).toEqual([expect.objectContaining({ date: '2026-12-21', type: 'run_1_5mi', value: 705, unit: 's', secondary: { est_vo2max: 44.6 } })])
  await tab(page, 'Weight').click()
  await expect(page.getByRole('region', { name: 'Benchmark logs' }).getByText(/11:45 · VO2max 44\.6/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Progress snapshot' }).getByText('44.6')).toBeVisible()
  // The 2k row from the Weight tab, as min.sec.
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await bm.getByLabel('Benchmark type').selectOption('row_2k')
  await bm.getByLabel('Benchmark value').fill('7.52')
  await expect(bm.getByText('= 7:52')).toBeVisible()
  await bm.getByRole('button', { name: 'Log' }).click()
  await expect(bm.getByText(/^Dec 21 · 7:52$/)).toBeVisible()
  expect(errors).toEqual([])
})

test('before the plan starts, Today says when it does', async ({ page }) => {
  await open(page, '2026-12-12T08:00:00')
  await expect(page.getByText('Weekly Strength & Conditioning starts Sat, Dec 19')).toBeVisible()
  await expect(page.getByText('In 7 days. Week 1 is on the Calendar tab.')).toBeVisible()
})

test('the one-off full-body session on Sat, Dec 19, before week 1', async ({ page }) => {
  const errors = await open(page, '2026-12-19T08:00:00')
  await page.getByRole('checkbox', { name: 'Warm-up done' }).click()
  const s = page.getByRole('region', { name: 'Full-body strength & mobility' })
  await expect(s.getByText(/0 of 12 exercises/)).toBeVisible()
  await s.getByRole('button', { name: /Jefferson curl/ }).click()
  await s.getByLabel('Jefferson curl set 1 weight').fill('25')
  await s.getByLabel('Jefferson curl set 1 reps').fill('8')
  await s.getByRole('checkbox', { name: 'Jefferson curl set 1 done' }).click()
  await expect(page.getByRole('checkbox', { name: 'Cool-down done' })).toBeVisible()
  expect((await saved(page)).set_logs[0]).toMatchObject({ date: '2026-12-19', exercise_key: 'jefferson_curl', weight_lb: 25, reps: 8 })
  expect(errors).toEqual([])
})

test('progression & auto-regulation: Ready to Progress badge, Progress Snapshot, and 1-tap Apply Modified Volume (-1/3 sets)', async ({ page }) => {
  const errors = await open(page, '2026-12-24T08:00:00')

  // Log today's check-in through the UI first so Zustand persists the hydrated store to durata-v2.
  const ci = page.getByRole('region', { name: 'Daily check-in' })
  await ci.getByRole('button', { name: /Daily check-in/ }).click()
  await ci.getByLabel('Check-in weight').fill('219.2')
  await ci.getByLabel('Back pain score').fill('3')

  // Seed baseline pain=0 on Dec 22, elevated back_pain=3 on Dec 23, and 5 × 5 on the Dec 21 deadlift (all reps hit).
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('durata-v2')!)
    raw.state.daily_checkins['2026-12-22'] = { date: '2026-12-22', weight_lb: 220, back_pain: 0, updated_at: '2026-12-22T07:00:00Z' }
    raw.state.daily_checkins['2026-12-23'] = { date: '2026-12-23', weight_lb: 219.5, back_pain: 3, updated_at: '2026-12-23T07:00:00Z' }
    raw.state.weights['2026-12-22'] = 220
    raw.state.weights['2026-12-23'] = 219.5
    raw.state.set_logs = [1, 2, 3, 4, 5].map((n) => ({
      id: `2026-12-21|trap_bar_deadlift|${n}`,
      workout_log_id: '2026-12-21',
      date: '2026-12-21',
      exercise_key: 'trap_bar_deadlift',
      exercise_name: 'Deadlift (trap bar)',
      set_number: n,
      weight_lb: 225,
      reps: 5,
      completed: true,
      logged_at: '2026-12-21T08:00:00Z',
    }))
    localStorage.setItem('durata-v2', JSON.stringify(raw))
  })
  await page.reload()

  // Spine/pain guardrail alert fires on Dec 24 with 1-tap Apply Modified Volume (-1/3 sets).
  const alerts = page.getByRole('region', { name: 'Auto-regulation alerts' })
  await expect(alerts.getByText('Spine / pain guardrail triggered')).toBeVisible()
  await alerts.getByRole('button', { name: 'Apply Modified Volume (-1/3 sets)' }).click()
  await expect(alerts.getByText('Modified volume active (-1/3 sets)')).toBeVisible()

  // Leg press day now reflects Modified volume (-1/3 sets) and cuts the ATG split squat from 4 to 3 sets.
  const legs = page.getByRole('region', { name: 'Leg press day' })
  await expect(legs.getByText(/Modified volume \(-1\/3 sets\)/)).toBeVisible()
  await legs.getByRole('button', { name: /ATG split squat/ }).click()
  await expect(legs.getByText(/3 work sets \(from 4\)/)).toBeVisible()

  // Navigate to Mon, Dec 21: the first lift shows the "Ready to Progress (+load)" signal.
  await page.getByRole('navigation', { name: 'This week' }).getByRole('button', { name: /Mon, Dec 21/ }).click()
  await expect(page.getByRole('region', { name: 'Deadlift day' }).getByText('Ready to Progress (+load)')).toBeVisible()

  // Weight tab shows Progress snapshot with 7-day avg weight and 20-min bike power W/kg after logging watts.
  await tab(page, 'Weight').click()
  const snap = page.getByRole('region', { name: 'Progress snapshot' })
  await expect(snap.getByText('219.6 lb')).toBeVisible()
  const bm = page.getByRole('region', { name: 'Benchmark logs' })
  await bm.getByLabel('Benchmark type').selectOption('bike_20min_watts')
  await bm.getByLabel('Benchmark value').fill('230')
  await bm.getByRole('button', { name: 'Log' }).click()
  await expect(snap.getByText('230 W')).toBeVisible()
  await expect(snap.getByText(/2\.31 W\/kg/)).toBeVisible()
  expect(errors).toEqual([])
})
