import { useMemo, useState } from 'react'
import { makeBackupV2, readBackup } from '../lib/backup'
import { buildCoachingSnapshot } from '../lib/coachingExport'
import { longDate, shortDate } from '../lib/dates'
import { downloadJson, readJsonFile } from '../lib/download'
import { estimate1_5MileVo2max, estimateCooperVo2max, formatMmSs, parseMmSs } from '../lib/history'
import { weekOf } from '../lib/plan'
import { analyzeCardioTrends, analyzeWeightTrend, evaluateAutoRegulationAlerts } from '../lib/progression'
import { weekAverage } from '../lib/progress'
import type { BenchmarkType } from '../lib/schema'
import { useActiveBlueprint, usePlan, useStore } from '../lib/store'
import { AlertsBanner } from './AlertsBanner'
import { card, input, sectionTitle } from './ui'

const BENCHMARK_PRESETS: { type: BenchmarkType; label: string; metric: string; unit: string; placeholder: string }[] = [
  { type: 'run_1_5mi', label: '1.5-mile run', metric: '1.5-mile run', unit: 'min.sec', placeholder: 'e.g. 11.30' },
  { type: 'row_2k', label: '2,000 m row', metric: '2,000 m row', unit: 'min.sec', placeholder: 'e.g. 7.45' },
  { type: 'murph', label: 'Murph', metric: 'Murph', unit: 'min.sec', placeholder: 'e.g. 55.00' },
  { type: 'cooper_12min', label: 'Cooper 12-min run', metric: 'Cooper 12-min run', unit: 'miles', placeholder: 'e.g. 1.55' },
  { type: 'bike_20min_watts', label: '20-min bike power', metric: 'Bike 20-min power test', unit: 'watts', placeholder: 'e.g. 225' },
  { type: 'inbody', label: 'InBody scan', metric: 'Life Time InBody scan', unit: 'lb', placeholder: 'Weight (lb)' },
  { type: 'lift_rm', label: 'Strength RM test', metric: 'Trap-bar deadlift 5RM', unit: 'lb', placeholder: 'e.g. 275' },
  { type: 'pullups_max', label: 'Max strict pull-ups', metric: 'Max strict neutral-grip pull-ups', unit: 'reps', placeholder: 'e.g. 10' },
]

