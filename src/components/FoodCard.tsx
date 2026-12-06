import type { Meal, Target } from '../lib/plan'

/**
 * The day's diet, right on Today: the calorie and protein target, then what to eat. Shown, not tracked. Notes beyond
 * the first are a tap away, so the card stays short.
 */
export function FoodCard({ target, meals, notes }: { target?: Target; meals: Meal[]; notes: string[] }) {
  if (!target && !meals.length && !notes.length) return null
  const macros = target && [target.kcal != null ? `${target.kcal.toLocaleString()} kcal` : '', target.protein != null ? `${target.protein} g protein` : '',
    target.carbs != null ? `${target.carbs} g carbs` : '', target.fat != null ? `${target.fat} g fat` : ''].filter(Boolean).join(' · ')
  const [first, ...rest] = notes
  return (
    <section aria-label="Food" className="rounded-2xl bg-surface/70 px-4 py-3 text-sm ring-1 ring-neutral-200/60">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">Food{target?.label ? <span className="font-normal text-neutral-500"> · {target.label}</span> : null}</span>
        {macros && <span className="font-medium">{macros}</span>}
      </div>
      {target?.note && <p className="text-neutral-600">{target.note}</p>}
      {meals.length > 0 && (
        <dl className="mt-2 space-y-1">
          {meals.map((m) => (
            <div key={m.name} className="flex gap-2">
              <dt className="shrink-0 font-medium text-neutral-700">{m.name}</dt>
              {m.food && <dd className="text-neutral-600">{m.food}</dd>}
            </div>
          ))}
        </dl>
      )}
      {first && <p className="mt-2 text-neutral-500">{first}</p>}
      {rest.length > 0 && (
        <details className="mt-1 text-neutral-500">
          <summary className="cursor-pointer text-xs font-medium">More about food</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">{rest.map((n) => <li key={n}>{n}</li>)}</ul>
        </details>
      )}
    </section>
  )
}
