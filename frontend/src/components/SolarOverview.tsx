import { ArrowLeft, ArrowRight, House, Plus, SolarPanel, Sparkles, UtilityPole, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import type { SolarData, SolarMonth } from '../services/types'
import { day, month, n0, n1, n2, pkr } from '../utils/format'
import { SolarMixChart, SolarSavingChart } from './charts'
import { Button, Card, Empty, Notice, SelectField, Stat } from './ui'

function Node({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <span className="bg-navy-2 mb-2 grid size-12 place-items-center rounded-2xl text-white sm:size-14"><Icon size={24} aria-hidden /></span>
      <span className="text-xs text-white/75 sm:text-sm">{label}</span>
      <span className="text-lg font-bold tabular-nums sm:text-2xl">{value}</span>
    </div>
  )
}

function Flow({ units, label, to }: { units: string; label: string; to: 'left' | 'right' }) {
  const Icon = to === 'left' ? ArrowLeft : ArrowRight
  return (
    <div className="flex min-w-0 flex-col items-center pt-1 text-center">
      <span className="text-sm font-semibold tabular-nums sm:text-base">{units}</span>
      <Icon size={22} className="text-amber" aria-hidden />
      <span className="text-[11px] leading-tight text-white/75 sm:text-xs">{label}</span>
    </div>
  )
}

/** Panels, home and grid for one month. A dash means the panels' own reading is missing. */
function EnergyFlow({ item }: { item: SolarMonth }) {
  const { t } = useApp()
  const s = t.solar
  const units = (value: number | null) => (value === null ? '–' : n0(value))
  return (
    <section className="bg-navy flex flex-col rounded-2xl p-4 text-white sm:p-6">
      <h2 className="text-sm text-white/85">{s.flowTitle(month(item.month))}</h2>
      <div className="my-auto grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start gap-1.5 py-6 sm:gap-4">
        <Node icon={SolarPanel} label={s.panels} value={units(item.generated_kwh)} />
        <Flow units={units(item.self_used_kwh)} label={s.usedDirect} to="right" />
        <Node icon={House} label={s.home} value={units(item.used_kwh)} />
        <Flow units={units(item.imported_kwh)} label={s.bought} to="left" />
        <Node icon={UtilityPole} label={s.grid} value={units(item.imported_kwh)} />
      </div>
      <p className="border-t border-white/15 pt-3 text-center text-sm text-white/85">{s.sentToGrid(n0(item.exported_kwh))}</p>
    </section>
  )
}

function Care({ data, onChanged }: { data: SolarData; onChanged: () => void }) {
  const { t, notify, notifyError } = useApp()
  const [busy, setBusy] = useState(false)
  const s = t.solar
  const { cleaning, agreement } = data.care!

  async function cleaned() {
    setBusy(true)
    try {
      await api.post('/solar/cleaned')
      notify(t.common.saved)
      onChanged()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title={s.care}>
      <div className="space-y-3">
        <Notice tone={cleaning.due ? 'warning' : cleaning.days === null ? 'info' : 'good'}>
          {cleaning.days === null ? s.neverCleaned : s.cleanedAgo(cleaning.days, cleaning.every_days)}
          {cleaning.loss_percent ? ` ${s.dustLoss(cleaning.loss_percent)}` : ''}
        </Notice>
        <Button variant="secondary" icon={Sparkles} busy={busy} onClick={() => void cleaned()}>{s.cleanedToday}</Button>
        {agreement && (
          <Notice tone={agreement.soon ? 'warning' : 'info'}>
            {agreement.days_left < 0 ? s.ended(day(agreement.ends)) : s.endsOn(day(agreement.ends), agreement.days_left)}
            {agreement.soon && data.system!.agreement === 'old' ? ` ${s.afterOld}` : ''}
          </Notice>
        )}
      </div>
    </Card>
  )
}

function Daytime({ data }: { data: SolarData }) {
  const { t } = useApp()
  const s = t.solar
  const plan = data.daytime!
  const agreement = data.system!.agreement
  return (
    <Card title={s.daytime} note={s.daytimeNote}>
      {plan.items.length > 0 ? (
        <>
          <ul className="mb-3 space-y-1 text-sm">
            {plan.items.map((item) => (
              <li key={item.name} className="flex justify-between gap-4"><span>{item.name}</span><span className="font-semibold tabular-nums">{n1(item.kwh)} {t.common.units}</span></li>
            ))}
          </ul>
          <Notice tone={plan.saving ? 'good' : 'info'}>
            {agreement === 'old' ? s.daytimeOld : plan.saving ? s.daytimeSaving(pkr(plan.saving), n2(plan.gain_per_unit!)) : s.daytimeUnits(n1(plan.kwh))}
          </Notice>
        </>
      ) : <p className="text-muted text-sm">{plan.needs_time ? s.daytimeNeedsTime : s.daytimeNone}</p>}
      {data.battery && <div className="mt-3"><Notice>{s.battery(data.battery.name, n1(data.battery.needed_kwh), n1(data.battery.spare_per_day), data.battery.fill_percent)}</Notice></div>}
    </Card>
  )
}

export function SolarOverview({ data, onChanged, onAddMonth }: { data: SolarData; onChanged: () => void; onAddMonth: () => void }) {
  const { t } = useApp()
  const s = t.solar
  const [chosen, setChosen] = useState('')
  const item = data.months.find((row) => row.month === chosen) ?? data.months[0]
  if (!item) {
    return <Card><Empty icon={SolarPanel} title={s.noMonths} note={s.noMonthsNote} action={<Button icon={Plus} onClick={onAddMonth}>{s.addMonth}</Button>} /></Card>
  }
  const only = item.results.length === 1 ? item.results[0] : null
  const money = (value: number) => (value < 0 ? s.inCredit(pkr(-value)) : pkr(value))
  const { payback } = data
  const checks = [
    item.credit_check && item.credit_check !== 'match' && item.credit_pkr !== null && {
      tone: item.credit_check === 'higher' || item.credit_check === 'carried' ? 'info' as const : 'warning' as const,
      text: s.check[item.credit_check](pkr(item.credit_pkr), pkr(item.results[0].credit)),
    },
    item.panels?.low && { tone: 'warning' as const, text: s.panelsLow(n0(item.generated_kwh!), n0(item.panels.expected_low), n0(item.panels.expected_high)) },
  ].filter((row) => !!row)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="w-44">
          <SelectField label={t.common.month} value={item.month} onChange={setChosen} options={data.months.map((row) => [row.month, month(row.month)])} />
        </div>
        <Button variant="secondary" icon={Plus} onClick={onAddMonth}>{s.addMonth}</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <EnergyFlow item={item} />
        <Card title={s.whatChanged} note={item.changes.length ? undefined : s.nothingToCompare}>
          <div className="space-y-2.5">
            {checks.map((row) => <Notice key={row.text} tone={row.tone}>{row.text}</Notice>)}
            {item.generated_kwh === null && <Notice>{s.realUseUnknown}</Notice>}
            {item.changes.length > 0 && <ul className="list-disc space-y-1.5 pl-5 text-sm">{item.changes.map((line) => <li key={line}>{line}</li>)}</ul>}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={s.share} value={item.solar_share_percent === null ? null : `${item.solar_share_percent}%`} note={item.solar_share_percent === null ? s.needsGeneration : s.shareNote} />
        <Stat label={s.net} value={only?.net == null ? null : money(only.net)} note={only?.net == null ? (item.priced ? s.pickAgreement : s.creditOnly) : s.beforeTax} />
        <Stat label={s.savedMonth} value={item.saving === null ? null : money(item.saving)} note={item.saving === null ? s.savingEmpty : s.savedNote(pkr(item.without_solar!))} />
        <Stat label={s.payback} value={payback?.years == null ? null : s.years(n1(payback.years))}
          note={!payback ? s.savingEmpty : payback.years === null ? s.addCost : s.paybackNote(payback.months, pkr(payback.monthly_saving))} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SolarMixChart data={data.months} />
        <SolarSavingChart data={data.months} />
        <Daytime data={data} />
        <Care data={data} onChanged={onChanged} />
      </div>
      <p className="text-muted mt-4 text-xs leading-relaxed">
        {s.excluded} {data.system!.agreement !== 'none' && s.unclearStatus} <Link to="/" className="underline">{s.gridDashboard}</Link>
      </p>
    </>
  )
}
