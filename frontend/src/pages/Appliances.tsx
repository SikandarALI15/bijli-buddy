import { Camera, Pencil, Plug, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApplianceIcon } from '../components/ApplianceIcon'
import { ApplianceDetails } from '../components/ApplianceDetails'
import { PhotoScan } from '../components/PhotoScan'
import {
  Badge, Button, Card, Confirm, Empty, ErrorState, IconButton, Modal, Notice, NumberField, PageHeader, PageSkeleton,
  SelectField, TextField,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Alternatives, Appliance, ApplianceList, Reference } from '../services/types'
import { clock, n0, n1, n2, pkr } from '../utils/format'
import { checkNumber, hasErrors, toNumber } from '../utils/validate'

function ApplianceForm({ initial, reference, onClose, onSaved }: { initial?: Appliance; reference: Reference; onClose: () => void; onSaved: () => void }) {
  const { t, lang, notifyError } = useApp()
  const preset = (category: string) => reference.appliances.find((item) => item.category === category)!
  const fromPreset = (category: string) => {
    const item = preset(category)
    return {
      category, name: lang === 'ur' ? item.name_ur : item.name_en, wattage: String(item.wattage), quantity: '1',
      hours_per_day: String(item.hours_per_day), days_per_month: String(item.days_per_month), start_time: '', peak_hours_per_day: '',
    }
  }
  const [form, setForm] = useState(() => initial ? {
    category: initial.category, name: initial.name, wattage: String(initial.wattage), quantity: String(initial.quantity),
    hours_per_day: String(initial.hours_per_day), days_per_month: String(initial.days_per_month),
    start_time: initial.start_time?.slice(0, 5) ?? '', peak_hours_per_day: initial.peak_hours_per_day?.toString() ?? '',
  } : fromPreset('ac'))
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  const hours = Number(form.hours_per_day)
  const errors = {
    name: form.name.trim() ? undefined : t.errors.required,
    wattage: checkNumber(form.wattage, { required: true, above: 0, max: 50_000 }, t),
    quantity: checkNumber(form.quantity, { required: true, min: 1, max: 500, integer: true }, t),
    hours_per_day: checkNumber(form.hours_per_day, { required: true, min: 0, max: 24 }, t),
    days_per_month: checkNumber(form.days_per_month, { required: true, min: 0, max: 31, integer: true }, t),
    peak_hours_per_day: checkNumber(form.peak_hours_per_day, { min: 0, max: Number.isFinite(hours) ? hours : 24 }, t),
  }
  const units = hasErrors(errors) ? null : (Number(form.wattage) * Number(form.quantity) * hours * Number(form.days_per_month)) / 1000
  const hint = form.category === 'refrigerator' ? t.appliances.fridgeHint : ['ac', 'inverter_ac'].includes(form.category) ? t.appliances.acHint : undefined

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (hasErrors(errors)) return
    setBusy(true)
    const body = {
      name: form.name.trim(), category: form.category, wattage: Number(form.wattage), quantity: Number(form.quantity), hours_per_day: hours,
      days_per_month: Number(form.days_per_month), start_time: form.start_time || null, peak_hours_per_day: toNumber(form.peak_hours_per_day),
    }
    try {
      await (initial ? api.put(`/appliances/${initial.id}`, body) : api.post('/appliances', body))
      onSaved()
    } catch (error) {
      notifyError(error)
      setBusy(false)
    }
  }

  return (
    <Modal title={initial ? t.appliances.editTitle : t.appliances.add} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <SelectField label={initial ? t.appliances.category : t.appliances.quick} value={form.category}
          onChange={(value) => (initial ? set('category')(value) : setForm(fromPreset(value)))}
          options={reference.appliances.map((item) => [item.category, t.categories[item.category]])} />
        <TextField label={t.appliances.name} value={form.name} onChange={set('name')} error={errors.name} maxLength={80} />
        <div className="grid grid-cols-2 gap-4">
          <NumberField label={t.appliances.watts} value={form.wattage} onChange={set('wattage')} error={errors.wattage} />
          <NumberField label={t.appliances.quantity} value={form.quantity} onChange={set('quantity')} error={errors.quantity} />
          <NumberField label={t.appliances.hours} value={form.hours_per_day} onChange={set('hours_per_day')} error={errors.hours_per_day} />
          <NumberField label={t.appliances.days} value={form.days_per_month} onChange={set('days_per_month')} error={errors.days_per_month} />
        </div>
        {hint && <p className="text-muted text-sm">{hint}</p>}
        <details className="border-line rounded-xl border px-4 py-3" open={Boolean(form.start_time || form.peak_hours_per_day)}>
          <summary className="text-sm font-semibold">{t.appliances.schedule} <span className="text-muted font-normal">({t.common.optional})</span></summary>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <TextField type="time" label={t.appliances.start} hint={t.appliances.startHint} value={form.start_time} onChange={set('start_time')} />
            <NumberField label={t.appliances.peak} hint={t.appliances.peakHint} value={form.peak_hours_per_day} onChange={set('peak_hours_per_day')} error={errors.peak_hours_per_day} />
          </div>
        </details>
        {units !== null && <Notice>{t.appliances.preview(n1(units))}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" busy={busy}>{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Appliances() {
  const { t, notify, notifyError } = useApp()
  const list = useApi<ApplianceList>('/appliances')
  const reference = useApi<Reference>('/reference')
  const swaps = useApi<Alternatives>('/appliances/alternatives')
  const reload = () => { void list.reload(); void swaps.reload() }
  const [editing, setEditing] = useState<Appliance | 'new'>()
  const { data: ai } = useApi<{ gemini_configured: boolean }>('/assistant')
  const [scanning, setScanning] = useState(false)
  const [deleting, setDeleting] = useState<Appliance>()
  const data = list.data

  if (!data || !reference.data) {
    return list.failed || reference.failed ? <ErrorState onRetry={() => { void list.reload(); void reference.reload() }} /> : <PageSkeleton />
  }
  // Photo recognition needs a Gemini key on the server. Without one, only the form is offered.
  const addButton = (
    <div data-tour="add" className="flex flex-wrap justify-center gap-2">
      {ai?.gemini_configured && <Button icon={Camera} onClick={() => setScanning(true)}>{t.scan.button}</Button>}
      <Button icon={Plus} variant={ai?.gemini_configured ? 'secondary' : 'primary'} onClick={() => setEditing('new')}>{t.appliances.add}</Button>
    </div>
  )

  return (
    <>
      <PageHeader title={t.appliances.title} intro={t.appliances.intro} action={data.items.length > 0 && addButton} />
      {data.items.length === 0 ? (
        <Card><Empty icon={Plug} title={t.appliances.empty} note={t.appliances.emptyNote} action={addButton} /></Card>
      ) : (
        <Card>
          <div className="border-line mb-2 flex flex-wrap items-baseline gap-x-6 gap-y-1 border-b pb-4">
            <p><span className="text-3xl font-bold tabular-nums">{n0(data.total_kwh)}</span> <span className="text-muted text-sm">{t.common.units} {t.common.perMonth}</span></p>
            {data.total_cost !== null && <p><span className="text-xl font-bold tabular-nums">{pkr(data.total_cost)}</span> <span className="text-muted text-sm">{t.common.perMonth}</span></p>}
            <p className="text-muted text-sm">{data.price.rate === null ? t.bill.noRate : t.bill.current(n2(data.price.rate), t.bill.source[data.price.source])}</p>
          </div>
          <ul>
            {data.items.map((item) => (
              <li key={item.id} className="border-line grid grid-cols-[auto_1fr_auto] items-center gap-x-3 border-b py-3 last:border-0">
                <ApplianceIcon category={item.category} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h2 className="font-semibold">{item.name}{item.source === 'demo' && <span className="ml-2"><Badge tone="plain">{t.common.demoData}</Badge></span>}</h2>
                    <p className="text-sm tabular-nums"><b>{n1(item.monthly_kwh)}</b> {t.common.units}{item.monthly_cost !== null && <span className="text-muted"> · {pkr(item.monthly_cost)}</span>}</p>
                  </div>
                  <p className="text-muted text-sm">
                    {n0(item.wattage)} W × {item.quantity}, {n2(item.hours_per_day)} {t.common.hours} {t.common.perDay}, {item.days_per_month} {t.appliances.daysShort}
                    {item.start_time && `, ${clock(item.start_time)}`}
                    {item.peak_hours_used !== null && `, ${t.appliances.peakUse(n2(item.peak_hours_used))}${item.peak_basis === 'assumed_even' ? ` (${t.appliances.assumedPeak})` : ''}`}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="bg-raised h-1.5 flex-1 rounded-full"><div className="bg-brand h-full rounded-full transition-[width] duration-500" style={{ width: `${item.share_percent}%` }} /></div>
                    <span className="text-muted w-11 text-right text-xs tabular-nums">{n1(item.share_percent)}%</span>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row">
                  <IconButton icon={Pencil} label={`${t.common.edit}: ${item.name}`} onClick={() => setEditing(item)} />
                  <IconButton icon={Trash2} label={`${t.common.delete}: ${item.name}`} onClick={() => setDeleting(item)} />
                </div>
                <ApplianceDetails item={item} swap={swaps.data?.items.find((row) => row.appliance_id === item.id)} checkedOn={swaps.data?.checked_on} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-muted mt-4 max-w-3xl text-sm leading-relaxed">
        {t.appliances.wattNote} <a className="text-brand-ink underline" href={reference.data.appliance_source_url} target="_blank" rel="noreferrer">{t.appliances.wattSource}</a>.
      </p>

      {scanning && (
        <PhotoScan onClose={() => { setScanning(false); reload() }} onManual={() => { setScanning(false); setEditing('new') }}
          onSaved={(count) => { setScanning(false); notify(t.scan.added(count)); reload() }} />
      )}
      {editing && (
        <ApplianceForm initial={editing === 'new' ? undefined : editing} reference={reference.data} onClose={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); notify(t.common.saved); reload() }} />
      )}
      {deleting && (
        <Confirm title={t.appliances.deleteTitle(deleting.name)} note={t.appliances.deleteNote} action={t.common.delete} onClose={() => setDeleting(undefined)}
          onConfirm={async () => {
            try {
              await api.delete(`/appliances/${deleting.id}`)
              notify(t.common.deleted)
            } catch (error) {
              notifyError(error)
            }
            setDeleting(undefined)
            reload()
          }} />
      )}
    </>
  )
}
