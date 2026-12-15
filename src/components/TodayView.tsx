import { useMemo, useState } from 'react'
import { daysBetween, dayNum, longDate } from '../lib/dates'
import { STATE_DOT, STATE_LABEL } from '../lib/dayStyle'
import { addDaysIso, dayOf, foodOn, phaseOf, routinesOn, targetOf, weekOf } from '../lib/plan'
import { evaluateAutoRegulationAlerts } from '../lib/progression'
import { dayState } from '../lib/progress'
import { routineDone, useActiveBlueprint, usePlan, useStore, workoutLogToDayLog } from '../lib/store'
import { AlertsBanner } from './AlertsBanner'
import { DaySummary } from './DaySummary'
import { FoodCard } from './FoodCard'
import { ActivityCard, StrengthCard } from './ItemCards'
import { RoutineCard } from './RoutineCard'
import { Sheet } from './Sheet'
import { Chevron, card, input, sectionTitle } from './ui'

const optNum = (t: string, max: number) => {
  const n = Number(t.trim())
  return t.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= max ? n : undefined
}

/** One day of the plan: what to do, check-in, auto-regulation alerts, non-destructive day shifting, and workout logging. */
export function TodayView({ date, setDate, today }: { date: string; setDate: (d: string) => void; today: string }) {
  const plan = usePlan()
  const blueprint = useActiveBlueprint()
  const workoutLogs = useStore((s) => s.workout_logs)
  const setLogs = useStore((s) => s.set_logs)
  const dailyCheckins = useStore((s) => s.daily_checkins)
  const checkin = dailyCheckins[date]
  const toggleRoutineLog = useStore((s) => s.toggleRoutineLog)
  const setDayNote = useStore((s) => s.setDayNote)
  const finishWorkoutDay = useStore((s) => s.finishWorkoutDay)
  const upsertCheckin = useStore((s) => s.upsertCheckin)
  const shiftDay = useStore((s) => s.shiftDay)
  const removeDayShift = useStore((s) => s.removeDayShift)
  const removeVolumeModifier = useStore((s) => s.removeVolumeModifier)

  const [shiftOpen, setShiftOpen] = useState(false)
  const [shiftTarget, setShiftTarget] = useState(addDaysIso(date, 1))
  const [shiftMode, setShiftMode] = useState<'swap' | 'move'>('swap')
  const [checkinOpen, setCheckinOpen] = useState(false)

  const day = dayOf(plan, date)
  const week = weekOf(plan, date)
  const phase = phaseOf(plan, date)
  const target = targetOf(plan, day)
  const wlog = workoutLogs[date]
  const weekStart = week?.start ?? addDaysIso(date, -((new Date(`${date}T12:00:00`).getDay() + 6) % 7))
  const toRace = plan.race ? daysBetween(today, plan.race.date) : null
  const activeShift = blueprint.adaptations?.day_shifts.find((s) => s.from_date === date || s.to_date === date)
  const activeVolMod = (blueprint.adaptations?.volume_modifiers ?? []).find((m) => m.week_start <= date && date <= m.week_end)

  const alerts = useMemo(
    () => evaluateAutoRegulationAlerts({ setLogs, dailyCheckins, blueprint, plan, asOfDate: date }),
    [setLogs, dailyCheckins, blueprint, plan, date],
  )

  const checkinSummary = checkin
    ? [
        checkin.weight_lb != null ? `${checkin.weight_lb} lb` : '',
        checkin.resting_hr_bpm != null ? `RHR ${checkin.resting_hr_bpm}` : '',
        checkin.back_pain != null ? `Back ${checkin.back_pain}/10` : '',
        checkin.shoulder_pain != null ? `Shoulder ${checkin.shoulder_pain}/10` : '',
        checkin.calories_eaten != null ? `${checkin.calories_eaten.toLocaleString()} kcal` : '',
      ].filter(Boolean).join(' · ')
    : ''

  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between gap-2">
        <button onClick={() => setDate(addDaysIso(date, -1))} aria-label="Previous day" className="hit rounded-full p-2 text-neutral-500"><Chevron dir="left" className="h-5 w-5" /></button>
        <div className="min-w-0 text-center">
          <h1 className="text-2xl">{date === today ? 'Today' : longDate(date)}</h1>
          <p className="num text-sm text-neutral-500">
            {[date === today ? longDate(date) : null, week ? `Week ${week.number} of ${plan.weeks.length}` : null, week?.test ? 'Test week' : week?.down ? 'Deload week' : null].filter(Boolean).join(' · ')}
          </p>
          {phase && <p className="text-xs text-neutral-500">{phase.name}</p>}
        </div>
        <button onClick={() => setDate(addDaysIso(date, 1))} aria-label="Next day" className="hit rounded-full p-2 text-neutral-500"><Chevron className="h-5 w-5" /></button>
      </header>

      <nav aria-label="This week" className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDaysIso(weekStart, i)
          const st = dayState(dayOf(plan, d), workoutLogToDayLog(workoutLogs[d]), today)
          const sel = d === date
          return (
            <button key={d} onClick={() => setDate(d)} aria-current={sel ? 'date' : undefined} aria-label={`${longDate(d)}, ${STATE_LABEL[st]}`}
              className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-xs ${sel ? 'bg-neutral-900 text-surface' : d === today ? 'bg-surface ring-1 ring-accent-ink' : 'bg-surface/60'}`}>
              <span className={sel ? 'opacity-80' : 'text-neutral-500'}>{'MTWTFSS'[i]}</span>
              <span className="num font-semibold">{dayNum(d)}</span>
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${STATE_DOT[st]}`} />
            </button>
          )
        })}
      </nav>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {date !== today && (
          <button onClick={() => setDate(today)} className="hit rounded-full bg-neutral-100 px-4 py-1.5 text-sm font-medium text-neutral-700">Back to today</button>
        )}
        {day && (
          <button onClick={() => { setShiftTarget(addDaysIso(date, 1)); setShiftOpen(true) }} className="hit rounded-full bg-neutral-100 px-3.5 py-1.5 text-xs font-medium text-neutral-600">
            Shift day
          </button>
        )}
        {activeShift && (
          <button onClick={() => removeDayShift(activeShift.id)} className="hit rounded-full bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent-ink">
            Undo shift ({activeShift.from_date.slice(5)} ↔ {activeShift.to_date.slice(5)})
          </button>
        )}
        {activeVolMod && !alerts.some((a) => a.id === 'pain_guardrail') && (
          <button onClick={() => removeVolumeModifier(activeVolMod.id)} className="hit rounded-full bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent-ink">
            Undo -1/3 sets
          </button>
        )}
      </div>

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
              <p className="text-lg font-semibold">{day.items.length === 0 && (!day.label || /^rest\b/i.test(day.label)) ? 'Rest day' : day.label}</p>
              {day.items.length === 0 && day.label && /^rest\b/i.test(day.label) && <p className="text-sm text-neutral-600">{day.label}</p>}
              {day.items.length === 0 && week && i0(date, week.start) && week.miles != null && <p className="num text-sm text-neutral-500">Run total this week: {week.miles} mi</p>}
            </div>
          )}
          {plan.race && date === plan.race.date && (
            <div className="rounded-3xl bg-neutral-900 p-4 text-surface">
              <p className="text-xs font-semibold uppercase tracking-wider opacity-70">{plan.race.label ?? 'Race day'}</p>
              <p className="text-xl font-bold">{plan.race.name}</p>
              {plan.race.detail && <p className="text-sm opacity-80">{plan.race.detail}</p>}
            </div>
          )}

          <AlertsBanner alerts={alerts} />

          <FoodCard target={target} {...foodOn(plan, day)} />

          <section aria-label="Daily check-in" className="rounded-2xl bg-surface/70 px-4 py-3 text-sm ring-1 ring-neutral-200/60">
            <button onClick={() => setCheckinOpen(!checkinOpen)} aria-expanded={checkinOpen} className="flex w-full items-center justify-between gap-2 text-left">
              <span className="min-w-0">
                <span className="font-semibold">Daily check-in</span>
                {checkinSummary && <span className="num ml-2 text-xs text-neutral-500">{checkinSummary}</span>}
              </span>
              <Chevron dir={checkinOpen ? 'up' : 'down'} className="h-4 w-4 shrink-0 text-neutral-500" />
            </button>
            {checkinOpen && (
              <div key={`ci-${date}`} className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-xs text-neutral-500">Weight (lb)
                  <input inputMode="decimal" aria-label="Check-in weight" defaultValue={checkin?.weight_lb ?? ''} placeholder="220.0"
                    onChange={(e) => upsertCheckin(date, { weight_lb: optNum(e.target.value, 700) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="text-xs text-neutral-500">Waist (in)
                  <input inputMode="decimal" aria-label="Check-in waist" defaultValue={checkin?.waist_in ?? ''} placeholder="36.0"
                    onChange={(e) => upsertCheckin(date, { waist_in: optNum(e.target.value, 100) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="text-xs text-neutral-500">Resting HR (bpm)
                  <input inputMode="numeric" aria-label="Check-in resting HR" defaultValue={checkin?.resting_hr_bpm ?? ''} placeholder="54"
                    onChange={(e) => upsertCheckin(date, { resting_hr_bpm: optNum(e.target.value, 220) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="text-xs text-neutral-500">Calories eaten
                  <input inputMode="numeric" aria-label="Check-in calories" defaultValue={checkin?.calories_eaten ?? ''} placeholder="2650"
                    onChange={(e) => upsertCheckin(date, { calories_eaten: optNum(e.target.value, 15000) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="text-xs text-neutral-500">Back pain (0–10)
                  <input inputMode="numeric" aria-label="Back pain score" defaultValue={checkin?.back_pain ?? ''} placeholder="0–10"
                    onChange={(e) => upsertCheckin(date, { back_pain: optNum(e.target.value, 10) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="text-xs text-neutral-500">Shoulder pain (0–10)
                  <input inputMode="numeric" aria-label="Shoulder pain score" defaultValue={checkin?.shoulder_pain ?? ''} placeholder="0–10"
                    onChange={(e) => upsertCheckin(date, { shoulder_pain: optNum(e.target.value, 10) })} className={`${input} mt-1 min-h-11`} />
                </label>
                <label className="col-span-2 mt-1 flex min-h-11 cursor-pointer items-center justify-between rounded-xl bg-neutral-100/80 px-3 text-xs font-medium text-neutral-700">
                  <span>Optional PM session completed</span>
                  <input type="checkbox" checked={!!checkin?.optional_pm_completed}
                    onChange={(e) => upsertCheckin(date, { optional_pm_completed: e.target.checked })} className="h-5 w-5" />
                </label>
              </div>
            )}
          </section>

          {wlog?.finished && day.items.length > 0 ? (
            <DaySummary plan={plan} date={date} />
          ) : (
            <>
              {routinesOn(plan, day).map(({ routine, index }) => (
                <RoutineCard key={`${plan.id}-${date}-r${index}`} routine={routine} done={routineDone(wlog, index)} onToggle={() => toggleRoutineLog(date, index)} />
              ))}
              {day.items.map((item, i) => {
                const Card = item.workout ? StrengthCard : ActivityCard
                return <Card key={`${plan.id}-${date}-${i}`} plan={plan} date={date} index={i} item={item} log={wlog?.items?.[i] ?? {}} />
              })}
              <section>
                <label htmlFor="day-note" className={sectionTitle}>Note</label>
                <textarea id="day-note" key={`${plan.id}-${date}`} defaultValue={wlog?.note ?? ''} rows={2} placeholder="How it went, back score, anything to remember"
                  onChange={(e) => setDayNote(date, e.target.value)}
                  className="w-full rounded-2xl bg-surface px-4 py-3 text-base outline-none ring-1 ring-neutral-200/60 placeholder:text-neutral-400" />
              </section>
              {day.items.length > 0 && (
                <button onClick={() => { finishWorkoutDay(date, day.items.length, 'done', (i) => !!day.items[i].optional); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                  className="w-full min-h-12 rounded-2xl bg-accent px-4 py-3 text-base font-semibold text-on-accent">
                  Workout done
                </button>
              )}
              {day.items.length > 0 && (
                <button onClick={() => { finishWorkoutDay(date, day.items.length, 'skipped'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                  className="w-full min-h-12 rounded-2xl bg-neutral-100 px-4 py-3 text-base font-semibold text-neutral-700">
                  Missed workout
                </button>
              )}
            </>
          )}
        </>
      )}
      {toRace != null && toRace > 0 && plan.race && <p className="num pt-2 text-center text-xs text-neutral-500">{toRace} days to {plan.race.name}</p>}

      {shiftOpen && (
        <Sheet title="Shift scheduled day" onClose={() => setShiftOpen(false)}>
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault()
            if (shiftTarget && shiftTarget !== date) {
              shiftDay({ fromDate: date, toDate: shiftTarget, mode: shiftMode })
              setShiftOpen(false)
            }
          }}>
            <p className="text-sm text-neutral-500">
              Reschedule <span className="font-semibold text-neutral-900">{longDate(date)}</span> without losing any logged history.
            </p>
            <div role="radiogroup" aria-label="Shift mode" className="grid grid-cols-2 gap-1.5">
              <button type="button" role="radio" aria-checked={shiftMode === 'swap'} onClick={() => setShiftMode('swap')}
                className={`min-h-11 rounded-2xl px-3 py-2 text-sm font-semibold ${shiftMode === 'swap' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
                Swap two days
              </button>
              <button type="button" role="radio" aria-checked={shiftMode === 'move'} onClick={() => setShiftMode('move')}
                className={`min-h-11 rounded-2xl px-3 py-2 text-sm font-semibold ${shiftMode === 'move' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
                Move (rest today)
              </button>
            </div>
            <label className="block text-xs text-neutral-500">Target date
              <input type="date" aria-label="Shift target date" value={shiftTarget} min={plan.start} max={plan.end}
                onChange={(e) => setShiftTarget(e.target.value)} className={`${input} mt-1 min-h-11`} />
            </label>
            <button type="submit" disabled={!shiftTarget || shiftTarget === date}
              className="min-h-12 w-full rounded-2xl bg-accent px-4 py-3 text-base font-semibold text-on-accent">
              Apply shift
            </button>
          </form>
        </Sheet>
      )}
    </div>
  )
}

const i0 = (date: string, weekStart: string) => date === weekStart
