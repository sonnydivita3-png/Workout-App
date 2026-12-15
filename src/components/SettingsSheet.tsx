import { useState, type DragEvent } from 'react'
import formatGuide from '../../docs/plan-format.md?raw'
import { checkUpdateNow } from '../lib/appUpdate'
import { makeBackupV2, readBackup } from '../lib/backup'
import { buildCoachingSnapshot } from '../lib/coachingExport'
import { longDate, todayIso } from '../lib/dates'
import { downloadJson, readJsonFile } from '../lib/download'
import { useActiveBlueprint, usePlan, useStore, type Theme } from '../lib/store'
import { APP_VERSION } from '../lib/version'
import { Sheet } from './Sheet'
import { sectionTitle } from './ui'

type Msg = { ok: boolean; text: string } | null

const row = 'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-1 py-2 text-left text-sm font-medium'
const fileRow = `${row} cursor-pointer`

/** Program blueprints (active/archived/draft), drag-and-drop JSON importer, 4-layer backups, and theme. */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const plan = usePlan()
  const activeBlueprint = useActiveBlueprint()
  const {
    exercises,
    programs,
    activeProgramId,
    workout_logs,
    set_logs,
    daily_checkins,
    benchmark_logs,
    theme,
    importProgram,
    activateProgram,
    setTheme,
    restore,
    restoreV2,
  } = useStore()
  const [msg, setMsg] = useState<Msg>(null)
  const [importMode, setImportMode] = useState<'activate' | 'draft'>('activate')
  const [dragging, setDragging] = useState(false)

  const programList = Object.values(programs).sort((a, b) => {
    const rank = { active: 0, draft: 1, archived: 2 }
    return rank[a.status] - rank[b.status] || b.imported_at.localeCompare(a.imported_at)
  })
  const loggedDays = Object.keys(workout_logs).length

  const handleImportFile = async (file?: File) => {
    if (!file) return
    try {
      const raw = await readJsonFile(file)
      const res = importProgram(raw, importMode)
      if (!res.ok) {
        return setMsg({ ok: false, text: `This plan file has problems:\n• ${res.errors.join('\n• ')}` })
      }
      const action = importMode === 'activate' ? 'Now following' : 'Saved draft'
      setMsg({ ok: true, text: `${action} “${res.blueprint.name}” (v${res.blueprint.version}): ${res.blueprint.duration_weeks} weeks. Prior history kept.` })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) void handleImportFile(file)
  }

  const switchProgram = (id: string) => {
    const next = programs[id]
    if (!next || id === activeProgramId) return
    if (!confirm(`Switch active program to “${next.name}” (${longDate(next.start_date)} to ${longDate(next.end_date)})? All logged workouts, PRs, and check-ins stay intact.`)) return
    activateProgram(id)
    setMsg({ ok: true, text: `Now following “${next.name}” (v${next.version}).` })
  }

  const importBackup = async (file?: File) => {
    if (!file) return
    try {
      const r = readBackup(await readJsonFile(file))
      if ('error' in r) return setMsg({ ok: false, text: r.error })
      if (r.backup.version === 2) {
        const n = Object.keys(r.backup.workout_logs).length
        const sets = r.backup.set_logs.length
        if (!confirm(`Restore v2 backup${r.backup.exportedAt ? ` from ${longDate(r.backup.exportedAt.slice(0, 10))}` : ''}? (${n} workout days, ${sets} sets, ${Object.keys(r.backup.daily_checkins).length} check-ins)`)) return
        restoreV2(r.backup)
      } else {
        const n = Object.keys(r.backup.logs).length
        if (!confirm(`Replace everything on this phone with this backup${r.backup.exportedAt ? ` from ${longDate(r.backup.exportedAt.slice(0, 10))}` : ''}? (${n} logged days, ${Object.keys(r.backup.weights).length} weigh-ins)`)) return
        restore(r.backup)
      }
      setMsg({ ok: true, text: 'Backup restored.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  const exportCoachingSnapshot = () => {
    const asOf = todayIso()
    const snapshot = buildCoachingSnapshot({
      exercises,
      blueprint: activeBlueprint,
      plan,
      workoutLogs: workout_logs,
      setLogs: set_logs,
      dailyCheckins: daily_checkins,
      benchmarkLogs: benchmark_logs,
      asOfDate: asOf,
    })
    downloadJson(`durata-coaching-snapshot-${asOf}.json`, snapshot)
    setMsg({ ok: true, text: `Coaching snapshot exported (${snapshot.lift_progression.length} lifts, ${snapshot.auto_regulation_flags.length} alerts).` })
  }

  const copyGuide = async () => {
    try {
      await navigator.clipboard.writeText(formatGuide)
      setMsg({ ok: true, text: 'Copied. Paste it with your new plan to generate a Durata plan file.' })
    } catch {
      downloadJson('durata-plan-format.md', formatGuide)
    }
  }

  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="space-y-5">
        <section>
          <p className={sectionTitle}>Programs</p>
          <p className="font-semibold">{plan.name}</p>
          <p className="num text-sm text-neutral-500">
            v{activeBlueprint.version} · {longDate(plan.start)} to {longDate(plan.end)} · {plan.days.length} days · {loggedDays} logged days · {set_logs.length} sets
          </p>

          <div role="radiogroup" aria-label="Programs" className="mt-3 space-y-2">
            {programList.map((p) => {
              const active = p.id === activeProgramId
              return (
                <button key={p.id} role="radio" aria-checked={active} onClick={() => switchProgram(p.id)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-1 ${active ? 'bg-accent/15 ring-accent/60' : 'bg-neutral-100/70 ring-neutral-200/70'}`}>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{p.name}</span>
                    <span className="num block text-xs text-neutral-500">
                      v{p.version} · {p.duration_weeks} wks · {longDate(p.start_date)} – {longDate(p.end_date)}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${active ? 'bg-accent text-on-accent' : 'bg-surface text-neutral-600'}`}>
                    {p.status}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Import Program JSON</p>
            <div role="radiogroup" aria-label="Import mode" className="flex gap-1 text-xs">
              <button type="button" role="radio" aria-checked={importMode === 'activate'} onClick={() => setImportMode('activate')}
                className={`rounded-full px-2.5 py-1 font-medium ${importMode === 'activate' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
                Activate
              </button>
              <button type="button" role="radio" aria-checked={importMode === 'draft'} onClick={() => setImportMode('draft')}
                className={`rounded-full px-2.5 py-1 font-medium ${importMode === 'draft' ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>
                Draft
              </button>
            </div>
          </div>

          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-3 text-center text-sm transition-colors ${dragging ? 'border-accent-ink bg-accent/10' : 'border-neutral-300 bg-neutral-100/50'}`}
          >
            <span className="font-medium text-neutral-800">Drop a program .json file or tap to browse</span>
            <span className="mt-0.5 text-xs text-neutral-500">Supports Durata v1.1 blueprints & legacy plans · Never overwrites logs</span>
            <input type="file" accept="application/json,.json" className="sr-only" aria-label="Import a plan file"
              onChange={(e) => { void handleImportFile(e.target.files?.[0]); e.target.value = '' }} />
          </label>

          <div className="mt-2 divide-y divide-neutral-200/70">
            <button onClick={() => void copyGuide()} className={row}>Copy the plan format guide<span className="text-neutral-400">Copy</span></button>
          </div>
        </section>

        {msg && <p role="status" className={`whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

        <section>
          <p className={sectionTitle}>Coaching & Full Backup</p>
          <p className="mb-1 text-sm text-neutral-500">Export a compact AI coaching summary, or export/restore 100% of your programs, sets, and check-ins.</p>
          <div className="divide-y divide-neutral-200/70">
            <button onClick={exportCoachingSnapshot} className={row}>
              Export Coaching Snapshot (JSON)<span className="text-neutral-400">.json</span>
            </button>
            <button onClick={() => downloadJson(`durata-backup-${todayIso()}.json`, makeBackupV2({ exercises, programs, activeProgramId, workout_logs, set_logs, daily_checkins, benchmark_logs }))} className={row}>
              Full Backup (JSON)<span className="text-neutral-400">.json</span>
            </button>
            <label className={fileRow}>Restore Backup (JSON)<span className="text-neutral-400">.json</span>
              <input type="file" accept="application/json,.json" className="sr-only" aria-label="Restore a backup" onChange={(e) => { void importBackup(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
        </section>

        <section>
          <p className={sectionTitle}>Look</p>
          <div role="radiogroup" aria-label="Theme" className="flex gap-1.5">
            {(['dark', 'light', 'auto'] as Theme[]).map((t) => (
              <button key={t} role="radio" aria-checked={theme === t} onClick={() => setTheme(t)}
                className={`min-h-11 flex-1 rounded-full px-3 py-2 text-sm font-medium capitalize ${theme === t ? 'bg-neutral-900 text-surface' : 'bg-neutral-100 text-neutral-600'}`}>{t}</button>
            ))}
          </div>
        </section>

        <section className="flex items-center justify-between text-xs text-neutral-500">
          <span className="num">Version {APP_VERSION} · {Object.keys(exercises).length} canonical exercises</span>
          <button onClick={() => void checkUpdateNow().then((t) => setMsg({ ok: true, text: t }))} className="hit rounded-full px-2 py-1 font-medium">Check for updates</button>
        </section>
      </div>
    </Sheet>
  )
}
