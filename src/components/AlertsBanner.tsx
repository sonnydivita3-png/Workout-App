import type { AutoRegulationAlert } from '../lib/progression'
import { useActiveBlueprint, useStore } from '../lib/store'

/** Quiet, actionable auto-regulation alerts banner. Renders nothing when all guardrails are clear. */
export function AlertsBanner({ alerts }: { alerts: AutoRegulationAlert[] }) {
  const blueprint = useActiveBlueprint()
  const applyModifiedVolume = useStore((s) => s.applyModifiedVolume)
  const removeVolumeModifier = useStore((s) => s.removeVolumeModifier)

  if (!alerts.length) return null

  const modifiers = blueprint.adaptations?.volume_modifiers ?? []

  return (
    <section aria-label="Auto-regulation alerts" className="space-y-2">
      {alerts.map((alert) => {
        const activeMod = alert.action
          ? modifiers.find((m) => m.week_start === alert.action!.weekStart)
          : undefined
        const tone = alert.severity === 'warning'
          ? 'bg-red-50 ring-red-200 text-neutral-900'
          : 'bg-amber-50 ring-amber-700/30 text-neutral-900'

        return (
          <div key={alert.id} role="status" className={`rounded-3xl p-4 ring-1 ${tone}`}>
            <p className="text-sm font-semibold">{alert.title}</p>
            <p className="num mt-0.5 text-sm text-neutral-700">{alert.summary}</p>
            <p className="mt-1 text-sm font-medium text-neutral-900">{alert.recommendation}</p>
            {alert.action?.type === 'apply_modified_volume' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {activeMod ? (
                  <>
                    <span className="rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-accent-ink ring-1 ring-neutral-200/70">
                      Modified volume active (-1/3 sets)
                    </span>
                    <button onClick={() => removeVolumeModifier(activeMod.id)}
                      className="hit min-h-11 rounded-full bg-surface px-3.5 py-2 text-xs font-semibold text-neutral-700 ring-1 ring-neutral-200/70">
                      Undo modified volume
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => applyModifiedVolume(alert.action!.weekStart, alert.summary, alert.action!.factor)}
                    className="min-h-11 rounded-2xl bg-neutral-900 px-4 py-2 text-sm font-semibold text-surface"
                  >
                    {alert.action.label}
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
