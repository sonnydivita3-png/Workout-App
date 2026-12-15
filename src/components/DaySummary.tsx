import { resolveExercisesForDay } from '../lib/importer'
import { itemLabel, typeColor } from '../lib/labels'
import { dayOf, routinesOn, weekOf, workoutOn, type Plan } from '../lib/plan'
import { formatDuration, pace } from '../lib/progress'
import { routineDone, useActiveBlueprint, useStore } from '../lib/store'
import { CheckIcon, card } from './ui'

/** A finished day, folded: what was done, with the numbers logged, and a way back in. */
export function DaySummary({ plan, date }: { plan: Plan; date: string }) {
  const blueprint = useActiveBlueprint()
  const log = useStore((s) => s.workout_logs[date])
  const reopenWorkoutDay = useStore((s) => s.reopenWorkoutDay)
  const day = dayOf(plan, date)!
  const week = weekOf(plan, date)
  const missed = day.items.every((_, i) => log?.items?.[i]?.status === 'skipped')

  return (
    <section className={card} aria-label="Workout summary">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-lg font-semibold">
          {missed
            ? <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-200 text-base font-bold text-neutral-600">–</span>
            : <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-on-accent"><CheckIcon className="h-4 w-4" /></span>}
          {missed ? 'Workout missed' : 'Workout done'}
        </p>
        <button onClick={() => reopenWorkoutDay(date)} className="hit rounded-full bg-neutral-100 px-4 py-1.5 text-sm font-medium text-neutral-700">Edit</button>
      </div>
      <ul className="space-y-1.5 text-sm">
        {routinesOn(plan, day).filter(({ index }) => routineDone(log, index)).map(({ routine, index }) => <li key={`r${index}`} className="text-neutral-600">✓ {routine.name}</li>)}
        {day.items.map((it, i) => {
          const l = log?.items?.[i]
          const skipped = l?.status === 'skipped'
          const found = it.workout ? workoutOn(plan, it.workout, date) : undefined
          const ex = found
            ? resolveExercisesForDay(found.version.exercises, {
                date,
                workoutKey: it.workout,
                futureSwaps: blueprint.adaptations?.exercise_swaps,
                adHocSwaps: log?.ad_hoc_swaps,
                volumeModifiers: blueprint.adaptations?.volume_modifiers,
                isDeload: !!week?.down,
              })
            : undefined
          const ticked = ex ? ex.filter((e) => l?.completed_exercises?.[e.exercise_key]).length : 0
          const details = [
            l?.miles != null ? `${l.miles} mi` : '',
            l?.minutes != null ? formatDuration(l.minutes) : '',
            pace(l?.miles, l?.minutes) ?? '',
            ex && ticked > 0 && ticked < ex.length ? `${ticked} of ${ex.length} exercises` : '',
          ].filter(Boolean).join(' · ')
          return (
            <li key={i} className={skipped ? 'text-neutral-500' : ''}>
              <span className={skipped && !missed ? 'line-through' : skipped ? '' : typeColor(it.type)}>{skipped ? '–' : '✓'} {itemLabel(it)}</span>
              {skipped && !missed && <span className="ml-1">(skipped)</span>}
              {details && !skipped && <span className="num block pl-4 text-neutral-500">{details}</span>}
            </li>
          )
        })}
      </ul>
      {log?.note && <p className="mt-2 whitespace-pre-line border-t border-neutral-200/70 pt-2 text-sm text-neutral-600">{log.note}</p>}
    </section>
  )
}
