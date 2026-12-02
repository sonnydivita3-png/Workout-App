import { daysBetween, dayNum, longDate } from '../lib/dates'
import { addDaysIso, dayOf, phaseOf, routinesOn, targetOf, weekOf } from '../lib/plan'
import { dayState } from '../lib/progress'
import { STATE_DOT, STATE_LABEL } from '../lib/dayStyle'
import { finishDay, logKey, routineDone, toggleRoutine, usePlan, useStore } from '../lib/store'
import { ActivityCard, StrengthCard } from './ItemCards'
import { DaySummary } from './DaySummary'
import { RoutineCard } from './RoutineCard'
import { Chevron, card, sectionTitle } from './ui'
import { targetLine } from '../lib/labels'

/** One day of the plan: what to do, checked off as it's done. */
export function TodayView({ date, setDate, today }: { date: string; setDate: (d: string) => void; today: string }) {
  const plan = usePlan()
  const logs = useStore((s) => s.logs)
  const updateDay = useStore((s) => s.updateDay)
  const day = dayOf(plan, date)
  const week = weekOf(plan, date)
  const phase = phaseOf(plan, date)
  const target = targetOf(plan, day)
  const log = logs[logKey(plan.id, date)] ?? {}
  const weekStart = week?.start ?? addDaysIso(date, -((new Date(`${date}T12:00:00`).getDay() + 6) % 7))
  const toRace = plan.race ? daysBetween(today, plan.race.date) : null

  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between gap-2">
        <button onClick={() => setDate(addDaysIso(date, -1))} aria-label="Previous day" className="hit rounded-full p-2 text-neutral-500"><Chevron dir="left" className="h-5 w-5" /></button>
        <div className="min-w-0 text-center">
          <h1 className="text-2xl">{date === today ? 'Today' : longDate(date)}</h1>
          <p className="text-sm text-neutral-500">
            {[date === today ? longDate(date) : null, week ? `Week ${week.number} of ${plan.weeks.length}` : null, week?.test ? 'Test week' : week?.down ? 'Down week' : null].filter(Boolean).join(' · ')}
          </p>
          {phase && <p className="text-xs text-neutral-500">{phase.name}</p>}
        </div>
        <button onClick={() => setDate(addDaysIso(date, 1))} aria-label="Next day" className="hit rounded-full p-2 text-neutral-500"><Chevron className="h-5 w-5" /></button>
      </header>

      <nav aria-label="This week" className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDaysIso(weekStart, i)
          const st = dayState(dayOf(plan, d), logs[logKey(plan.id, d)], today)
          const sel = d === date
          return (
            <button key={d} onClick={() => setDate(d)} aria-current={sel ? 'date' : undefined} aria-label={`${longDate(d)}, ${STATE_LABEL[st]}`}
              className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-xs ${sel ? 'bg-neutral-900 text-surface' : d === today ? 'bg-surface ring-1 ring-accent-ink' : 'bg-surface/60'}`}>
              <span className={sel ? 'opacity-80' : 'text-neutral-500'}>{'MTWTFSS'[i]}</span>
              <span className="font-semibold">{dayNum(d)}</span>
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${STATE_DOT[st]}`} />
            </button>
          )
        })}
      </nav>

      {date !== today && (
        <button onClick={() => setDate(today)} className="mx-auto block rounded-full bg-neutral-100 px-4 py-1.5 text-sm font-medium text-neutral-700">Back to today</button>
      )}

      {!day ? (
        <div className={card}>
          {date < plan.start ? (
            <>
              <p className="font-medium">{plan.name} starts {longDate(plan.start)}</p>
              <p className="text-sm text-neutral-500">{daysBetween(date, plan.start) === 1 ? 'Tomorrow' : `In ${daysBetween(date, plan.start)} days`}. Week 1 is on the Calendar tab.</p>
            </>
          ) : (
            <>
              <p className="font-medium">Not part of the plan</p>
              <p className="text-sm text-neutral-500">{plan.name} ran {longDate(plan.start)} to {longDate(plan.end)}.</p>
            </>
          )}
        </div>
      ) : (
        <>
          {(day.label || day.items.length === 0) && (
            <div className={card}>
              {/* A day off is a rest day; other empty days (a bridge week, recovery) go by their own label. */}
              <p className="text-lg font-semibold">{day.items.length === 0 && (!day.label || /^rest\b/i.test(day.label)) ? 'Rest day' : day.label}</p>
              {day.items.length === 0 && day.label && /^rest\b/i.test(day.label) && <p className="text-sm text-neutral-600">{day.label}</p>}
              {day.items.length === 0 && week && i0(date, week.start) && week.miles != null && <p className="text-sm text-neutral-500">Run total this week: {week.miles} mi</p>}
            </div>
          )}
          {plan.race && date === plan.race.date && (
            <div className="rounded-3xl bg-neutral-900 p-4 text-surface">
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70">{plan.race.label ?? 'Race day'}</p>
              <p className="text-xl font-bold">{plan.race.name}</p>
              {plan.race.detail && <p className="text-sm opacity-80">{plan.race.detail}</p>}
            </div>
          )}
          {target && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface/70 px-4 py-2.5 text-sm ring-1 ring-neutral-200/60">
              <span className="text-neutral-500">{target.label ?? 'Target'}</span>
              <span className="text-right font-medium">{targetLine(target)}</span>
            </div>
          )}
          {log.finished && day.items.length > 0 ? (
            <DaySummary plan={plan} date={date} />
          ) : (
          <>
          {routinesOn(plan, day).map(({ routine, index }) => (
            <RoutineCard key={`${date}-r${index}`} routine={routine} done={routineDone(log, index)} onToggle={() => toggleRoutine(plan.id, date, index)} />
          ))}
          {day.items.map((item, i) => {
            const Card = item.type === 'strength' && item.workout ? StrengthCard : ActivityCard
            // Keyed by date so fields start fresh on another day.
            return <Card key={`${date}-${i}`} plan={plan} date={date} index={i} item={item} log={log.items?.[i] ?? {}} />
          })}
          <section>
            <label htmlFor="day-note" className={sectionTitle}>Note</label>
            <textarea id="day-note" key={date} defaultValue={log.note ?? ''} rows={2} placeholder="How it went, back score, anything to remember"
              onChange={(e) => updateDay(plan.id, date, (d) => ({ ...d, note: e.target.value || undefined }))}
              className="w-full rounded-2xl bg-surface px-4 py-3 text-base outline-none ring-1 ring-neutral-200/60 placeholder:text-neutral-400" />
          </section>
          {day.items.length > 0 && (
            <button onClick={() => { finishDay(plan.id, date, day.items.length); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              className="w-full min-h-12 rounded-2xl bg-accent px-4 py-3 text-base font-semibold text-on-accent">
              Workout done
            </button>
          )}
          {day.items.length > 0 && (
            <button onClick={() => { finishDay(plan.id, date, day.items.length, 'skipped'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              className="w-full min-h-12 rounded-2xl bg-neutral-100 px-4 py-3 text-base font-semibold text-neutral-700">
              Missed workout
            </button>
          )}
          </>
          )}
        </>
      )}
      {toRace != null && toRace > 0 && plan.race && <p className="pt-2 text-center text-xs text-neutral-500">{toRace} days to {plan.race.name}</p>}
    </div>
  )
}

/** Is this the week's first day (where the printed plan shows the week's run total)? */
const i0 = (date: string, weekStart: string) => date === weekStart
