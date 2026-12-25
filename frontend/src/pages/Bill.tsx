import { Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { PhotoFill } from '../components/PhotoFill'
import {
  Badge, Button, Card, ErrorState, IconButton, Notice, NumberField, PageHeader, PageSkeleton, Table, TextField,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Bill as BillRow, BillCheck, BillEstimate, BillPhoto, Reference, Tariff } from '../services/types'
import { day, month, n0, n1, n2, pkr } from '../utils/format'
import { checkNumber, hasErrors, toNumber } from '../utils/validate'

const text = (value: number | null) => value?.toString() ?? ''

function Estimator({ version }: { version: number }) {
  const { t, notifyError } = useApp()
  const [form, setForm] = useState({ previous_reading: '', current_reading: '', days_between_readings: '30', previous_bill_pkr: '', previous_units: '', unit_price_pkr: '' })
  const [result, setResult] = useState<BillEstimate>()
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  const before = toNumber(form.previous_reading)
  const both = form.previous_reading !== '' || form.current_reading !== ''
  const errors = {
    previous_reading: checkNumber(form.previous_reading, { required: both, min: 0, max: 99_999_999 }, t),
    current_reading: checkNumber(form.current_reading, { required: both, min: before && Number.isFinite(before) ? before : 0, max: 99_999_999 }, t),
    days_between_readings: checkNumber(form.days_between_readings, { required: both, min: 1, max: 366, integer: true }, t),
    previous_bill_pkr: checkNumber(form.previous_bill_pkr, { min: 0, max: 100_000_000 }, t),
    previous_units: checkNumber(form.previous_units, { above: 0, max: 1_000_000 }, t),
    unit_price_pkr: checkNumber(form.unit_price_pkr, { above: 0, max: 1000 }, t),
  }

  async function calculate() {
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      const body = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, toNumber(value)]))
      if (!both) body.days_between_readings = null
      setResult((await api.post<BillEstimate>('/bill/estimate', body)).data)
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  // Shows an estimate from saved data at once, and again when bills or prices change.
  useEffect(() => void calculate(), [version]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <Card title={t.bill.calc} note={t.bill.calcNote}>
        <form noValidate onSubmit={(event) => { event.preventDefault(); void calculate() }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <NumberField label={t.bill.prevReading} value={form.previous_reading} onChange={set('previous_reading')} error={errors.previous_reading} />
            <NumberField label={t.bill.currReading} value={form.current_reading} onChange={set('current_reading')} error={errors.current_reading} />
            <NumberField label={t.bill.prevBill} value={form.previous_bill_pkr} onChange={set('previous_bill_pkr')} error={errors.previous_bill_pkr} />
            <NumberField label={t.bill.prevUnits} value={form.previous_units} onChange={set('previous_units')} error={errors.previous_units} />
            <NumberField label={t.bill.daysBetween} value={form.days_between_readings} onChange={set('days_between_readings')} error={errors.days_between_readings} hint={t.bill.daysHint} />
            <NumberField label={t.bill.price} optional value={form.unit_price_pkr} onChange={set('unit_price_pkr')} error={errors.unit_price_pkr} />
          </div>
          <Button type="submit" busy={busy}>{t.bill.calc}</Button>
        </form>
      </Card>

      <Card title={t.bill.result}>
        {result && (
          <div aria-live="polite">
            <p className="text-4xl font-bold tracking-tight tabular-nums">{result.slab_bill ? pkr(result.slab_bill.total) : result.estimated_bill === null ? '–' : pkr(result.estimated_bill)}</p>
            {result.slab_bill && <p className="text-muted mt-1 text-sm">{t.guard.slabRow}. {result.slab_bill.fixed === null && t.guard.noLoad} {t.guard.excluded}</p>}
            {!result.slab_bill && result.average_cost_per_unit === null && <div className="mt-3"><Notice tone="warning">{t.bill.needPrice}</Notice></div>}
            {result.expected_units === null && <div className="mt-3"><Notice tone="warning">{t.bill.needUnits}</Notice></div>}
            <dl className="mt-4 space-y-2 text-sm">
              {result.slab_bill && result.estimated_bill !== null && (
                <div className="flex justify-between gap-4"><dt className="text-muted">{t.guard.averageRow}</dt><dd className="font-semibold tabular-nums">{pkr(result.estimated_bill)}</dd></div>
              )}
              {result.expected_units !== null && (
                <div className="flex justify-between gap-4"><dt className="text-muted">{t.bill.expected}<br /><span className="text-xs">{t.dashboard.basis[result.units_basis]}</span></dt><dd className="font-semibold tabular-nums">{n0(result.expected_units)}</dd></div>
              )}
              {result.average_cost_per_unit !== null && (
                <div className="flex justify-between gap-4"><dt className="text-muted">{t.bill.perUnit}<br /><span className="text-xs">{t.bill.source[result.rate_source]}</span></dt><dd className="font-semibold tabular-nums">Rs {n2(result.average_cost_per_unit)}</dd></div>
              )}
              {!result.slab_bill && result.cost_change !== null && (
                <div className="flex justify-between gap-4"><dt className="text-muted">{t.bill.change}</dt><dd className="font-semibold tabular-nums">{pkr(Math.abs(result.cost_change))} {result.cost_change >= 0 ? t.bill.more : t.bill.less}</dd></div>
              )}
            </dl>
            {result.appliances.length > 0 && (
              <details className="border-line mt-4 border-t pt-3">
                <summary className="text-sm font-semibold">{t.bill.perAppliance}</summary>
                <div className="mt-2"><Table head={[t.common.name, t.common.unitsLabel, t.common.costLabel]} numeric={[1, 2]} rows={result.appliances.map((row) => [row.name, n1(row.monthly_kwh), row.monthly_cost === null ? '–' : n0(row.monthly_cost)])} /></div>
              </details>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}

/** After a bill is saved: does it match the meter, and is the home still protected? */
function Check({ data }: { data: BillCheck }) {
  const { t } = useApp()
  const { check, guard } = data
  if (!check && !(guard.applies && guard.recovery_months > 0)) return null
  return (
    <Card title={t.check.title}>
      <div className="space-y-2.5">
        {check && (
          <Notice tone={check.higher ? 'warning' : 'good'}>
            {t.check.compare(month(check.month), n0(check.billed), n0(check.metered))} {check.higher
              ? <b>{t.check.gap(n0(check.unit_gap), check.rupee_gap === null ? null : pkr(check.rupee_gap))}</b> : t.check.match}
          </Notice>
        )}
        {guard.applies && guard.recovery_months > 0 && (
          <Notice tone="critical"><b>{t.guard.unprotected}.</b> {t.check.crossed(guard.crossed_months.map(month).join(', '))} {t.guard.recovery(guard.recovery_months)}</Notice>
        )}
      </div>
    </Card>
  )
}

function History({ bills, asOf, onChange }: { bills: BillRow[]; asOf: string; onChange: () => void }) {
  const { t, notify, notifyError } = useApp()
  const [form, setForm] = useState({ month: '', units: '', amount: '' })
  const [photo, setPhoto] = useState<BillPhoto>()
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const errors = {
    month: form.month ? undefined : t.errors.required,
    units: checkNumber(form.units, { required: true, above: 0, max: 1_000_000 }, t),
    amount: checkNumber(form.amount, { min: 0, max: 100_000_000 }, t),
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.post('/bills', { month: `${form.month}-01`, units: Number(form.units), amount_pkr: toNumber(form.amount) })
      setForm({ month: '', units: '', amount: '' })
      setPhoto(undefined)
      setShown(false)
      notify(t.common.saved)
      onChange()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: number) {
    try {
      await api.delete(`/bills/${id}`)
      notify(t.common.deleted)
      onChange()
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <Card tour="bill" title={t.bill.history} note={t.bill.historyNote}>
      <form onSubmit={submit} noValidate className="border-line mb-3 grid grid-cols-2 gap-3 border-b pb-5">
        <div className="col-span-2 space-y-2">
          <PhotoFill<BillPhoto> kind="bill" onRead={(read) => {
            if (read.units === null && read.amount_pkr === null) return false
            setForm({ month: read.month && read.month <= asOf.slice(0, 7) ? read.month : '', units: text(read.units), amount: text(read.amount_pkr) })
            setPhoto(read)
            return true
          }} />
          {photo && (photo.previous_reading !== null || photo.status) && (
            <p className="text-sm">{photo.previous_reading !== null && t.check.previousReading(n0(photo.previous_reading))} {photo.status && t.check.printed(photo.status === 'protected' ? t.guard.protected : t.guard.unprotected)}</p>
          )}
        </div>
        <TextField type="month" label={t.common.month} value={form.month} max={asOf.slice(0, 7)} onChange={(value) => setForm({ ...form, month: value })} error={visible.month} placeholder="YYYY-MM" />
        <NumberField label={t.common.unitsLabel} value={form.units} onChange={(value) => setForm({ ...form, units: value })} error={visible.units} />
        <NumberField label={t.common.amount} optional value={form.amount} onChange={(value) => setForm({ ...form, amount: value })} error={visible.amount} />
        <div className="self-end"><Button type="submit" busy={busy} className="w-full">{t.bill.addBill}</Button></div>
      </form>
      {bills.length === 0 ? <p className="text-muted py-6 text-center text-sm">{t.bill.emptyBills}</p> : (
        <div className="max-h-96 overflow-y-auto">
          <Table head={[t.common.month, t.common.unitsLabel, t.common.amount, t.bill.perUnitShort, '']} numeric={[1, 2, 3]} rows={[...bills].reverse().map((bill) => [
            <>{month(bill.month)} {bill.source === 'demo' && <span className="block sm:inline"><Badge tone="plain">{t.common.demoData}</Badge></span>}</>, n0(bill.units), bill.amount_pkr === null ? '–' : n0(bill.amount_pkr),
            bill.amount_pkr ? n2(bill.amount_pkr / bill.units) : '–', <IconButton icon={Trash2} label={`${t.common.delete}: ${month(bill.month)}`} onClick={() => void remove(bill.id)} className="-my-2" />,
          ])} />
        </div>
      )}
    </Card>
  )
}

function Prices({ tariff, reference, onSaved }: { tariff: Tariff; reference: Reference; onSaved: () => void }) {
  const { t, lang, profile, notify, notifyError, reloadProfile } = useApp()
  const [form, setForm] = useState({
    unit_price_pkr: text(tariff.unit_price_pkr), tou_confirmed: tariff.tou_confirmed || profile!.billing_type === 'tou', peak_rate_pkr: text(tariff.peak_rate_pkr), offpeak_rate_pkr: text(tariff.offpeak_rate_pkr),
    peak_start: tariff.peak_start?.slice(0, 5) ?? '', peak_end: tariff.peak_end?.slice(0, 5) ?? '', source_note: tariff.source_note ?? '', effective_date: tariff.effective_date ?? '',
    unit_limit: String(tariff.unit_limit), cycle_start_day: String(tariff.cycle_start_day),
  })
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  const tou = form.tou_confirmed
  const reported = reference.time_of_use
  const missingTimes = tou && (!form.peak_start || !form.peak_end)
  const errors = {
    unit_price_pkr: checkNumber(form.unit_price_pkr, { above: 0, max: 1000 }, t), peak_rate_pkr: checkNumber(form.peak_rate_pkr, { required: tou, above: 0, max: 1000 }, t),
    offpeak_rate_pkr: checkNumber(form.offpeak_rate_pkr, { required: tou, above: 0, max: 1000 }, t), unit_limit: checkNumber(form.unit_limit, { required: true, min: 1, max: 100_000, integer: true }, t),
    cycle_start_day: checkNumber(form.cycle_start_day, { required: true, min: 1, max: 28, integer: true }, t), times: missingTimes ? t.errors.bothRates : tou && form.peak_start === form.peak_end ? t.outages.sameTime : undefined,
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.put('/tariff', {
        unit_price_pkr: toNumber(form.unit_price_pkr), tou_confirmed: tou, peak_rate_pkr: toNumber(form.peak_rate_pkr), offpeak_rate_pkr: toNumber(form.offpeak_rate_pkr),
        peak_start: form.peak_start || null, peak_end: form.peak_end || null, source_note: form.source_note.trim() || null, effective_date: form.effective_date || null,
        unit_limit: Number(form.unit_limit), cycle_start_day: Number(form.cycle_start_day),
      })
      await reloadProfile()
      notify(t.common.saved)
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={t.bill.settings} note={t.bill.settingsNote}>
      <form onSubmit={submit} noValidate className="space-y-5" id="limit">
        <p className="text-sm font-medium">{tariff.price.rate === null ? t.bill.noRate : t.bill.current(n2(tariff.price.rate), t.bill.source[tariff.price.source])}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={t.bill.limit} hint={t.bill.limitHint} value={form.unit_limit} onChange={set('unit_limit')} error={visible.unit_limit} />
          <NumberField label={t.bill.cycleDay} value={form.cycle_start_day} onChange={set('cycle_start_day')} error={visible.cycle_start_day} />
          <NumberField label={t.bill.manual} optional hint={t.bill.manualHint} value={form.unit_price_pkr} onChange={set('unit_price_pkr')} error={visible.unit_price_pkr} />
        </div>
        <div className="border-line rounded-xl border p-4">
          <label className="flex min-h-6 cursor-pointer gap-3 text-sm font-semibold">
            <input type="checkbox" className="accent-brand mt-0.5 size-5 shrink-0" checked={tou} onChange={(event) => setForm({ ...form, tou_confirmed: event.target.checked })} />
            <span>{t.bill.tou}<span className="text-muted mt-0.5 block font-normal">{t.bill.touNote}</span></span>
          </label>
          {tou && (
            <div className="enter mt-4 grid grid-cols-2 gap-4">
              <NumberField label={t.bill.peakRate} value={form.peak_rate_pkr} onChange={set('peak_rate_pkr')} error={visible.peak_rate_pkr} />
              <NumberField label={t.bill.offRate} value={form.offpeak_rate_pkr} onChange={set('offpeak_rate_pkr')} error={visible.offpeak_rate_pkr} />
              <TextField type="time" label={t.bill.peakStart} value={form.peak_start} onChange={set('peak_start')} error={visible.times} />
              <TextField type="time" label={t.bill.peakEnd} value={form.peak_end} onChange={set('peak_end')} />
              {profile?.provider === reported.provider && (
                <div className="col-span-2 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {reported.seasons.map((season) => (
                      <Button key={season.peak_start} variant="secondary" onClick={() => setForm({ ...form, peak_start: season.peak_start, peak_end: season.peak_end })}>{t.bill.fill(lang === 'ur' ? season.label_ur : season.label_en)}</Button>
                    ))}
                  </div>
                  <p className="text-muted text-xs">{t.bill.reported}: <a className="text-brand-ink underline" href={reported.source_url} target="_blank" rel="noreferrer">{reported.source}</a>, {t.bill.checked(day(reported.checked_on))}</p>
                </div>
              )}
              <TextField type="date" label={t.bill.effective} optional value={form.effective_date} onChange={set('effective_date')} />
              <TextField label={t.bill.sourceNote} optional value={form.source_note} onChange={set('source_note')} placeholder={t.bill.sourcePlaceholder} maxLength={300} />
            </div>
          )}
        </div>
        <Button type="submit" busy={busy}>{t.common.save}</Button>
      </form>
    </Card>
  )
}

export default function Bill() {
  const { t, profile } = useApp()
  const { hash } = useLocation()
  const bills = useApi<BillRow[]>('/bills')
  const tariff = useApi<Tariff>('/tariff')
  const reference = useApi<Reference>('/reference')
  const check = useApi<BillCheck>('/bills/check')
  const [version, setVersion] = useState(0)
  const ready = Boolean(bills.data && tariff.data && reference.data)

  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [ready, hash])

  const refresh = () => {
    void bills.reload()
    void tariff.reload()
    void check.reload()
    setVersion((value) => value + 1)
  }
  if (!bills.data || !tariff.data || !reference.data) return bills.failed || tariff.failed || reference.failed ? <ErrorState onRetry={() => { refresh(); void reference.reload() }} /> : <PageSkeleton />

  return (
    <>
      <PageHeader title={t.bill.title} intro={t.bill.intro} />
      <div className="space-y-4">
        <Notice tone="warning">{t.bill.disclaimer}</Notice>
        {check.data && <Check data={check.data} />}
        <Estimator version={version} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <History bills={bills.data} asOf={profile!.as_of} onChange={refresh} />
          <Prices tariff={tariff.data} reference={reference.data} onSaved={refresh} />
        </div>
      </div>
    </>
  )
}
