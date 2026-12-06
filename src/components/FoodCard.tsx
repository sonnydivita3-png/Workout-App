import { useState } from 'react'
import type { Meal, Target } from '../lib/plan'
import { Chevron } from './ui'

const OPEN_KEY = 'durata-food-open'
const readOpen = () => { try { return localStorage.getItem(OPEN_KEY) === '1' } catch { return false } }

/**
 * The day's diet, right on Today: the calorie and protein target, each meal with what this day adds to it, and the
 * ingredients a tap away (it stays open if you leave it open). Shown, not tracked.
 */
export function FoodCard({ target, meals, notes }: { target?: Target; meals: Meal[]; notes: string[] }) {
  const [open, setOpen] = useState(readOpen)
  if (!target && !meals.length) return null
  const toggle = () => {
    setOpen(!open)
    try { localStorage.setItem(OPEN_KEY, open ? '0' : '1') } catch { /* storage blocked */ }
  }
  const macros = target && [target.kcal != null ? `${target.kcal.toLocaleString()} kcal` : '', target.protein != null ? `${target.protein} g protein` : '',
    target.carbs != null ? `${target.carbs} g carbs` : '', target.fat != null ? `${target.fat} g fat` : ''].filter(Boolean).join(' · ')
  const hasFood = meals.some((m) => m.food)
  return (
    <section aria-label="Food" className="rounded-2xl bg-surface/70 px-4 py-3 text-sm ring-1 ring-neutral-200/60">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">Food{target?.label ? <span className="font-normal text-neutral-500"> · {target.label}</span> : null}</span>
        {macros && <span className="font-medium">{macros}</span>}
      </div>
      {target?.note && <p className="text-neutral-600">{target.note}</p>}
      {meals.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {meals.map((m) => (
            <li key={m.name}>
              <span className="font-medium text-neutral-800">{m.name}</span>
              {m.add && <span className="ml-1.5 font-semibold text-accent-ink">+ {m.add}</span>}
              {open && m.food && <span className="block text-neutral-500">{m.food}</span>}
            </li>
          ))}
        </ul>
      )}
      {(hasFood || notes.length > 0) && (
        <button onClick={toggle} aria-expanded={open} className="hit mt-2 flex items-center gap-1 text-xs font-medium text-neutral-500">
          {open ? 'Hide details' : 'What’s in each meal'} <Chevron dir={open ? 'up' : 'down'} className="h-3 w-3" />
        </button>
      )}
      {open && notes.length > 0 && (
        <details className="mt-2 text-neutral-500">
          <summary className="cursor-pointer text-xs font-medium">Food tips</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </details>
      )}
    </section>
  )
}
