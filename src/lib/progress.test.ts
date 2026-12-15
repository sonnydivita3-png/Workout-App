import { describe, expect, it } from 'vitest'
import raw from './fixtures/legacy-recomp.json'
import { makeBackup, readBackup } from './backup'
import { checkPlan, dayOf, type Plan } from './plan'
import { migrateSaved, type DayLog } from './store'
import { dayState, formatDuration, pace, parseDuration, weekAverage, weekMiles } from './progress'

const plan = (checkPlan(raw) as { plan: Plan }).plan
const tue = dayOf(plan, '2026-12-15')! // Cooper test, Upper A, then an optional PM walk

describe('how a day went', () => {
  it('is done, partly done, skipped, missed or still to do', () => {
    expect(dayState(tue, { items: { 0: { status: 'done' }, 1: { status: 'done' } } }, '2026-12-15')).toBe('done')
    expect(dayState(tue, { items: { 0: { status: 'done' } } }, '2026-12-15')).toBe('partial')
    expect(dayState(tue, { items: { 0: { status: 'skipped' }, 1: { status: 'skipped' } } }, '2026-12-17')).toBe('skipped')
    expect(dayState(tue, undefined, '2026-12-16')).toBe('missed')
    expect(dayState(tue, undefined, '2026-12-15')).toBe('open')
    expect(dayState({ date: '2026-12-15', items: [] }, undefined, '2026-12-16')).toBe('rest')
  })

  it('doesn’t need the optional PM session, unless it’s all the day has', () => {
    expect(tue.items[2]).toMatchObject({ title: 'PM: walk', optional: true })
    expect(dayState(tue, { items: { 0: { status: 'done' }, 1: { status: 'done' }, 2: { status: 'skipped' } } }, '2026-12-15')).toBe('done')
    expect(dayState(tue, { items: { 2: { status: 'done' } } }, '2026-12-15')).toBe('partial')
    const pmOnly = { date: '2026-12-15', items: [tue.items[2]] }
    expect(dayState(pmOnly, { items: { 0: { status: 'done' } } }, '2026-12-15')).toBe('done')
    expect(dayState(pmOnly, undefined, '2026-12-15')).toBe('open')
  })
})

describe('a week’s miles', () => {
  it('counts logged miles (this plan sets runs by time, so there are no planned miles)', () => {
    const logs: Record<string, DayLog> = {
      [`${plan.id}|2026-12-16`]: { items: { 2: { status: 'done' } } }, // PM easy run, no numbers
      [`${plan.id}|2026-12-14`]: { items: { 1: { status: 'done', miles: 4.3 } } },
      [`${plan.id}|2026-12-18`]: { items: { 0: { status: 'done', miles: 6.1 } } },
    }
    expect(weekMiles(plan, plan.weeks[0], logs)).toEqual({ planned: 0, done: 10.4 })
  })
})

describe('weigh-ins', () => {
  it('averages the week’s weigh-ins', () => {
    expect(weekAverage({ '2026-11-16': 219, '2026-11-18': 218.5, '2026-11-23': 210 }, '2026-11-16')).toBe(218.8)
    expect(weekAverage({}, '2026-11-16')).toBeNull()
  })
})

describe('times', () => {
  it('reads minutes or h:mm', () => {
    expect(parseDuration('45')).toBe(45)
    expect(parseDuration('1:12')).toBe(72)
    expect(parseDuration('1:12:30')).toBe(72.5)
    expect(parseDuration('1:7')).toBeNull()
    expect(parseDuration('')).toBeNull()
  })
  it('writes them back and works out the pace', () => {
    expect(formatDuration(72)).toBe('1:12')
    expect(formatDuration(45)).toBe('45 min')
    expect(pace(5, 60)).toBe('12:00 /mi')
    expect(pace(3, 35)).toBe('11:40 /mi')
    expect(pace(undefined, 30)).toBeNull()
  })
})

describe('backups', () => {
  it('round-trips the plan, log and weigh-ins', () => {
    const logs = { [`${plan.id}|2026-11-17`]: { items: { 0: { status: 'done' as const, ex: { 0: { done: true, sets: [{ lb: 135, reps: 5 }] } } } }, spine: true, note: 'Felt good', finished: true } }
    const r = readBackup(JSON.parse(JSON.stringify(makeBackup(plan, logs, { '2026-11-17': 219.4 }))))
    expect('backup' in r && r.backup).toMatchObject({ plan: { id: plan.id }, logs, weights: { '2026-11-17': 219.4 } })
  })
  it('drops anything strange', () => {
    const r = readBackup({ format: 'durata-backup', plan: null, weights: { '2026-11-17': -5, bad: 200, '2026-11-18': 'x' },
      logs: { __proto__x: {}, 'p|nope': {}, 'p|2026-11-17': { items: { 0: { status: 'maybe', miles: 1e9, ex: { 0: { sets: [{ lb: 'heavy', reps: 5 }] } } } }, note: 7 } } })
    expect('backup' in r && r.backup.version === 1 && r.backup.weights).toEqual({})
    expect('backup' in r && r.backup.version === 1 && r.backup.logs).toEqual({ 'p|2026-11-17': { items: { 0: { status: undefined, miles: undefined, minutes: undefined, ex: { 0: { done: undefined, sets: [{ lb: undefined, reps: 5 }] } } } }, spine: undefined, note: undefined, finished: undefined } })
    expect(readBackup({ format: 'other' })).toEqual({ error: expect.any(String) })
    expect(readBackup({ format: 'durata-backup', plan: { format: 'durata-plan' } })).toEqual({ error: expect.stringContaining('problems') })
  })
})

describe('saved data from the earlier calendars', () => {
  const K = (d: string) => `ice-age-50k-2027|2026-11-${d}`
  const run = { items: { 0: { status: 'done' as const } } }
  it('version 1 → 2 moved Thursday’s log to Friday, and 2 → 3 moves it back', () => {
    expect(migrateSaved({ logs: { [K('19')]: run, [K('17')]: { spine: true } } }, 1).logs).toEqual({ [K('19')]: run, [K('17')]: { spine: true } })
  })
  it('from version 2: Friday’s run and Strength B go back to Thursday, and the weekend swaps back', () => {
    const hike = { items: { 0: { status: 'done' as const } }, note: 'hike' }
    expect(migrateSaved({ logs: { [K('20')]: run, [K('21')]: hike } }, 2).logs).toEqual({ [K('19')]: run, [K('22')]: hike })
    // Thursday already logged: Friday's log stays where it is.
    expect(migrateSaved({ logs: { [K('19')]: { note: 'x' }, [K('20')]: run } }, 2).logs).toEqual({ [K('19')]: { note: 'x' }, [K('20')]: run })
    // Already on version 3: nothing moves.
    expect(migrateSaved({ logs: { [K('20')]: run } }, 3).logs).toEqual({ [K('20')]: run })
  })
})
