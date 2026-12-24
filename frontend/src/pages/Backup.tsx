import { BatteryCharging, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Badge, Button, Card, ErrorState, IconButton, Notice, NumberField, PageHeader, PageSkeleton, Table, TextField,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { ApplianceList, BackupPlan, BatteryConfig } from '../services/types'
import { n0, n1 } from '../utils/format'
import { checkNumber, hasErrors, toNumber } from '../utils/validate'

interface Row {
  id: number
  name: string
  wattage: string
  quantity: string
  essential: boolean
  included: boolean
}

let nextId = 1
const row = (name: string, wattage: number | '', quantity: number, essential: boolean): Row => ({ id: nextId++, name, wattage: String(wattage), quantity: String(quantity), essential, included: true })
const toForm = (config?: BatteryConfig) => ({
  voltage: String(config?.voltage ?? 12), capacity_ah: String(config?.capacity_ah ?? 180), usable_percent: String(config?.usable_percent ?? 50),
  efficiency_percent: String(config?.efficiency_percent ?? 80), desired_hours: config?.desired_hours?.toString() ?? (config ? '' : '4'),
})

function Planner({ configs, appliances, onSaved }: { configs: BatteryConfig[]; appliances: ApplianceList; onSaved: () => void }) {
  const { t, notify, notifyError } = useApp()
  const [params] = useSearchParams()
  const first = configs.at(-1)
  const [battery, setBattery] = useState(() => ({ ...toForm(first), ...(params.get('hours') && { desired_hours: params.get('hours')! }) }))
  const [name, setName] = useState(first?.name ?? t.backup.defaultName)
  const [rows, setRows] = useState<Row[]>(() => first?.loads.length
    ? first.loads.map((load) => row(load.name, load.wattage, load.quantity, load.essential))
    : [row(t.categories.ceiling_fan, 80, 2, true), row(t.categories.led_bulb, 10, 4, true)])
  const [plan, setPlan] = useState<BackupPlan>()
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof battery) => (value: string) => setBattery((current) => ({ ...current, [key]: value }))
  const edit = (id: number, change: Partial<Row>) => setRows((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)))

  const errors = {
    voltage: checkNumber(battery.voltage, { required: true, above: 0, max: 1000 }, t), capacity_ah: checkNumber(battery.capacity_ah, { required: true, above: 0, max: 10_000 }, t),
    usable_percent: checkNumber(battery.usable_percent, { required: true, above: 0, max: 100 }, t), efficiency_percent: checkNumber(battery.efficiency_percent, { required: true, above: 0, max: 100 }, t),
    desired_hours: checkNumber(battery.desired_hours, { above: 0, max: 240 }, t),
  }
  const rowError = (item: Row) => (item.name.trim() ? undefined : t.errors.required) ?? checkNumber(item.wattage, { required: true, above: 0, max: 50_000 }, t) ?? checkNumber(item.quantity, { required: true, min: 1, max: 500, integer: true }, t)
  const included = rows.filter((item) => item.included)
  const valid = !hasErrors(errors) && included.length > 0 && !included.some(rowError)
  const toLoads = (items: Row[]) => items.map((item) => ({ name: item.name.trim(), wattage: Number(item.wattage), quantity: Number(item.quantity), essential: item.essential }))
  const numbers = { voltage: Number(battery.voltage), capacity_ah: Number(battery.capacity_ah), usable_percent: Number(battery.usable_percent), efficiency_percent: Number(battery.efficiency_percent) }
  const others = configs.filter((config) => config.name !== name)
  const request = {
    ...numbers, desired_hours: toNumber(battery.desired_hours), loads: toLoads(included),
    comparisons: [
      { name: t.backup.thisSetup, ...numbers }, { name: t.backup.doubled, ...numbers, capacity_ah: Math.min(10_000, numbers.capacity_ah * 2) },
      ...(numbers.usable_percent < 85 ? [{ name: t.backup.lithium, ...numbers, usable_percent: 85 }] : []),
      ...others.slice(-3).map(({ name: label, voltage, capacity_ah, usable_percent, efficiency_percent }) => ({ name: label, voltage, capacity_ah, usable_percent, efficiency_percent })),
    ],
  }
  const signature = JSON.stringify(request)

  useEffect(() => {
    if (!valid) return setPlan(undefined)
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        setPlan((await api.post<BackupPlan>('/backup/calculate', JSON.parse(signature), { signal: controller.signal })).data)
      } catch (error) {
        if (!controller.signal.aborted) notifyError(error)
      }
    }, 120)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [signature, valid, notifyError])

  async function save() {
    setBusy(true)
    try {
      await api.post('/backup/configs', { name: name.trim(), ...numbers, desired_hours: toNumber(battery.desired_hours), loads: toLoads(included) })
      notify(t.common.saved)
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: number) {
    try {
      await api.delete(`/backup/configs/${id}`)
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    onSaved()
  }

  const time = (hours: number | null) => {
    if (hours === null) return '–'
    const minutes = Math.round(hours * 60)
    return `${Math.floor(minutes / 60)} ${t.backup.h} ${minutes % 60} ${t.backup.m}`
  }
  const unused = appliances.items.filter((item) => !rows.some((existing) => existing.name === item.name)).slice(0, 8)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="min-w-0 space-y-4">
        <Card title={t.backup.battery}>
          <div className="grid grid-cols-2 gap-4">
            <NumberField label={t.backup.voltage} value={battery.voltage} onChange={set('voltage')} error={errors.voltage} />
            <NumberField label={t.backup.capacity} value={battery.capacity_ah} onChange={set('capacity_ah')} error={errors.capacity_ah} />
            <NumberField label={t.backup.usable} hint={t.backup.usableHint} value={battery.usable_percent} onChange={set('usable_percent')} error={errors.usable_percent} />
            <NumberField label={t.backup.efficiency} value={battery.efficiency_percent} onChange={set('efficiency_percent')} error={errors.efficiency_percent} />
            <NumberField label={t.backup.target} optional value={battery.desired_hours} onChange={set('desired_hours')} error={errors.desired_hours} />
          </div>
        </Card>

        <Card title={t.backup.loads} note={t.backup.loadsNote}>
          <ul className="space-y-3">
            {rows.map((item) => (
              <li key={item.id} className={`border-line grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-xl border p-3 ${item.included ? '' : 'opacity-60'}`}>
                <input type="checkbox" className="accent-brand size-5" checked={item.included} aria-label={`${t.backup.running}: ${item.name}`} onChange={(event) => edit(item.id, { included: event.target.checked })} />
                <input className="input" aria-label={t.common.name} value={item.name} maxLength={80} onChange={(event) => edit(item.id, { name: event.target.value })} />
                <IconButton icon={Trash2} label={`${t.common.delete}: ${item.name}`} onClick={() => setRows(rows.filter((other) => other.id !== item.id))} />
                <div className="col-start-2 col-end-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="text-muted flex items-center gap-2 text-sm">{t.backup.watts}<input className="input w-20" inputMode="decimal" value={item.wattage} onChange={(event) => edit(item.id, { wattage: event.target.value })} /></label>
                  <label className="text-muted flex items-center gap-2 text-sm">{t.backup.qty}<input className="input w-16" inputMode="numeric" value={item.quantity} onChange={(event) => edit(item.id, { quantity: event.target.value })} /></label>
                  <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="accent-brand size-4" checked={item.essential} onChange={(event) => edit(item.id, { essential: event.target.checked })} />{t.backup.essential}</label>
                </div>
                {item.included && rowError(item) && <p className="text-bad-ink col-start-2 col-end-4 text-sm">{rowError(item)}</p>}
              </li>
            ))}
          </ul>
          <Button variant="secondary" icon={Plus} className="mt-3" onClick={() => setRows([...rows, row('', '', 1, true)])}>{t.backup.addLoad}</Button>
          {unused.length > 0 && (
            <div className="mt-4">
              <p className="text-muted mb-2 text-sm">{t.backup.fromList}</p>
              <div className="flex flex-wrap gap-2">
                {unused.map((item) => (
                  <button key={item.id} type="button" onClick={() => setRows([...rows, row(item.name, item.wattage, item.quantity, false)])} className="border-line hover:bg-raised flex min-h-9 items-center gap-1 rounded-lg border px-3 text-sm">
                    <Plus size={14} aria-hidden /> {item.name} <span className="text-muted">{n0(item.wattage * item.quantity)} W</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
        <section aria-live="polite" className="bg-navy rounded-2xl p-5 text-white sm:p-6">
          <h2 className="flex items-center gap-2 text-sm text-[#b4c2de]"><BatteryCharging size={18} className="text-amber" aria-hidden />{t.backup.result}</h2>
          {!plan ? <p className="mt-3 text-[#b4c2de]">{included.length ? '…' : t.backup.pickOne}</p> : (
            <>
              <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">{time(plan.backup_hours)}</p>
              {plan.meets_target !== null && (
                <p className={`mt-2 text-sm font-semibold ${plan.meets_target ? 'text-[#5fd6ab]' : 'text-[#ffc56b]'}`}>
                  {plan.meets_target ? t.backup.meets(n1(plan.desired_hours!)) : `${t.backup.short(n1(plan.desired_hours!))}. ${t.backup.advice(n0(Math.floor(plan.max_load_for_target_w!)), n0(Math.ceil(plan.capacity_needed_ah!)))}`}
                </p>
              )}
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-sm">
                <div><dt className="text-[#b4c2de]">{t.backup.load}</dt><dd className="text-lg font-bold tabular-nums">{n0(plan.total_load_w)} W</dd></div>
                <div><dt className="text-[#b4c2de]">{t.backup.energy}</dt><dd className="text-lg font-bold tabular-nums">{n0(plan.available_wh)} Wh</dd></div>
                {plan.essential_load_w > 0 && plan.essential_load_w < plan.total_load_w && <div className="col-span-2"><dt className="text-[#b4c2de]">{t.backup.essentialOnly}</dt><dd className="text-lg font-bold tabular-nums">{time(plan.backup_hours_essential_only)}</dd></div>}
              </dl>
              <p className="mt-4 text-xs text-[#b4c2de]">{t.backup.formula}</p>
            </>
          )}
        </section>

        {plan && (
          <>
            <Card title={t.backup.removal} note={t.backup.removalNote}>
              <ul className="space-y-3">
                {plan.loads.map((load, index) => (
                  <li key={index}>
                    <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{load.name} <span className="text-muted">{n0(load.total_w)} W</span></span><span className="shrink-0 font-semibold tabular-nums">{load.extra_hours === null ? '–' : `+${time(load.extra_hours)}`}</span></div>
                    <div className="bg-raised h-2 rounded-r"><div className="bg-brand h-full rounded-r transition-[width] duration-500" style={{ width: `${load.share_percent}%` }} /></div>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title={t.backup.compare} note={t.backup.compareNote}>
              <Table head={[t.common.name, 'Wh', t.backup.result]} numeric={[1, 2]} rows={plan.comparisons.map((config) => [config.name, n0(config.available_wh), time(config.hours)])} />
            </Card>
          </>
        )}
        <Card title={t.backup.saveSetup}>
          <div className="flex items-end gap-2"><div className="flex-1"><TextField label={t.backup.setupName} value={name} onChange={setName} maxLength={80} /></div><Button busy={busy} disabled={!valid || !name.trim()} onClick={save}>{t.common.save}</Button></div>
          {configs.length > 0 && (
            <ul className="border-line mt-4 border-t pt-2" aria-label={t.backup.savedSetups}>
              {configs.map((config) => (
                <li key={config.id} className="flex items-center gap-2 py-1">
                  <span className="min-w-0 flex-1 text-sm">{config.name} {config.source === 'demo' && <Badge tone="plain">{t.common.demoData}</Badge>}<span className="text-muted block">{config.voltage} V, {config.capacity_ah} Ah</span></span>
                  <Button variant="ghost" onClick={() => { setBattery(toForm(config)); setName(config.name); if (config.loads.length) setRows(config.loads.map((load) => row(load.name, load.wattage, load.quantity, load.essential))) }}>{t.backup.use}</Button>
                  <IconButton icon={Trash2} label={`${t.common.delete}: ${config.name}`} onClick={() => void remove(config.id)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

export default function Backup() {
  const { t } = useApp()
  const configs = useApi<BatteryConfig[]>('/backup/configs')
  const appliances = useApi<ApplianceList>('/appliances')
  if (!configs.data || !appliances.data) return configs.failed || appliances.failed ? <ErrorState onRetry={() => { void configs.reload(); void appliances.reload() }} /> : <PageSkeleton />
  return (
    <div>
      <PageHeader title={t.backup.title} intro={t.backup.intro} />
      <Planner configs={configs.data} appliances={appliances.data} onSaved={configs.reload} />
      <div className="mt-4"><Notice tone="warning">{t.backup.disclaimer}</Notice></div>
    </div>
  )
}