const optNum = (t: string) => {
  const n = Number(t.trim())
  return t.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Morning weigh-ins, rolling trends, VO2max/W/kg/Zone 2 progress snapshot, coaching export, and benchmark logs. */
export function WeightView({ today }: { today: string }) {
  const plan = usePlan()
  const blueprint = useActiveBlueprint()
  const exercises = useStore((s) => s.exercises)
  const programs = useStore((s) => s.programs)
  const activeProgramId = useStore((s) => s.activeProgramId)
  const weights = useStore((s) => s.weights)
  const dailyCheckins = useStore((s) => s.daily_checkins)
  const workoutLogs = useStore((s) => s.workout_logs)
  const setLogs = useStore((s) => s.set_logs)
  const benchmarks = useStore((s) => s.benchmark_logs)
  const setWeight = useStore((s) => s.setWeight)
  const addBenchmark = useStore((s) => s.addBenchmark)
  const deleteBenchmark = useStore((s) => s.deleteBenchmark)
  const restore = useStore((s) => s.restore)
  const restoreV2 = useStore((s) => s.restoreV2)

  const [date, setDate] = useState(today)
  const [text, setText] = useState(weights[today] != null ? String(weights[today]) : '')
  const [exportMsg, setExportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const lb = Number(text)
  const valid = text.trim() !== '' && Number.isFinite(lb) && lb > 50 && lb < 700

  // Benchmark form state
  const [bmType, setBmType] = useState<BenchmarkType>('run_1_5mi')
  const [bmDate, setBmDate] = useState(today)
  const [bmVal, setBmVal] = useState('')
  const [bmBf, setBmBf] = useState('')
  const [bmSmm, setBmSmm] = useState('')
  const [bmWaist, setBmWaist] = useState('')
  const [bmHr, setBmHr] = useState('')

  const preset = BENCHMARK_PRESETS.find((p) => p.type === bmType) ?? BENCHMARK_PRESETS[0]
  // Timed tests take min.sec (7.52 or 7:52) and are stored in seconds.
  const timed = bmType === 'run_1_5mi' || bmType === 'row_2k' || bmType === 'murph'
  const bmNum = timed ? parseMmSs(bmVal) ?? undefined : optNum(bmVal)
  const cooperEst = bmType === 'cooper_12min' && bmNum != null ? estimateCooperVo2max(bmNum)
    : bmType === 'run_1_5mi' && bmNum != null ? estimate1_5MileVo2max(bmNum) : null

  const weightTrend = useMemo(() => analyzeWeightTrend(dailyCheckins, today), [dailyCheckins, today])
  const cardioTrends = useMemo(
    () => analyzeCardioTrends(benchmarks, workoutLogs, dailyCheckins, { plan, blueprint, asOfDate: today }),
    [benchmarks, workoutLogs, dailyCheckins, plan, blueprint, today],
  )
  const alerts = useMemo(
    () => evaluateAutoRegulationAlerts({ setLogs, dailyCheckins, blueprint, plan, asOfDate: today }),
    [setLogs, dailyCheckins, blueprint, plan, today],
  )

  const week = weekOf(plan, today)
  const avg = week ? weekAverage(weights, week.start) : null
  const weeks = plan.weeks.filter((w) => w.goalLb != null)
  const recent = Object.entries(weights).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14)

  const rateText = weightTrend.rateLbPerWeek14d != null
    ? `${weightTrend.rateLbPerWeek14d > 0 ? '+' : ''}${weightTrend.rateLbPerWeek14d} lb/wk`
    : '–'

  const exportCoaching = () => {
    const snapshot = buildCoachingSnapshot({
      exercises,
      blueprint,
      plan,
      workoutLogs,
      setLogs,
      dailyCheckins,
      benchmarkLogs: benchmarks,
      asOfDate: today,
    })
    downloadJson(`durata-coaching-snapshot-${today}.json`, snapshot)
    setExportMsg({ ok: true, text: `Coaching snapshot exported (${snapshot.lift_progression.length} lifts, ${snapshot.auto_regulation_flags.length} alerts).` })
  }

  const exportFullBackup = () => {
    downloadJson(
      `durata-backup-${today}.json`,
      makeBackupV2({
        exercises,
        programs,
        activeProgramId,
        workout_logs: workoutLogs,
        set_logs: setLogs,
        daily_checkins: dailyCheckins,
        benchmark_logs: benchmarks,
      }),
    )
    setExportMsg({ ok: true, text: 'Full backup exported.' })
  }

  const handleRestore = async (file?: File) => {
    if (!file) return
    try {
      const r = readBackup(await readJsonFile(file))
      if ('error' in r) return setExportMsg({ ok: false, text: r.error })
      if (r.backup.version === 2) {
        const pCount = Object.keys(r.backup.programs).length
        const sCount = r.backup.set_logs.length
        const cCount = Object.keys(r.backup.daily_checkins).length
        if (!confirm(`Restore full backup? (${pCount} programs, ${sCount} logged sets, ${cCount} daily check-ins)`)) return
        restoreV2(r.backup)
      } else {
        if (!confirm(`Restore legacy backup? (${Object.keys(r.backup.logs).length} logged days, ${Object.keys(r.backup.weights).length} weigh-ins)`)) return
        restore(r.backup)
      }
      setExportMsg({ ok: true, text: 'Full backup restored.' })
    } catch (e) {
      setExportMsg({ ok: false, text: (e as Error).message })
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl">Weight & Benchmarks</h1>

      <AlertsBanner alerts={alerts} />

      <section className={card} aria-label="Progress snapshot">
        <p className={sectionTitle}>Progress snapshot</p>
        <div className="num grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-neutral-100/70 p-3">
            <p className="text-xs text-neutral-500">7-day avg weight</p>
            <p className="mt-0.5 text-lg font-bold">{weightTrend.rolling7dAvg != null ? `${weightTrend.rolling7dAvg} lb` : '–'}</p>
            <p className="text-xs text-neutral-500">14-day rate: {rateText}</p>
          </div>
          <div className="rounded-2xl bg-neutral-100/70 p-3">
            <p className="text-xs text-neutral-500">Zone 2 this week</p>
            <p className="mt-0.5 text-lg font-bold">{cardioTrends.weeklyZone2Minutes} min</p>
            <p className="text-xs text-neutral-500">Aerobic base volume</p>
          </div>
          <div className="rounded-2xl bg-neutral-100/70 p-3">
            <p className="text-xs text-neutral-500">Cooper VO2max</p>
            <p className="mt-0.5 text-lg font-bold">
              {cardioTrends.cooper.latest ? `${cardioTrends.cooper.latest.estVo2max}` : '–'}
              {cardioTrends.cooper.latest && <span className="ml-1 text-xs font-normal text-neutral-500">ml/kg/min</span>}
            </p>
            <p className="text-xs text-neutral-500">
              {cardioTrends.cooper.vo2maxDelta != null
                ? `${cardioTrends.cooper.vo2maxDelta > 0 ? '+' : ''}${cardioTrends.cooper.vo2maxDelta} vs baseline`
                : cardioTrends.cooper.latest
                  ? cardioTrends.cooper.latest.seconds != null ? `1.5 mi in ${formatMmSs(cardioTrends.cooper.latest.seconds)}` : `${cardioTrends.cooper.latest.miles} mi`
                  : 'No test yet'}
            </p>
          </div>
          <div className="rounded-2xl bg-neutral-100/70 p-3">
            <p className="text-xs text-neutral-500">20-min bike power</p>
            <p className="mt-0.5 text-lg font-bold">
              {cardioTrends.bikePower.latest ? `${cardioTrends.bikePower.latest.watts} W` : '–'}
            </p>
            <p className="text-xs text-neutral-500">
              {cardioTrends.bikePower.latest?.wPerKg != null ? `${cardioTrends.bikePower.latest.wPerKg} W/kg` : 'No test yet'}
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2 border-t border-neutral-200/70 pt-3">
          <button onClick={exportCoaching} className="min-h-11 w-full rounded-2xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-surface">
            Export Coaching Snapshot (JSON)
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={exportFullBackup} className="min-h-11 rounded-2xl bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-700">
              Full Backup (JSON)
            </button>
            <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-2xl bg-neutral-100 px-3 py-2 text-xs font-semibold text-neutral-700">
              Restore Backup (JSON)
              <input type="file" accept="application/json,.json" className="sr-only" aria-label="Restore backup from Progress"
                onChange={(e) => { void handleRestore(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
          {exportMsg && (
            <p role="status" className={`rounded-xl px-3 py-2 text-xs ${exportMsg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
              {exportMsg.text}
            </p>
          )}
        </div>
      </section>

      <section className={card}>
        <p className={sectionTitle}>Weigh in</p>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) setWeight(date, Math.round(lb * 10) / 10) }}>
          <label className="flex-1 text-xs text-neutral-500">Date
            <input type="date" value={date} max={today} onChange={(e) => { setDate(e.target.value); setText(weights[e.target.value] != null ? String(weights[e.target.value]) : '') }} className={`${input} mt-1 min-h-11`} />
          </label>
          <label className="w-24 text-xs text-neutral-500">lb
            <input inputMode="decimal" aria-label="Weight in lb" value={text} onChange={(e) => setText(e.target.value)} placeholder="lb" className={`${input} mt-1 min-h-11`} />
          </label>
          <button disabled={!valid} className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">Save</button>
        </form>
        {week && (
          <p className="num mt-3 text-sm text-neutral-600">
            Week {week.number}: {avg != null ? <>average <b>{avg} lb</b></> : 'no weigh-ins yet'}{week.goalLb != null && <> · goal {week.goalLb} lb</>}
            {avg != null && week.goalLb != null && <span className={avg <= week.goalLb ? 'text-green-600' : 'text-amber-700'}> ({avg <= week.goalLb ? 'on track' : `${Math.round((avg - week.goalLb) * 10) / 10} lb over`})</span>}
          </p>
        )}
      </section>

      {weeks.length > 0 && <WeightChart weeks={weeks.map((w) => ({ n: w.number, goal: w.goalLb!, avg: weekAverage(weights, w.start), now: w.start <= today }))} />}

      <section className={card} aria-label="Benchmark logs">
        <p className={sectionTitle}>Log benchmark test</p>
        <form className="space-y-2.5" onSubmit={(e) => {
          e.preventDefault()
          if (bmNum == null || bmNum <= 0) return
          const secondary: Record<string, number> = {}
          if (cooperEst != null) secondary.est_vo2max = cooperEst
          const bf = optNum(bmBf); if (bf != null) secondary.body_fat_pct = bf
          const smm = optNum(bmSmm); if (smm != null) secondary.smm_lb = smm
          const waist = optNum(bmWaist); if (waist != null) secondary.waist_in = waist
          const hr = optNum(bmHr); if (hr != null) secondary.avg_hr_bpm = hr
          addBenchmark({
            date: bmDate,
            type: bmType,
            metric: preset.metric,
            value: bmNum,
            unit: timed ? 's' : preset.unit,
            ...(Object.keys(secondary).length ? { secondary } : {}),
          })
          setBmVal(''); setBmBf(''); setBmSmm(''); setBmWaist(''); setBmHr('')
        }}>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-neutral-500">Test
              <select aria-label="Benchmark type" value={bmType} onChange={(e) => setBmType(e.target.value as BenchmarkType)} className={`${input} mt-1 min-h-11`}>
                {BENCHMARK_PRESETS.map((p) => <option key={p.type} value={p.type}>{p.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-neutral-500">Date
              <input type="date" aria-label="Benchmark date" value={bmDate} max={today} onChange={(e) => setBmDate(e.target.value)} className={`${input} mt-1 min-h-11`} />
            </label>
          </div>
          <div className="flex items-end gap-2">
            <label className="flex-1 text-xs text-neutral-500">{preset.metric} ({preset.unit})
              <input inputMode="decimal" aria-label="Benchmark value" value={bmVal} onChange={(e) => setBmVal(e.target.value)} placeholder={preset.placeholder} className={`${input} mt-1 min-h-11`} />
            </label>
            {timed && bmNum != null && <p className="num pb-3 text-sm font-medium text-neutral-700">= {formatMmSs(bmNum)}</p>}
            <button type="submit" disabled={bmNum == null || bmNum <= 0} className="min-h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">
              Log
            </button>
          </div>
          {cooperEst != null && (
            <p className="num text-xs font-medium text-accent-ink">Estimated VO2max: {cooperEst} ml/kg/min</p>
          )}
          {bmType === 'bike_20min_watts' && (
            <label className="block text-xs text-neutral-500">Avg HR (bpm, optional)
              <input inputMode="numeric" aria-label="Bike test avg HR" value={bmHr} onChange={(e) => setBmHr(e.target.value)} placeholder="e.g. 168" className={`${input} mt-1 min-h-11`} />
            </label>
          )}
          {bmType === 'inbody' && (
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs text-neutral-500">BF %
                <input inputMode="decimal" aria-label="InBody body fat" value={bmBf} onChange={(e) => setBmBf(e.target.value)} placeholder="22.0" className={`${input} mt-1 min-h-11`} />
              </label>
              <label className="text-xs text-neutral-500">SMM (lb)
                <input inputMode="decimal" aria-label="InBody SMM" value={bmSmm} onChange={(e) => setBmSmm(e.target.value)} placeholder="95.0" className={`${input} mt-1 min-h-11`} />
              </label>
              <label className="text-xs text-neutral-500">Waist (in)
                <input inputMode="decimal" aria-label="InBody waist" value={bmWaist} onChange={(e) => setBmWaist(e.target.value)} placeholder="36.0" className={`${input} mt-1 min-h-11`} />
              </label>
            </div>
          )}
        </form>

        {benchmarks.length > 0 && (
          <ul className="mt-3 divide-y divide-neutral-200/70 border-t border-neutral-200/70 pt-2 text-sm">
            {benchmarks.map((b) => {
              const extras = [
                b.secondary?.est_vo2max != null ? `VO2max ${b.secondary.est_vo2max}` : '',
                b.secondary?.body_fat_pct != null ? `${b.secondary.body_fat_pct}% BF` : '',
                b.secondary?.smm_lb != null ? `SMM ${b.secondary.smm_lb} lb` : '',
                b.secondary?.waist_in != null ? `Waist ${b.secondary.waist_in} in` : '',
                b.secondary?.avg_hr_bpm != null ? `${b.secondary.avg_hr_bpm} bpm` : '',
              ].filter(Boolean).join(' · ')
              return (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-medium">{b.metric}</p>
                    <p className="num text-xs text-neutral-500">
                      {shortDate(b.date)} · <span className="font-semibold text-neutral-800">{b.unit === 's' ? formatMmSs(b.value) : `${b.value} ${b.unit}`}</span>{extras ? ` · ${extras}` : ''}
                    </p>
                  </div>
                  <button onClick={() => deleteBenchmark(b.id)} aria-label={`Delete ${b.metric} on ${shortDate(b.date)}`} className="hit shrink-0 rounded-full px-2 text-xs text-red-600">
                    Delete
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {weeks.length > 0 && (
        <section className={card}>
          <p className={sectionTitle}>Week by week</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-neutral-500"><th className="py-1 font-medium">Week</th><th className="font-medium">Dates</th><th className="text-right font-medium">Goal</th><th className="text-right font-medium">My avg</th></tr></thead>
            <tbody>
              {weeks.map((w) => {
                const a = weekAverage(weights, w.start)
                return (
                  <tr key={w.number} className={`border-t border-neutral-200/70 ${week?.number === w.number ? 'font-semibold' : ''}`}>
                    <td className="py-1.5">{w.number}{w.down ? '*' : ''}</td>
                    <td className="text-neutral-600">{shortDate(w.start)}</td>
                    <td className="text-right">{w.goalLb}</td>
                    <td className={`text-right ${a == null ? 'text-neutral-400' : a <= w.goalLb! ? 'text-green-600' : 'text-amber-700'}`}>{a ?? '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      )}

      {recent.length > 0 && (
        <section className={card}>
          <p className={sectionTitle}>Recent weigh-ins</p>
          <ul className="divide-y divide-neutral-200/70 text-sm">
            {recent.map(([d, w]) => (
              <li key={d} className="flex items-center justify-between py-1.5">
                <span className="text-neutral-600">{longDate(d)}</span>
                <span className="num flex items-center gap-3"><b>{w} lb</b>
                  <button onClick={() => setWeight(d, null)} aria-label={`Delete ${longDate(d)} weigh-in`} className="hit rounded-full px-2 text-xs text-red-600">Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Goal line and weekly averages so far. */
function WeightChart({ weeks }: { weeks: { n: number; goal: number; avg: number | null; now: boolean }[] }) {
  const vals = weeks.flatMap((w) => [w.goal, ...(w.avg != null ? [w.avg] : [])])
  const lo = Math.floor(Math.min(...vals) - 1)
  const hi = Math.ceil(Math.max(...vals) + 1)
  const W = 340
  const H = 140
  const x = (i: number) => 24 + (i / Math.max(1, weeks.length - 1)) * (W - 32)
  const y = (v: number) => 8 + ((hi - v) / (hi - lo)) * (H - 24)
  const goal = weeks.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(w.goal).toFixed(1)}`).join(' ')
  const pts = weeks.map((w, i) => (w.avg != null ? [x(i), y(w.avg)] : null)).filter((p): p is number[] => !!p)
  return (
    <section className={card} aria-label="Weight chart">
      <div className="mb-1 flex gap-4 text-xs text-neutral-500">
        <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-neutral-400" />Goal</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-accent" />My weekly average</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Goal from ${weeks[0].goal} to ${weeks.at(-1)!.goal} lb`}>
        {[hi, Math.round((hi + lo) / 2), lo].map((v) => (
          <g key={v}><line x1={24} x2={W - 8} y1={y(v)} y2={y(v)} className="stroke-neutral-200" strokeWidth={1} /><text x={0} y={y(v) + 3} className="fill-neutral-500 text-[9px]">{v}</text></g>
        ))}
        <path d={goal} fill="none" className="stroke-neutral-400" strokeWidth={1.5} strokeDasharray="4 3" />
        {pts.length > 1 && <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')} fill="none" className="stroke-accent-ink" strokeWidth={2} />}
        {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={3} className="fill-accent-ink" />)}
        <text x={24} y={H - 2} className="fill-neutral-500 text-[9px]">Wk {weeks[0].n}</text>
        <text x={W - 8} y={H - 2} textAnchor="end" className="fill-neutral-500 text-[9px]">Wk {weeks.at(-1)!.n}</text>
      </svg>
    </section>
  )
}
