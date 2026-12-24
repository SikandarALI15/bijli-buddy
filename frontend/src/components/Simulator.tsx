import { PiggyBank, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Appliance, ApplianceList, Simulation } from '../services/types'
import { n0, n1, n2, pkr } from '../utils/format'
import { Button, buttonClass, Card, Empty, ErrorState, IconButton, PageSkeleton, SelectField } from './ui'

function Slider({ label, value, max, step, before, onChange }: { label: string; value: number; max: number; step: number; before: number; onChange: (value: number) => void }) {
  const { t } = useApp()
  const id = useId()
  const [draft, setDraft] = useState<string>()
  const commit = (text: string) => {
    setDraft(text)
    const next = Number(text)
    if (text.trim() !== '' && Number.isFinite(next) && next >= 0 && next <= max) onChange(step >= 1 ? Math.round(next) : next)
  }
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">{label} <span className="text-muted font-normal">({t.sim.now}: {n2(before)})</span></label>
        <input className="input w-20 text-center tabular-nums" inputMode="decimal" aria-label={label} value={draft ?? n2(value)} onChange={(event) => commit(event.target.value)} onBlur={() => setDraft(undefined)} />
      </div>
      <input id={id} type="range" min={0} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-8 w-full" />
    </div>
  )
}

function Workbench({ appliance, onSaved }: { appliance: Appliance; onSaved: () => void }) {
  const { t, notify, notifyError } = useApp()
  const start = {
    hours: ['ac', 'inverter_ac'].includes(appliance.category) && appliance.hours_per_day >= 4 ? appliance.hours_per_day - 2 : appliance.hours_per_day,
    days: appliance.days_per_month, quantity: appliance.quantity,
  }
  const [next, setNext] = useState(start)
  const [result, setResult] = useState<Simulation>()
  const [busy, setBusy] = useState(false)
  const body = { appliance_id: appliance.id, new_hours_per_day: next.hours, new_days_per_month: next.days, new_quantity: next.quantity }

  useEffect(() => {
    const controller = new AbortController()
    // A short pause keeps dragging smooth: only the latest position is calculated.
    const timer = setTimeout(async () => {
      try {
        setResult((await api.post<Simulation>('/savings/simulate', body, { signal: controller.signal })).data)
      } catch (error) {
        if (!controller.signal.aborted) notifyError(error)
      }
    }, 80)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [next, appliance.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    setBusy(true)
    try {
      await api.post('/savings/simulate', { ...body, save: true })
      notify(t.common.saved)
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  const more = (result?.kwh_saved ?? 0) < 0
  const scale = Math.max(result?.current_kwh ?? 0, result?.new_kwh ?? 0, 0.1)
  return (
    <div className="mt-5 grid gap-6 lg:grid-cols-2 lg:gap-10">
      <div className="space-y-4">
        <Slider label={t.sim.hours} value={next.hours} max={24} step={0.5} before={appliance.hours_per_day} onChange={(hours) => setNext({ ...next, hours })} />
        <Slider label={t.sim.days} value={next.days} max={31} step={1} before={appliance.days_per_month} onChange={(days) => setNext({ ...next, days })} />
        <Slider label={t.sim.quantity} value={next.quantity} max={Math.max(10, appliance.quantity)} step={1} before={appliance.quantity} onChange={(quantity) => setNext({ ...next, quantity })} />
        <div className="flex flex-wrap gap-2 pt-1">
          <Button busy={busy} disabled={!result || result.kwh_saved === 0} onClick={save}>{t.sim.save}</Button>
          <Button variant="ghost" icon={RotateCcw} onClick={() => setNext({ hours: appliance.hours_per_day, days: appliance.days_per_month, quantity: appliance.quantity })}>{t.sim.reset}</Button>
        </div>
        <p className="text-muted text-sm">{t.sim.note}</p>
      </div>
      {result && (
        <div aria-live="polite">
          <p className="text-muted text-sm">{more ? t.sim.more : t.sim.rupees}</p>
          <p className={`text-5xl font-bold tracking-tight tabular-nums ${more ? 'text-warn-ink' : 'text-good-ink'}`}>
            {result.pkr_saved === null ? `${n1(Math.abs(result.kwh_saved))}` : pkr(Math.abs(result.pkr_saved))}
          </p>
          <p className="mt-1 text-sm">{result.pkr_saved === null ? `${t.common.units} ${t.common.perMonth}` : <>{more ? t.sim.extraUnits : t.sim.units}: <b className="tabular-nums">{n1(Math.abs(result.kwh_saved))}</b> {t.common.perMonth}</>}</p>
          <h3 className="mt-6 mb-3 text-sm font-semibold">{t.sim.compare}</h3>
          {([[t.sim.now, result.current_kwh, result.current_cost, 'bg-brand'], [t.sim.after, result.new_kwh, result.new_cost, 'bg-teal']] as const).map(([label, kwh, cost, color]) => (
            <div key={label} className="mb-3.5">
              <div className="mb-1 flex justify-between gap-3 text-sm"><span>{label}</span><span className="tabular-nums"><b>{n1(kwh)}</b> {t.common.units}{cost != null && <span className="text-muted"> · {pkr(cost)}</span>}</span></div>
              <div className="bg-raised h-5 rounded-r"><div className={`h-full rounded-r transition-[width] duration-200 ${color}`} style={{ width: `${(kwh / scale) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function Simulator() {
  const { t, notify, notifyError } = useApp()
  const list = useApi<ApplianceList>('/appliances')
  const saved = useApi<Simulation[]>('/savings/simulations')
  const [selected, setSelected] = useState('')
  if (!list.data || !saved.data) return list.failed || saved.failed ? <ErrorState onRetry={() => { void list.reload(); void saved.reload() }} /> : <PageSkeleton />
  if (!list.data.items.length) return <Card><Empty icon={PiggyBank} title={t.save.empty} note={t.save.emptyNote} action={<Link to="/appliances" className={buttonClass()}>{t.appliances.add}</Link>} /></Card>
  const appliance = list.data.items.find((item) => String(item.id) === selected) ?? list.data.items[0]

  async function remove(id: number) {
    try {
      await api.delete(`/savings/simulations/${id}`)
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    void saved.reload()
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="sm:max-w-sm"><SelectField label={t.sim.pick} value={String(appliance.id)} onChange={setSelected} options={list.data.items.map((item) => [String(item.id), `${item.name} (${n0(item.wattage)} W)`])} /></div>
        <Workbench key={appliance.id} appliance={appliance} onSaved={saved.reload} />
      </Card>
      <Card title={t.sim.saved}>
        {saved.data.length === 0 && <p className="text-muted text-sm">{t.sim.none}</p>}
        <ul>
          {saved.data.map((row) => (
            <li key={row.id} className="border-line flex items-center gap-3 border-b py-2 last:border-0">
              <span className="min-w-0 flex-1 text-sm"><b>{row.appliance_name}</b><span className="text-muted block">{t.sim.from(n2(row.current_hours), n2(row.new_hours))}</span></span>
              <span className="text-right text-sm tabular-nums"><b>{row.pkr_saved === null ? '' : pkr(row.pkr_saved)}</b><span className="text-muted block">{n1(row.kwh_saved)} {t.common.units}</span></span>
              <IconButton icon={Trash2} label={`${t.common.delete}: ${row.appliance_name}`} onClick={() => void remove(row.id!)} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
