import { useState } from 'react'
import { estimate1_5MileVo2max, formatMmSs, getExercisePR, getLastSetsBefore, parseMmSs } from '../lib/history'
import { resolveExercisesForDay, type ResolvedExercise } from '../lib/importer'
import { itemLabel, typeColor, typeDot } from '../lib/labels'
import { TIMED_BENCHMARKS, weekOf, workoutOn, type Plan, type PlanItem } from '../lib/plan'
import { checkDoubleProgression, detectLiftPlateau, getLastTimePerformance, getPrimaryExerciseKeys } from '../lib/progression'
import { formatDuration, pace, parseDuration } from '../lib/progress'
import type { WorkoutItemStatus } from '../lib/schema'
import { setLogId, useActiveBlueprint, useStore } from '../lib/store'
import { SwapExerciseSheet } from './SwapExerciseSheet'
import { CheckButton, Chevron, card, input } from './ui'

interface Props {
  plan: Plan
  date: string
  index: number
  item: PlanItem
  log: WorkoutItemStatus
}

const numOrUndef = (t: string) => {
  const n = Number(t.trim())
  return t.trim() && Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Done / Skip for an item, shared by every card. */
function StatusRow({ date, index, item, log, extra }: Props & { extra?: React.ReactNode }) {
  const updateWorkoutItem = useStore((s) => s.updateWorkoutItem)
  const done = log.status === 'done'
  const skipped = log.status === 'skipped'
  const set = (status?: WorkoutItemStatus['status']) => updateWorkoutItem(date, index, (l) => ({ ...l, status, title: item.title, type: item.type }))
  return (
    <div className="flex items-start gap-3">
      <CheckButton checked={done} onClick={() => set(done ? undefined : 'done')} label={`${item.title} done`} />
      <div className={`min-w-0 flex-1 ${skipped ? 'opacity-50' : ''}`}>
        <p className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold ${typeColor(item.type)} ${skipped ? 'line-through' : ''}`}>
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${typeDot(item.type)}`} />
          <span>{itemLabel(item)}</span>
          {item.optional && <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">Optional</span>}
        </p>
        {item.fuel && <p className="text-sm text-neutral-500">Fuel {item.fuel}</p>}
        {item.note && <p className="mt-0.5 text-sm text-neutral-500">{item.note}</p>}
        {extra}
      </div>
      <button onClick={() => set(skipped ? undefined : 'skipped')} aria-pressed={skipped}
        className={`hit shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${skipped ? 'bg-neutral-200 text-neutral-800' : 'text-neutral-500'}`}>
        {skipped ? 'Skipped' : 'Skip'}
      </button>
    </div>
  )
}

/** A run, hike, ride or race: done or skipped, and what it actually came to. */
export function ActivityCard(props: Props) {
  const { date, index, item, log } = props
  const updateWorkoutItem = useStore((s) => s.updateWorkoutItem)
  const hasMiles = item.type === 'run' || item.type === 'race' || item.miles != null
  const [miles, setMiles] = useState(log.miles != null ? String(log.miles) : '')
  const [time, setTime] = useState(log.minutes != null ? formatDuration(log.minutes).replace(' min', '') : '')
  const save = (patch: Partial<WorkoutItemStatus>) => updateWorkoutItem(date, index, (l) => ({ ...l, ...patch, title: item.title, type: item.type }))
  const p = pace(log.miles ?? (log.status === 'done' ? item.miles : undefined), log.minutes)
  if (item.benchmark) return <TimeTrialCard {...props} />
  return (
    <section className={card} aria-label={item.title}>
      <StatusRow {...props} />
      {log.status === 'done' && (
        <div className="mt-3 flex items-end gap-2 pl-12">
          {hasMiles && (
            <label className="w-24 text-xs text-neutral-500">Miles
              <input inputMode="decimal" value={miles} placeholder={item.miles != null ? String(item.miles) : ''} aria-label={`${item.title} miles`}
                onChange={(e) => { setMiles(e.target.value); save({ miles: numOrUndef(e.target.value) }) }} className={`${input} mt-1`} />
            </label>
          )}
          <label className="w-28 text-xs text-neutral-500">Time (h:mm)
            <input inputMode="numeric" value={time} placeholder={item.minutes != null ? formatDuration(item.minutes).replace(' min', '') : ''} aria-label={`${item.title} time`}
              onChange={(e) => { setTime(e.target.value); const m = parseDuration(e.target.value); save({ minutes: m ?? undefined }) }} className={`${input} mt-1`} />
          </label>
          {p && <p className="num pb-2 text-sm text-neutral-500">{p}</p>}
        </div>
      )}
    </section>
  )
}

/** A timed test (2,000 m row, 1.5-mile run, Murph): the time box shows right away; a time marks it done and saves the benchmark. */
function TimeTrialCard(props: Props) {
  const { date, index, item, log } = props
  const recordTimeTrial = useStore((s) => s.recordTimeTrial)
  const saved = useStore((s) => s.benchmark_logs.find((b) => b.date === date && b.type === item.benchmark))
  const [time, setTime] = useState(saved ? formatMmSs(saved.value) : log.minutes != null ? formatMmSs(log.minutes * 60) : '')
  const seconds = parseMmSs(time)
  const vo2 = item.benchmark === 'run_1_5mi' && seconds != null ? estimate1_5MileVo2max(seconds) : null
  return (
    <section className={card} aria-label={item.title}>
      <StatusRow {...props} />
      <div className="mt-3 flex items-end gap-3 pl-12">
        <label className="w-28 text-xs text-neutral-500">Your time (min.sec)
          <input inputMode="decimal" value={time} placeholder={item.benchmark ? TIMED_BENCHMARKS[item.benchmark].placeholder : ''} aria-label={`${item.title} time`}
            onChange={(e) => {
              setTime(e.target.value)
              const s = parseMmSs(e.target.value)
              if (s != null && item.benchmark) recordTimeTrial(date, index, { title: item.title, type: item.type, benchmark: item.benchmark }, s)
            }}
            className={`${input} mt-1`} />
        </label>
        {seconds != null && <p className="num pb-2 text-sm font-medium text-neutral-700">= {formatMmSs(seconds)}</p>}
        {vo2 != null && <p className="num pb-2 text-sm text-neutral-500">VO2max ≈ {vo2}</p>}
        {saved && <p className="pb-2 text-xs text-neutral-400">Saved to benchmarks</p>}
      </div>
    </section>
  )
}

/**
 * Structured strength or mobility workout card:
 * - Resolves exercises with non-destructive `today`/`future` swaps, deloads, and weekly volume modifiers.
 * - Shows canonical cross-program PR/e1RM, Last Time (weight, reps), Double Progression, and Plateau signals.
 * - Mobile-first <=2-tap set logging (weight, reps, 1-tap set completion) + superset tracking.
 */
export function StrengthCard(props: Props) {
  const { plan, date, index, item, log } = props
  const blueprint = useActiveBlueprint()
  const workoutLog = useStore((s) => s.workout_logs[date])
  const setLogs = useStore((s) => s.set_logs)
  const logSet = useStore((s) => s.logSet)
  const toggleExerciseDone = useStore((s) => s.toggleExerciseDone)
  const toggleSupersetDone = useStore((s) => s.toggleSupersetDone)
  const found = item.workout ? workoutOn(plan, item.workout, date) : undefined
  const week = weekOf(plan, date)
  const [open, setOpen] = useState<number | null>(null)
  const [showNotes, setShowNotes] = useState(false)
  const [swapTarget, setSwapTarget] = useState<ResolvedExercise | null>(null)

  if (!found) return <ActivityCard {...props} />
  const { workout, version } = found
  const exs = resolveExercisesForDay(version.exercises, {
    date,
    workoutKey: item.workout,
    futureSwaps: blueprint.adaptations?.exercise_swaps,
    adHocSwaps: workoutLog?.ad_hoc_swaps,
    volumeModifiers: blueprint.adaptations?.volume_modifiers,
    isDeload: !!week?.down,
  })
  const hasVolumeMod = exs.some((e) => e.volumeModified)
  const primaryKeys = new Set(getPrimaryExerciseKeys(blueprint, plan))
  const allKeys = exs.map((e) => e.exercise_key)
  const completedMap = log.completed_exercises ?? {}
  const doneCount = exs.filter((e) => completedMap[e.exercise_key]).length

  const supersets = [...new Set(exs.map((e) => e.superset_group).filter((g): g is string => !!g))]

  const setMap = new Map(setLogs.filter((s) => s.date === date).map((s) => [s.id, s]))
  const notes = [...(version.note ? [version.note] : []), ...(workout.notes ?? [])]

  return (
    <section className={card} aria-label={item.title}>
      <StatusRow {...props} extra={
        <p className="num text-sm text-neutral-500">
          {[workout.focus, version.label, week?.down ? 'Deload' : '', hasVolumeMod ? 'Modified volume (-1/3 sets)' : '', `${doneCount} of ${exs.length} exercises`].filter(Boolean).join(' · ')}
        </p>
      } />

      {supersets.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 pl-12">
          {supersets.map((group) => {
            const ssDone = !!log.superset_completed?.[group]
            return (
              <button key={group} onClick={() => toggleSupersetDone(date, index, group)} aria-pressed={ssDone}
                className={`hit rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ssDone ? 'bg-accent/20 text-accent-ink ring-accent/60' : 'bg-neutral-100 text-neutral-600 ring-neutral-200/70'}`}>
                {ssDone ? `✓ ${group}` : group}
              </button>
            )
          })}
        </div>
      )}

      <ul className="mt-3 divide-y divide-neutral-200/70">
        {exs.map((e, i) => {
          const isDone = !!completedMap[e.exercise_key]
          const expanded = open === i
          const pr = getExercisePR(setLogs, e.exercise_key)
          const prevSets = getLastSetsBefore(setLogs, e.exercise_key, date)
          const lastTime = getLastTimePerformance(setLogs, e.exercise_key, date)
          const dp = checkDoubleProgression(setLogs, {
            exerciseKey: e.exercise_key,
            prescribedSets: e.sets,
            prescription: e.prescription,
            asOfDate: date,
          })
          const plateau = primaryKeys.has(e.exercise_key)
            ? detectLiftPlateau(setLogs, e.exercise_key, { asOfDate: date, stallGuidance: blueprint.auto_regulation_rules?.stalled_lift })
            : { stalled: false, exercise_key: e.exercise_key, weeksStalled: 0 }
          const todaySets = Array.from({ length: e.sets }, (_, s) => setMap.get(setLogId(date, e.exercise_key, s + 1)))
          const hasLogged = todaySets.some((s) => s?.completed || s?.weight_lb != null || s?.reps != null)

          return (
            <li key={`${e.original_exercise_key}-${i}`} className="py-2.5">
              <div className="flex items-center gap-3">
                <CheckButton
                  checked={isDone}
                  onClick={() => toggleExerciseDone({ date, itemIndex: index, exerciseKey: e.exercise_key, allExerciseKeys: allKeys })}
                  label={`${e.name} done`}
                  size="h-7 w-7"
                />
                <button onClick={() => setOpen(expanded ? null : i)} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                  <span className="min-w-0">
                    <span className={`block text-sm ${isDone ? 'text-neutral-500' : 'font-medium text-neutral-900'}`}>
                      {e.name}
                    </span>
                    <span className="num flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500">
                      {e.swapped && <span className="text-accent-ink">Swapped ({e.swapped.scope})</span>}
                      {dp.ready && (
                        <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                          {dp.signal}
                        </span>
                      )}
                      {plateau.stalled && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                          Stalled {plateau.weeksStalled} wks
                        </span>
                      )}
                      {pr.bestE1rm != null && <span>PR e1RM {pr.bestE1rm} lb</span>}
                      {lastTime?.summary && <span>Last {lastTime.summary}</span>}
                    </span>
                  </span>
                  <span className="num flex shrink-0 items-center gap-1 text-sm text-neutral-500">
                    {e.volumeModified ? `${e.sets} sets` : e.prescription}
                    {hasLogged && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="weights logged" />}
                    <Chevron dir={expanded ? 'up' : 'down'} className="h-3.5 w-3.5" />
                  </span>
                </button>
              </div>

              {expanded && (
                <div className="mt-2.5 space-y-2 pl-10">
                  {e.note && <p className="whitespace-pre-line text-xs leading-relaxed text-neutral-500">{e.note}</p>}
                  {plateau.stalled && plateau.guidance && (
                    <p className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700">
                      Plateau ({plateau.weeksStalled} wks): {plateau.guidance}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="num text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                      {e.sets} work {e.sets === 1 ? 'set' : 'sets'}{e.volumeModified ? ` (from ${e.volumeModified.originalSets})` : ''}
                    </span>
                    <button onClick={() => setSwapTarget(e)} className="hit rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-700">
                      Swap
                    </button>
                  </div>

                  {Array.from({ length: e.sets }, (_, s) => {
                    const entry = todaySets[s]
                    const prev = prevSets[s] ?? prevSets[0]
                    const setNum = s + 1
                    const completeTap = () => {
                      const nextDone = !entry?.completed
                      logSet({
                        date,
                        exerciseKey: e.exercise_key,
                        exerciseName: e.name,
                        setNumber: setNum,
                        weightLb: entry?.weight_lb ?? prev?.weight_lb,
                        reps: entry?.reps ?? prev?.reps,
                        completed: nextDone,
                        supersetGroup: e.superset_group,
                        swappedFrom: e.swapped ? e.original_exercise_key : undefined,
                      })
                    }
                    return (
                      <div key={`${e.exercise_key}-${s}`} className="flex items-center gap-1.5 text-sm">
                        <span className="num w-9 shrink-0 whitespace-nowrap text-xs font-medium text-neutral-500">S{setNum}</span>
                        <input
                          inputMode="decimal"
                          aria-label={`${e.name} set ${setNum} weight`}
                          placeholder={prev?.weight_lb != null ? String(prev.weight_lb) : 'lb'}
                          defaultValue={entry?.weight_lb ?? ''}
                          onChange={(ev) => logSet({
                            date,
                            exerciseKey: e.exercise_key,
                            exerciseName: e.name,
                            setNumber: setNum,
                            weightLb: numOrUndef(ev.target.value),
                            supersetGroup: e.superset_group,
                            swappedFrom: e.swapped ? e.original_exercise_key : undefined,
                          })}
                          className={`${input} min-h-11 w-20 py-1.5`}
                        />
                        <span className="text-neutral-400">×</span>
                        <input
                          inputMode="numeric"
                          aria-label={`${e.name} set ${setNum} reps`}
                          placeholder={prev?.reps != null ? String(prev.reps) : 'reps'}
                          defaultValue={entry?.reps ?? ''}
                          onChange={(ev) => logSet({
                            date,
                            exerciseKey: e.exercise_key,
                            exerciseName: e.name,
                            setNumber: setNum,
                            reps: numOrUndef(ev.target.value),
                            supersetGroup: e.superset_group,
                            swappedFrom: e.swapped ? e.original_exercise_key : undefined,
                          })}
                          className={`${input} min-h-11 w-16 py-1.5`}
                        />
                        <CheckButton checked={!!entry?.completed} onClick={completeTap} label={`${e.name} set ${setNum} done`} size="h-9 w-9" />
                      </div>
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {notes.length > 0 && (
        <div className="mt-2">
          <button onClick={() => setShowNotes(!showNotes)} aria-expanded={showNotes} className="hit flex items-center gap-1 text-xs font-medium text-neutral-500">
            How to lift <Chevron dir={showNotes ? 'up' : 'down'} className="h-3 w-3" />
          </button>
          {showNotes && <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-neutral-600">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </div>
      )}

      {swapTarget && (
        <SwapExerciseSheet
          date={date}
          workoutKey={item.workout}
          fromExerciseKey={swapTarget.original_exercise_key}
          fromExerciseName={swapTarget.name}
          defaultSets={swapTarget.sets}
          onClose={() => setSwapTarget(null)}
        />
      )}
    </section>
  )
}
