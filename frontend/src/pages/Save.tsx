import { Check, Leaf, PiggyBank, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Simulator } from '../components/Simulator'
import { Badge, Button, buttonClass, Card, Empty, ErrorState, Notice, PageHeader, PageSkeleton, Tabs } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Recommendations, Suggestion } from '../services/types'
import { day, n0, n1, pkr } from '../utils/format'

const PRIORITY_TONE = { high: 'critical', medium: 'warning', low: 'info' } as const

function SuggestionCard({ item, willCross, onDecide }: { item: Suggestion; willCross: boolean; onDecide: (action: 'adopt' | 'dismiss') => Promise<void> }) {
  const { t } = useApp()
  const [busy, setBusy] = useState<'adopt' | 'dismiss'>()
  const decide = async (action: 'adopt' | 'dismiss') => {
    setBusy(action)
    await onDecide(action)
    setBusy(undefined)
  }
  return (
    <article data-tour="suggestion" className="border-line bg-surface rounded-2xl border p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap gap-1.5">
            <Badge tone={PRIORITY_TONE[item.priority]}>{t.save.priority[item.priority]}</Badge>
            <Badge tone="plain">{t.save.kind[item.kind]}</Badge>
            {willCross && item.guard?.keeps_under && <Badge tone="good">{t.guard.keepsUnder}</Badge>}
          </div>
          <h2 className="text-lg leading-snug font-semibold">{item.title}</h2>
          <p className="mt-1">{item.action}</p>
          {willCross && item.guard && <p className="text-muted mt-1 text-sm">{t.guard.cut(n0(item.guard.units_after), pkr(item.guard.bill_now), pkr(item.guard.bill_after))}</p>}
        </div>
        <div className="sm:min-w-32 sm:text-right">
          {item.guard?.keeps_under && willCross ? (
            <>
              <p className="text-2xl font-bold tabular-nums">{pkr(item.guard.bill_saving)}</p>
              <p className="text-muted text-sm">{t.guard.cycleSaving}</p>
            </>
          ) : item.kwh_saved === null ? <p className="text-muted text-sm">{t.save.noFigure}</p> : (
            <>
              <p className="text-2xl font-bold tabular-nums">{item.pkr_saved === null ? `${n1(item.kwh_saved)} ${t.common.units}` : pkr(item.pkr_saved)}</p>
              <p className="text-muted text-sm">{item.pkr_saved !== null && item.kwh_saved > 0 && `${n1(item.kwh_saved)} ${t.common.units} `}{t.common.perMonth}</p>
            </>
          )}
        </div>
      </div>
      <dl className="text-muted mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div><dt className="text-ink font-semibold">{t.save.problem}</dt><dd>{item.problem}</dd></div>
        <div><dt className="text-ink font-semibold">{t.save.why}</dt><dd>{item.why}</dd></div>
      </dl>
      {item.assumption && <p className="text-muted border-line mt-3 border-t pt-3 text-xs leading-relaxed">{item.assumption}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {item.kind !== 'tip' && <Button icon={Check} busy={busy === 'adopt'} disabled={Boolean(busy)} onClick={() => decide('adopt')}>{item.kind === 'upgrade' ? t.save.bought : t.save.adopt}</Button>}
        <Button variant="ghost" busy={busy === 'dismiss'} disabled={Boolean(busy)} onClick={() => decide('dismiss')}>{t.save.dismiss}</Button>
      </div>
    </article>
  )
}

function Suggestions() {
  const { t, notify, notifyError } = useApp()
  const { data, failed, reload } = useApi<Recommendations>('/recommendations')
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />
  if (!data.has_appliances) {
    return <Card><Empty icon={PiggyBank} title={t.save.empty} note={t.save.emptyNote} action={<Link to="/appliances" className={buttonClass()}>{t.appliances.add}</Link>} /></Card>
  }
  const { expected_savings: savings, progress, plan } = data
  const willCross = data.guard.applies && data.guard.needs_cut

  async function decide(item: Suggestion, action: 'adopt' | 'dismiss') {
    try {
      await api.post(`/recommendations/${item.key}/${action}`)
      if (action === 'adopt') notify(t.save.adopted)
    } catch (error) {
      notifyError(error)
    }
    await reload()
  }

  async function undo(id: number) {
    try {
      const { data: result } = await api.delete<{ appliance_restored: boolean }>(`/recommendations/history/${id}`)
      const adopted = data!.history.find((row) => row.id === id)?.status === 'adopted'
      if (adopted) notify(result.appliance_restored ? t.save.restored : t.save.keptEdits)
    } catch (error) {
      notifyError(error)
    }
    await reload()
  }

  return (
    <div className="space-y-4">
      <section className="bg-navy grid gap-6 rounded-2xl p-5 text-white sm:grid-cols-2 sm:p-6">
        <div>
          <h2 className="text-sm text-[#b4c2de]">{t.save.total}</h2>
          <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{plan?.keeps_under ? pkr(plan.bill_saving) : savings.pkr === null ? `${n1(savings.kwh)} ${t.common.units}` : pkr(savings.pkr)} <span className="text-base font-medium text-[#b4c2de]">{plan?.keeps_under ? '' : t.common.perMonth}</span></p>
          <p className="mt-2 text-sm text-[#b4c2de]">{plan?.keeps_under ? t.guard.planNote : t.save.totalNote}</p>
        </div>
        <div className="self-center">
          <div className="flex justify-between text-sm"><span>{t.save.goal(n0(progress.goal_percent))}</span><b className="tabular-nums">{progress.percent}%</b></div>
          <div className="my-2 h-3 rounded-full bg-white/12"><div className="h-full rounded-full bg-[#14b89a] transition-[width] duration-700" style={{ width: `${progress.percent}%` }} /></div>
          <p className="text-sm text-[#b4c2de]">{progress.adopted_count ? t.dashboard.progressNote(n1(progress.adopted_kwh), n1(progress.goal_kwh)) : t.dashboard.progressEmpty}</p>
        </div>
      </section>

      {data.guard.applies && data.guard.will_cross && !data.guard.needs_cut && data.guard.planned !== null && data.guard.planned_bill && (
        <Notice tone="good"><b>{t.guard.onPlan}.</b> {t.guard.planned(n0(data.guard.planned), pkr(data.guard.planned_bill.total))}</Notice>
      )}
      {plan && (
        <Notice tone={plan.keeps_under ? 'good' : 'warning'}>
          <b>{plan.keeps_under ? t.guard.plan(n0(plan.units_after)) : t.guard.planShort(n0(plan.units_after))}</b> {plan.titles.join(' + ')}. {t.guard.planBill(pkr(plan.bill_now), pkr(plan.bill_after))}
        </Notice>
      )}
      {data.items.length === 0 && <Card><Empty icon={Leaf} title={t.save.allDone} note={t.save.allDoneNote} /></Card>}
      {data.items.map((item) => <SuggestionCard key={item.key} item={item} willCross={willCross} onDecide={(action) => decide(item, action)} />)}

      {data.history.length > 0 && (
        <Card title={t.save.history}>
          <ul>
            {data.history.map((row) => (
              <li key={row.id} className="border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2.5 last:border-0">
                <Badge tone={row.status === 'adopted' ? 'good' : 'plain'}>{row.status === 'adopted' ? t.save.done : t.save.dismissed}</Badge>
                <span className="min-w-40 flex-1 text-sm">{row.title}<span className="text-muted block text-xs">{day(row.acted_on)}{row.status === 'adopted' && row.kwh_saved !== null && `, ${n1(row.kwh_saved)} ${t.common.units}${row.pkr_saved === null ? '' : `, ${pkr(row.pkr_saved)}`} ${t.common.perMonth}`}</span></span>
                <Button variant="ghost" icon={RotateCcw} onClick={() => void undo(row.id)}>{t.save.undo}</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

export default function Save() {
  const { t } = useApp()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'simulator' ? 'simulator' : 'suggestions'
  return (
    <>
      <PageHeader title={t.save.title} intro={t.save.intro} />
      <Tabs tabs={[['suggestions', t.save.tabs.suggestions], ['simulator', t.save.tabs.simulator]]} value={tab} onChange={(value) => setParams({ tab: value }, { replace: true })} />
      {tab === 'suggestions' ? <Suggestions /> : <Simulator />}
    </>
  )
}
