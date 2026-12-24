import { ArrowRight, CircleCheck, CircleDashed } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BillTrendChart, BreakdownChart, DailyChart, MonthlyChart } from '../components/charts'
import { UnitMeter } from '../components/UnitMeter'
import { Badge, Card, ErrorState, Notice, PageSkeleton } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import type { Dashboard as Data } from '../services/types'
import { day, month, n0, n1, n2, pkr } from '../utils/format'

function Stat({ label, value, note, children }: { label: string; value: string | null; note: string; children?: ReactNode }) {
  return (
    <div className="border-line bg-surface flex flex-col rounded-2xl border p-4 sm:p-5">
      <h2 className="text-muted text-sm font-medium">{label}</h2>
      <p className={`mt-1.5 text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${value === null ? 'text-muted' : ''}`}>{value ?? '–'}</p>
      {children}
      <p className="text-muted mt-auto pt-1.5 text-xs leading-relaxed sm:text-sm">{note}</p>
    </div>
  )
}

export default function Dashboard() {
  const { t } = useApp()
  const { data, failed, reload } = useApi<Data>('/dashboard')
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />

  const { estimate, previous, expected_savings: savings, top_appliance: top, progress, price, counts } = data
  const d = t.dashboard
  const steps: [boolean, string][] = [[counts.appliances > 0, '/appliances'], [price.rate !== null, '/bill'], [counts.readings > 1, '/usage']]

  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{d.hello(data.name)}</h1>
        {data.is_demo && <Badge tone="warning">{t.common.demoData}</Badge>}
        <p className="text-muted w-full text-sm">{d.asOf(day(data.as_of))}</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <UnitMeter watch={data.unit_watch} guard={data.guard} />
        {steps.every(([done]) => done) ? (
          <Card title={d.attention}>
            {data.messages.length === 0 && <Notice tone="good">{d.allGood}</Notice>}
            <ul className="space-y-2.5">
              {data.messages.map((message) => (
                <li key={message.text}>
                  <Link to={`/${message.link}`} className="block rounded-xl transition-opacity hover:opacity-80"><Notice tone={message.tone}>{message.text}</Notice></Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card title={d.setupTitle}>
            <ol className="space-y-2">
              {steps.map(([done, path], index) => (
                <li key={path}>
                  <Link to={path} className="border-line hover:bg-raised flex items-center gap-3 rounded-xl border p-3">
                    {done ? <CircleCheck className="text-good-ink shrink-0" aria-label={t.save.done} /> : <CircleDashed className="text-muted shrink-0" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold ${done ? 'text-muted line-through' : ''}`}>{d.setup[index][0]}</span>
                      <span className="text-muted block text-sm">{d.setup[index][1]}</span>
                    </span>
                    {!done && <ArrowRight size={17} className="text-muted shrink-0" aria-hidden />}
                  </Link>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Stat label={d.estUnits} value={estimate.kwh === null ? null : `${n0(estimate.kwh)} ${t.common.units}`} note={d.basis[estimate.basis]} />
        {data.guard.applies && data.guard.bill ? (
          <Stat label={d.estCost} value={pkr(data.guard.bill.total)} note={t.guard.beforeTax}>
            {estimate.cost !== null && price.rate !== null && <p className="text-muted mt-1 text-xs sm:text-sm">{t.guard.average(pkr(estimate.cost))}</p>}
          </Stat>
        ) : <Stat label={d.estCost} value={estimate.cost === null ? null : pkr(estimate.cost)} note={price.rate === null ? d.noPrice : d.atRate(n2(price.rate))} />}
        <Stat label={previous.month ? `${d.previous} (${month(previous.month)})` : d.previous} value={previous.kwh === null ? null : `${n0(previous.kwh)} ${t.common.units}`}
          note={previous.kwh === null ? d.noPrevious : previous.change_percent === null ? '' : d.vsPrevious(n1(Math.abs(previous.change_percent)), previous.change_percent >= 0)} />
        <Stat label={d.savings} value={savings.count === 0 ? null : savings.pkr === null ? `${n1(savings.kwh)} ${t.common.units}` : pkr(savings.pkr)} note={savings.count ? d.savingsNote(savings.count) : d.noSavings} />
        <Stat label={d.top} value={top?.name ?? null} note={top ? d.topNote(n0(top.monthly_kwh), n0(top.share_percent)) : d.noTop} />
        <Stat label={d.progress} value={`${progress.percent}%`} note={progress.adopted_count ? d.progressNote(n1(progress.adopted_kwh), n1(progress.goal_kwh)) : d.progressEmpty}>
          <div className="bg-brand-soft mt-2.5 h-2 rounded-full" role="progressbar" aria-label={d.progress} aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="bg-teal h-full rounded-full transition-[width] duration-700" style={{ width: `${progress.percent}%` }} />
          </div>
        </Stat>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <DailyChart data={data.charts.daily} />
        <BreakdownChart rows={data.charts.appliances} />
        <MonthlyChart data={data.charts.monthly} />
        <BillTrendChart data={data.charts.monthly} />
      </div>
    </>
  )
}
