import { Sun, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { SolarOverview } from '../components/SolarOverview'
import {
  Badge, Button, Card, Confirm, ErrorState, IconButton, Notice, NumberField, PageHeader, PageSkeleton, SelectField, Table,
  Tabs, TextField,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { SolarAgreement, SolarData, SolarMonth, SolarResult } from '../services/types'
import { day, month, n0, n1, n2, pkr } from '../utils/format'
import { checkNumber, hasErrors, toNumber } from '../utils/validate'

const AGREEMENTS: SolarAgreement[] = ['none', 'old', 'new', 'unknown']
const CREDIT_TONE = { match: 'good', lower: 'warning', new_rate: 'warning', higher: 'info', carried: 'info' } as const

function SetupForm({ data, onSaved }: { data: SolarData; onSaved: () => void }) {
  const { t, profile, notify, notifyError } = useApp()
  const s = t.solar
  const [form, setForm] = useState({
    agreement: data.system?.agreement ?? '', size_kw: data.system?.size_kw?.toString() ?? '',
    approved_kw: data.system?.approved_kw?.toString() ?? '', export_rate_pkr: data.system?.export_rate_pkr?.toString() ?? '',
    agreement_ends: data.system?.agreement_ends ?? '', last_cleaned: data.system?.last_cleaned ?? '', cost_pkr: data.system?.cost_pkr?.toString() ?? '',
  })
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  const connected = form.agreement !== '' && form.agreement !== 'none'
  const canSetRate = form.agreement === 'old' || form.agreement === 'new'
  const errors = {
    agreement: form.agreement ? undefined : t.errors.required, size_kw: checkNumber(form.size_kw, { above: 0, max: 1000 }, t),
    approved_kw: connected ? checkNumber(form.approved_kw, { above: 0, max: 1000 }, t) : undefined,
    export_rate_pkr: canSetRate ? checkNumber(form.export_rate_pkr, { above: 0, max: 1000 }, t) : undefined,
    last_cleaned: form.last_cleaned > profile!.as_of ? t.usage.future : undefined, cost_pkr: checkNumber(form.cost_pkr, { above: 0, max: 1_000_000_000 }, t),
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.put('/solar', {
        agreement: form.agreement, size_kw: toNumber(form.size_kw), approved_kw: connected ? toNumber(form.approved_kw) : null,
        export_rate_pkr: canSetRate ? toNumber(form.export_rate_pkr) : null,
        agreement_ends: (canSetRate && form.agreement_ends) || null, last_cleaned: form.last_cleaned || null, cost_pkr: toNumber(form.cost_pkr),
      })
      notify(t.common.saved)
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  const { old_rate, new_rate, new_scheme_starts, source, source_url } = data.published
  return (
    <Card title={s.setup} note={s.setupNote}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <SelectField label={s.agreement} hint={s.agreementHint(day(new_scheme_starts))} value={form.agreement} onChange={set('agreement')} error={visible.agreement}
          options={[...(form.agreement ? [] : [['', t.profile.choose] as [string, string]]), ...AGREEMENTS.map((key) => [key, s.agreements[key]] as [string, string])]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField label={s.size} optional value={form.size_kw} onChange={set('size_kw')} error={visible.size_kw} />
          {connected && <NumberField label={s.approved} hint={s.approvedHint} optional value={form.approved_kw} onChange={set('approved_kw')} error={visible.approved_kw} />}
        </div>
        {canSetRate && (
          <NumberField label={s.rate} optional value={form.export_rate_pkr} onChange={set('export_rate_pkr')} error={visible.export_rate_pkr}
            placeholder={String(form.agreement === 'old' ? old_rate : new_rate)} hint={s.rateHint} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {canSetRate && <TextField type="date" label={s.ends} optional value={form.agreement_ends} onChange={set('agreement_ends')} placeholder="YYYY-MM-DD" />}
          <TextField type="date" label={s.cleaned} optional value={form.last_cleaned} max={profile!.as_of} onChange={set('last_cleaned')} error={visible.last_cleaned} placeholder="YYYY-MM-DD" />
          <NumberField label={s.cost} hint={s.costHint} optional value={form.cost_pkr} onChange={set('cost_pkr')} error={visible.cost_pkr} />
        </div>
        <Button type="submit" busy={busy} className="w-full">{t.common.save}</Button>
      </form>
      <p className="text-muted mt-4 text-xs leading-relaxed">
        {s.rates(n2(old_rate), n2(new_rate))} <a className="underline" href={source_url} target="_blank" rel="noreferrer">{source}</a>
      </p>
    </Card>
  )
}

function MonthForm({ onSaved }: { onSaved: () => void }) {
  const { t, profile, notify, notifyError } = useApp()
  const s = t.solar
  const blank = { month: '', imported_kwh: '', exported_kwh: '', generated_kwh: '', credit_pkr: '' }
  const [form, setForm] = useState(blank)
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  const units = { min: 0, max: 1_000_000 }
  const made = toNumber(form.generated_kwh)
  const errors = {
    month: !/^\d{4}-\d{2}$/.test(form.month) ? t.errors.required : form.month > profile!.as_of.slice(0, 7) ? t.usage.future : undefined,
    imported_kwh: checkNumber(form.imported_kwh, { ...units, required: true }, t), exported_kwh: checkNumber(form.exported_kwh, units, t),
    generated_kwh: checkNumber(form.generated_kwh, units, t) ?? (made !== null && made < Number(form.exported_kwh) ? s.tooLittle : undefined),
    credit_pkr: checkNumber(form.credit_pkr, { min: 0, max: 100_000_000 }, t),
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.post('/solar/months', {
        month: `${form.month}-01`, imported_kwh: Number(form.imported_kwh), exported_kwh: Number(form.exported_kwh),
        generated_kwh: made, credit_pkr: toNumber(form.credit_pkr),
      })
      setForm(blank)
      setShown(false)
      notify(t.common.saved)
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={s.addMonth} note={s.addMonthNote}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <TextField type="month" label={t.common.month} value={form.month} max={profile!.as_of.slice(0, 7)} onChange={set('month')} error={visible.month} placeholder="YYYY-MM" />
        <NumberField label={s.imported} value={form.imported_kwh} onChange={set('imported_kwh')} error={visible.imported_kwh} />
        <NumberField label={s.exported} optional value={form.exported_kwh} onChange={set('exported_kwh')} error={visible.exported_kwh} />
        <NumberField label={s.credit} hint={s.creditHint} optional value={form.credit_pkr} onChange={set('credit_pkr')} error={visible.credit_pkr} />
        <NumberField label={s.generated} hint={s.generatedHint} optional value={form.generated_kwh} onChange={set('generated_kwh')} error={visible.generated_kwh} />
        <div className="self-end"><Button type="submit" busy={busy} className="w-full">{t.common.save}</Button></div>
      </form>
    </Card>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-line flex items-baseline justify-between gap-4 border-b py-2 last:border-0">
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
    </div>
  )
}

const amount = (value: number, credit: (rs: string) => string) => (value < 0 ? credit(pkr(-value)) : pkr(value))

function Result({ result, imported, exported }: { result: SolarResult; imported: number; exported: number }) {
  const { t } = useApp()
  const s = t.solar
  return (
    <div className="min-w-0">
      <h3 className="mb-1 text-sm font-semibold">{s.schemes[result.kind]}</h3>
      <dl>
        <Line label={s.fromGrid}>{n1(imported)}</Line>
        <Line label={s.toGrid}>{n1(exported)}</Line>
        {result.kind === 'old' && <Line label={s.billedUnits}>{n1(result.billed_kwh)}</Line>}
        {result.energy !== null && <Line label={s.energy}>{pkr(result.energy)}</Line>}
        <Line label={s.creditLine(n1(result.credited_kwh), n2(result.rate))}>{pkr(result.credit)}</Line>
        {result.net !== null && (
          <Line label={s.net}>
            <span className="text-lg font-bold">{amount(result.net, s.inCredit)}</span>
            {result.net_if_protected !== null && <span className="text-muted block text-xs font-normal">{s.ifProtected(amount(result.net_if_protected, s.inCredit))}</span>}
          </Line>
        )}
      </dl>
    </div>
  )
}

function LatestMonth({ item }: { item: SolarMonth }) {
  const { t } = useApp()
  const s = t.solar
  const expected = item.results[0].credit
  return (
    <Card title={s.latest(month(item.month))} note={item.priced ? s.excluded : s.unpriced}>
      <div className={`grid gap-6 ${item.results.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {item.results.map((result) => <Result key={result.kind} result={result} imported={item.imported_kwh} exported={item.exported_kwh} />)}
      </div>
      <div className="mt-4 space-y-3">
        {item.results.length > 1 && <Notice>{s.bothShown}</Notice>}
        {item.credit_check && item.credit_pkr !== null && (
          <Notice tone={CREDIT_TONE[item.credit_check]}>{s.check[item.credit_check](pkr(item.credit_pkr), pkr(expected))}</Notice>
        )}
        {item.panels && (
          <Notice tone={item.panels.low ? 'warning' : 'good'}>
            {(item.panels.low ? s.panelsLow : s.panelsFine)(n0(item.generated_kwh!), n0(item.panels.expected_low), n0(item.panels.expected_high))}
          </Notice>
        )}
        <Notice>{item.used_kwh !== null && item.self_used_kwh !== null
          ? s.realUse(n0(item.used_kwh), n0(item.self_used_kwh), item.self_used_percent)
          : s.realUseUnknown}</Notice>
      </div>
    </Card>
  )
}

export default function Solar() {
  const { t, profile, notify, notifyError } = useApp()
  const { data, failed, reload } = useApi<SolarData>('/solar')
  const [removing, setRemoving] = useState(false)
  const [tab, setTab] = useState<'overview' | 'bills' | 'setup'>('overview')
  const [loading, setLoading] = useState(false)
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />
  const s = t.solar

  async function removeMonth(id: number) {
    try {
      await api.delete(`/solar/months/${id}`)
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    void reload()
  }

  async function loadSample() {
    setLoading(true)
    try {
      await api.post('/solar/sample')
      setTab('overview')
      await reload()
    } catch (error) {
      notifyError(error)
    } finally {
      setLoading(false)
    }
  }

  async function removeSystem() {
    try {
      await api.delete('/solar')
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    setRemoving(false)
    void reload()
  }

  return (
    <>
      <PageHeader title={s.title} intro={s.intro} />
      {!data.system ? (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.2fr]">
          <Card>
            <div className="flex items-start gap-3">
              <span className="bg-brand-soft text-brand-ink grid size-11 shrink-0 place-items-center rounded-xl"><Sun size={22} aria-hidden /></span>
              <div>
                <h2 className="font-semibold">{s.whyTitle}</h2>
                <p className="text-muted mt-1 mb-3 text-sm">{s.whyNote}</p>
                <ul className="space-y-2 text-sm">
                  <li><Badge tone="plain">{s.schemes.old}</Badge> {s.exampleOld}</li>
                  <li><Badge tone="plain">{s.schemes.new}</Badge> {s.exampleNew}</li>
                </ul>
                {profile!.is_demo && (
                  <div className="mt-5">
                    <Button variant="amber" icon={Sun} busy={loading} onClick={() => void loadSample()}>{s.sample}</Button>
                    <p className="text-muted mt-2 text-xs">{s.sampleNote}</p>
                  </div>
                )}
              </div>
            </div>
          </Card>
          <SetupForm data={data} onSaved={() => { setTab('bills'); void reload() }} />
        </div>
      ) : (
        <>
          <Tabs tabs={[['overview', s.tabs.overview], ['bills', s.tabs.bills], ['setup', s.tabs.setup]]} value={tab} onChange={setTab} />
          {tab === 'overview' && <SolarOverview data={data} onChanged={reload} onAddMonth={() => setTab('bills')} />}
          {tab === 'bills' && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <MonthForm onSaved={reload} />
              {data.months.length > 0 && <LatestMonth item={data.months[0]} />}
              {data.months.length > 0 && (
                <Card title={s.history}>
                  <Table numeric={[1, 2, 3]} head={[t.common.month, s.fromGrid, s.toGrid, s.netShort, '']} rows={data.months.map((item) => [
                    month(item.month), n1(item.imported_kwh), n1(item.exported_kwh),
                    item.results.length === 1 && item.results[0].net !== null ? amount(item.results[0].net, s.inCredit) : '–',
                    <IconButton icon={Trash2} label={`${t.common.delete}: ${month(item.month)}`} onClick={() => void removeMonth(item.id)} />,
                  ])} />
                </Card>
              )}
            </div>
          )}
          {tab === 'setup' && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <SetupForm data={data} onSaved={reload} />
              <div className="space-y-4">
                {data.warnings.map((item) => <Notice key={item.text} tone={item.tone}>{item.text}</Notice>)}
                <Button variant="ghost" icon={Trash2} onClick={() => setRemoving(true)}>{s.remove}</Button>
              </div>
            </div>
          )}
        </>
      )}
      {removing && <Confirm title={s.removeTitle} note={s.removeNote} action={t.common.delete} onConfirm={removeSystem} onClose={() => setRemoving(false)} />}
    </>
  )
}
