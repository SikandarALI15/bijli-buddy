import { Gauge, Trash2, TrendingUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ForecastChart, SavingsTrendChart } from '../components/charts'
import { PhotoFill } from '../components/PhotoFill'
import { UnitMeter } from '../components/UnitMeter'
import {
  Badge, Button, buttonClass, Card, Empty, ErrorState, IconButton, Notice, NumberField, PageHeader, PageSkeleton, Table,
  Tabs, TextField,
} from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Anomalies, Dashboard, Forecast, Reading, Report } from '../services/types'
import { addDays, day, n0, n1, pkr } from '../utils/format'
import { checkNumber, hasErrors } from '../utils/validate'

function ReadingForm({ readings, onSaved }: { readings: Reading[]; onSaved: () => void }) {
  const { t, profile, notify, notifyError, reloadProfile } = useApp()
  const latestDay = profile!.is_demo ? addDays(profile!.as_of, 1) : profile!.as_of
  const taken = (date: string) => readings.some((row) => row.reading_date === date)
  const [date, setDate] = useState(latestDay)
  const [value, setValue] = useState('')
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)

  // Newest first: the first older reading is the floor, the last newer one is the ceiling.
  const floor = readings.find((row) => row.reading_date < date)
  const ceiling = [...readings].reverse().find((row) => row.reading_date > date)
  const number = Number(value)
  const errors = {
    date: !date ? t.errors.required : date > latestDay ? t.usage.future : taken(date) ? t.usage.duplicate : undefined,
    value: checkNumber(value, { required: true, min: 0, max: 99_999_999 }, t)
      ?? (floor && number < floor.reading_kwh ? t.usage.tooLow(n1(floor.reading_kwh), day(floor.reading_date))
        : ceiling && number > ceiling.reading_kwh ? t.usage.tooHigh(n1(ceiling.reading_kwh), day(ceiling.reading_date)) : undefined),
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.post('/readings', { reading_date: date, reading_kwh: number })
      if (profile!.is_demo) {
        await reloadProfile() // the demo's date moves forward with a new reading
        if (date >= latestDay) setDate(addDays(date, 1))
      }
      setValue('')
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
    <Card tour="reading" title={t.usage.addTitle}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <PhotoFill<{ reading_kwh: number | null; plausible: boolean }> kind="meter" onRead={({ reading_kwh, plausible }) => {
          if (reading_kwh === null) return false
          setValue(String(reading_kwh))
          setShown(true)
          return plausible || t.photo.odd(n0(reading_kwh))
        }} />
        <TextField type="date" label={t.common.date} value={date} max={latestDay} onChange={setDate} error={shown ? errors.date : undefined} />
        <NumberField label={t.usage.reading} hint={t.usage.readingHint} value={value} onChange={setValue} error={shown ? errors.value : undefined} placeholder={floor ? n0(floor.reading_kwh).replace(/,/g, '') : ''} />
        <Button type="submit" busy={busy} className="w-full">{t.usage.addButton}</Button>
      </form>
    </Card>
  )
}

function Readings() {
  const { t, notify, notifyError } = useApp()
  const readings = useApi<Reading[]>('/readings')
  const dashboard = useApi<Dashboard>('/dashboard')
  const anomalies = useApi<Anomalies>('/anomalies')
  const [all, setAll] = useState(false)
  const reload = () => {
    void readings.reload()
    void dashboard.reload()
    void anomalies.reload()
  }
  if (!readings.data || !dashboard.data || !anomalies.data) {
    return readings.failed || dashboard.failed || anomalies.failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />
  }
  const rows = readings.data
  const check = anomalies.data

  async function remove(id: number) {
    try {
      await api.delete(`/readings/${id}`)
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    reload()
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.35fr]">
        <ReadingForm readings={rows} onSaved={reload} />
        {dashboard.data.unit_watch ? <UnitMeter watch={dashboard.data.unit_watch} guard={dashboard.data.guard} actions={false} /> : <Card><Empty icon={Gauge} title={t.meter.empty} note={t.meter.emptyNote} /></Card>}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.35fr]">
        <Card title={t.usage.unusual} note={t.usage.how}>
          <div className="space-y-2">
            {!check.enough_data ? <Notice>{t.usage.needMore(check.intervals_available, check.intervals_needed)}</Notice>
              : check.items.length === 0 ? <Notice tone="good">{t.usage.noneFound}</Notice>
                : check.items.map((item) => <Notice key={item.date} tone="warning">{item.text}</Notice>)}
          </div>
        </Card>
        <Card title={t.usage.list}>
          {rows.length === 0 ? <p className="text-muted py-4 text-sm">{t.usage.emptyNote}</p> : (
            <>
              <Table head={[t.common.date, 'kWh', t.usage.since, '']} numeric={[1, 2]} rows={(all ? rows : rows.slice(0, 7)).map((row, index) => [
                <>{day(row.reading_date)} {row.source === 'demo' && <span className="block sm:inline"><Badge tone="plain">{t.common.demoData}</Badge></span>}</>, n1(row.reading_kwh),
                rows[index + 1] ? n1(row.reading_kwh - rows[index + 1].reading_kwh) : '–',
                <IconButton icon={Trash2} label={`${t.common.delete}: ${day(row.reading_date)}`} onClick={() => void remove(row.id)} className="-my-2" />,
              ])} />
              {!all && rows.length > 7 && <Button variant="ghost" className="mt-2 w-full" onClick={() => setAll(true)}>{t.usage.showAll} ({rows.length})</Button>}
            </>
          )}
        </Card>
      </div>
    </div>
  )
}

