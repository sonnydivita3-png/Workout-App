import { useState } from 'react'
import type { Routine } from '../lib/plan'
import { CheckButton, Chevron, card } from './ui'

/** A routine on a day: checked off as one, its steps a tap away. */
export function RoutineCard({ routine, done, onToggle }: { routine: Routine; done: boolean; onToggle: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section className={card} aria-label={routine.name}>
      <div className="flex items-center gap-3">
        <CheckButton checked={done} onClick={onToggle} label={`${routine.name} done`} />
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center justify-between text-left">
          <span>
            <span className="block font-semibold">{routine.name}{routine.minutes ? ` · ${routine.minutes} min` : ''}</span>
            {routine.when && <span className="block text-sm text-neutral-500">{routine.when}</span>}
          </span>
          <Chevron dir={open ? 'up' : 'down'} className="h-4 w-4 text-neutral-500" />
        </button>
      </div>
      {open && <ol className="mt-3 list-decimal space-y-1 pl-16 text-sm text-neutral-700">{routine.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
    </section>
  )
}
