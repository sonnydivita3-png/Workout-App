import { useState } from 'react'
import { normalizeExerciseKey } from '../lib/exercises'
import { useStore } from '../lib/store'
import { Sheet } from './Sheet'
import { input, sectionTitle } from './ui'

interface Props {
  date: string
  workoutKey?: string
  fromExerciseKey: string
  fromExerciseName: string
  defaultSets: number
  onClose: () => void
}

/** Non-destructive mid-plan exercise swap sheet: replace for today only or all future weeks. */
export function SwapExerciseSheet({ date, workoutKey, fromExerciseKey, fromExerciseName, defaultSets, onClose }: Props) {
  const exercises = useStore((s) => s.exercises)
  const swapExercise = useStore((s) => s.swapExercise)
  const [scope, setScope] = useState<'today' | 'future'>('today')
  const [query, setQuery] = useState('')
  const [customName, setCustomName] = useState('')

  const allExercises = Object.values(exercises)
    .filter((ex) => ex.exercise_key !== fromExerciseKey)
    .sort((a, b) => a.name.localeCompare(b.name))

  const q = query.trim().toLowerCase()
  const filtered = q
    ? allExercises.filter((ex) => ex.name.toLowerCase().includes(q) || ex.muscle_groups.some((m) => m.toLowerCase().includes(q)) || ex.exercise_key.includes(q))
    : allExercises.slice(0, 12)

  const applySwap = (toKey: string, toName: string) => {
    swapExercise({
      date,
      scope,
      workoutKey,
      fromExerciseKey,
      toExerciseKey: toKey,
      toExerciseName: toName,
      sets: defaultSets,
    })
    onClose()
  }

  return (
    <Sheet title="Swap exercise" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-neutral-500">
          Replacing <span className="font-semibold text-neutral-900">{fromExerciseName}</span>. Prior logged sessions stay intact.
        </p>

        <div>
          <p className={sectionTitle}>Apply to</p>
          <div role="radiogroup" aria-label="Swap scope" className="grid grid-cols-2 gap-1.5">
            <button role="radio" aria-checked={scope === 'today'} onClick={() => setScope('today')}
              className={`min-h-11 rounded-2xl px-3 py-2 text-sm font-semibold ${scope === 'today' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
              Today only
            </button>
            <button role="radio" aria-checked={scope === 'future'} onClick={() => setScope('future')}
              className={`min-h-11 rounded-2xl px-3 py-2 text-sm font-semibold ${scope === 'future' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
              All future weeks
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="swap-search" className={sectionTitle}>Choose from exercise library</label>
          <input id="swap-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by exercise or muscle group" className={input} />
          <ul className="mt-2 max-h-56 divide-y divide-neutral-200/70 overflow-y-auto rounded-2xl ring-1 ring-neutral-200/70">
            {filtered.map((ex) => (
              <li key={ex.exercise_key}>
                <button onClick={() => applySwap(ex.exercise_key, ex.name)} className="flex min-h-12 w-full flex-col items-start gap-0.5 px-3.5 py-2.5 text-left hover:bg-neutral-100/70">
                  <span className="text-sm font-medium text-neutral-900">{ex.name}</span>
                  {ex.muscle_groups.length > 0 && <span className="text-xs text-neutral-500">{ex.muscle_groups.slice(0, 4).join(' · ')}</span>}
                </button>
              </li>
            ))}
            {filtered.length === 0 && <li className="px-3.5 py-3 text-sm text-neutral-500">No matching exercises in library.</li>}
          </ul>
        </div>

        <form className="space-y-2 border-t border-neutral-200/70 pt-3" onSubmit={(e) => {
          e.preventDefault()
          const name = customName.trim()
          if (!name) return
          applySwap(normalizeExerciseKey(name), name)
        }}>
          <label htmlFor="swap-custom" className={sectionTitle}>Or enter a custom exercise</label>
          <div className="flex gap-2">
            <input id="swap-custom" value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="e.g. Dumbbell goblet squat" className={`${input} flex-1`} />
            <button type="submit" disabled={!customName.trim()} className="min-h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
              Use
            </button>
          </div>
        </form>
      </div>
    </Sheet>
  )
}