function ForecastTab() {
  const { t } = useApp()
  const { data, failed, reload } = useApi<Forecast>('/forecast')
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />
  if (data.predicted_kwh === null) {
    return <Card><Empty icon={TrendingUp} title={t.usage.noForecast} note={data.explanation[0]} action={<Link to="/bill" className={buttonClass()}>{t.bill.addBill}</Link>} /></Card>
  }
  const tone = { high: 'good', medium: 'info', low: 'warning', none: 'plain' } as const
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.6fr]">
      <Card title={t.usage.forecast} note={data.label}>
        <p className="text-4xl font-bold tracking-tight tabular-nums">{n0(data.predicted_kwh)} <span className="text-muted text-base font-medium">{t.common.units}</span></p>
        {data.estimated_cost !== null && <p className="mt-1 text-lg font-semibold tabular-nums">{pkr(data.estimated_cost)}</p>}
        {data.low_kwh !== null && <p className="text-muted mt-1 text-sm">{t.usage.range(n0(data.low_kwh), n0(data.high_kwh!))}</p>}
        <div className="mt-4"><Badge tone={tone[data.reliability]}>{t.usage.reliability[data.reliability]}</Badge></div>
        <h3 className="mt-5 mb-2 text-sm font-semibold">{t.usage.howForecast}</h3>
        <ul className="text-muted list-disc space-y-1.5 pl-4 text-sm">{data.explanation.map((line) => <li key={line}>{line}</li>)}</ul>
      </Card>
      <ForecastChart data={data} />
    </div>
  )
}

function Reports() {
  const { t } = useApp()
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const { data, failed, reload } = useApi<Report>(`/reports/${period}`)
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />
  return (
    <div className="space-y-4">
      <Card title={period === 'week' ? t.usage.weekly : t.usage.monthly} action={
        <div className="border-line flex rounded-lg border p-0.5">
          {(['week', 'month'] as const).map((key) => (
            <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${period === key ? 'bg-[#1d6ff2] text-white' : 'text-muted'}`}>{key === 'week' ? t.usage.weekly : t.usage.monthly}</button>
          ))}
        </div>
      }>
        {data.rows.length === 0 ? <p className="text-muted py-6 text-center text-sm">{t.usage.noReport}</p> : (
          <Table head={[t.usage.period, t.common.unitsLabel, t.usage.avgDay, t.usage.change, t.usage.highest, t.common.costLabel]} numeric={[1, 2, 3, 4, 5]}
            rows={[...data.rows].reverse().map((row) => [
              <>{day(row.start, false)} – {day(row.end, false)}{row.days_covered < row.days_in_period && <span className="text-muted block text-xs">{t.usage.covered(row.days_covered, row.days_in_period)}</span>}</>,
              n1(row.kwh), n1(row.average_per_day), row.change_percent === null ? '–' : `${row.change_percent > 0 ? '+' : ''}${row.change_percent}%`,
              `${n1(row.highest_kwh)} (${day(row.highest_day, false)})`, row.estimated_cost === null ? '–' : n0(row.estimated_cost),
            ])} />
        )}
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={t.usage.ranking}>
          {data.ranking.length === 0 ? <p className="text-muted text-sm">{t.dashboard.emptyAppliances}</p> : (
            <Table head={['#', t.common.name, t.common.unitsLabel, t.appliances.share, t.common.costLabel]} numeric={[2, 3, 4]}
              rows={data.ranking.map((row, index) => [index + 1, row.name, n1(row.monthly_kwh), `${n1(row.share_percent)}%`, row.monthly_cost === null ? '–' : n0(row.monthly_cost)])} />
          )}
        </Card>
        <SavingsTrendChart data={data.savings_trend} />
      </div>
    </div>
  )
}

const TABS = { readings: Readings, forecast: ForecastTab, reports: Reports }
type Tab = keyof typeof TABS

export default function Usage() {
  const { t } = useApp()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab') as Tab
  const tab: Tab = requested in TABS ? requested : 'readings'
  const Content = TABS[tab]
  return (
    <>
      <PageHeader title={t.usage.title} intro={t.usage.intro} />
      <Tabs tabs={[['readings', t.usage.tabs.readings], ['forecast', t.usage.tabs.forecast], ['reports', t.usage.tabs.reports]]} value={tab} onChange={(value) => setParams({ tab: value }, { replace: true })} />
      <Content />
    </>
  )
}
