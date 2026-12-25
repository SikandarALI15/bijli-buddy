import { CircleCheck, Gauge, OctagonAlert, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import type { Guard, UnitWatch } from '../services/types'
import { n0, n1 } from '../utils/format'
import { GuardPanel } from './GuardPanel'
import { buttonClass } from './ui'

/** The rolling digits people already know from the meter outside their door. */
function Digits({ value }: { value: number }) {
  const digits = String(Math.round(value)).padStart(4, '0')
  return (
    <div className="flex gap-1" role="img" aria-label={n0(value)}>
      {[...digits].map((digit, index) => (
        <span key={index} className="grid h-16 w-11 place-items-center rounded-md bg-gradient-to-b from-[#04091a] via-[#1b2d55] to-[#04091a] text-4xl font-bold text-white tabular-nums ring-1 ring-white/15 sm:h-20 sm:w-14 sm:text-5xl">
          {digit}
        </span>
      ))}
    </div>
  )
}

const STATUS = {
  safe: { icon: CircleCheck, text: 'text-[#5fd6ab]', fill: '#14b89a' },
  risk: { icon: TriangleAlert, text: 'text-[#ffc56b]', fill: '#ffb020' },
  over: { icon: OctagonAlert, text: 'text-[#ff9b93]', fill: '#f2645a' },
}

export function UnitMeter({ watch, guard, actions = true }: { watch: UnitWatch | null; guard?: Guard; actions?: boolean }) {
  const { t } = useApp()
  if (!watch) {
    return (
      <section data-tour="meter" className="bg-navy flex h-full flex-col justify-center rounded-2xl p-6 text-white">
        <Gauge className="text-amber mb-3" aria-hidden />
        <h2 className="text-lg font-semibold">{t.meter.empty}</h2>
        <p className="mt-1 mb-5 max-w-md text-sm text-[#b4c2de]">{t.meter.emptyNote}</p>
        <Link to="/usage" className={`${buttonClass('amber')} self-start`}>{t.meter.addReading}</Link>
        {guard?.applies && <GuardPanel guard={guard} />}
      </section>
    )
  }

  const onPlan = guard?.applies && guard.will_cross && !guard.needs_cut
  const { fill } = STATUS[watch.status]
  const { icon: Icon, text } = STATUS[onPlan ? 'safe' : watch.status]
  const scale = Math.max(watch.limit, watch.projected_kwh, watch.used_kwh) * 1.08
  const at = (value: number) => `${Math.min(100, (value / scale) * 100)}%`
  return (
    <section data-tour="meter" className="bg-navy h-full min-w-0 rounded-2xl p-5 text-white sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div>
          <h2 className="mb-2.5 text-sm font-medium text-[#b4c2de]">{t.meter.title}</h2>
          <div className="flex items-end gap-2.5">
            <Digits value={watch.used_kwh} />
            <span className="pb-1 text-sm text-[#b4c2de]">{t.common.units}</span>
          </div>
        </div>
        <p className={`flex items-center gap-2 text-sm font-semibold ${text}`}><Icon size={18} aria-hidden />{onPlan ? t.guard.onPlan : t.meter[watch.status]}</p>
      </div>

      <div className="mt-6 mb-5">
        <div className="mb-1.5 flex justify-between gap-4 text-xs text-[#b4c2de]">
          <span>{t.meter.projected(n0(watch.projected_kwh))}</span>
          <span>{t.meter.limit(n0(watch.limit))}</span>
        </div>
        <div className="relative h-3 rounded-full bg-white/12">
          <div className="absolute inset-y-0 left-0 rounded-full opacity-35" style={{ width: at(watch.projected_kwh), background: fill }} />
          <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700" style={{ width: at(watch.used_kwh), background: fill }} />
          <div className="absolute -inset-y-1.5 w-0.5 bg-white" style={{ left: at(watch.limit) }} />
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {[
          [t.meter.safeDay, watch.safe_per_day === null ? '–' : n1(watch.safe_per_day)],
          [t.meter.nowDay, n1(watch.current_per_day)], [t.meter.daysLeft, n0(watch.days_remaining)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-xs leading-snug text-[#b4c2de]">{label}</dt>
            <dd className="text-xl font-bold tabular-nums sm:text-2xl">{value}</dd>
          </div>
        ))}
      </dl>
      {watch.is_partial && <p className="mt-3 text-xs text-[#b4c2de]">{t.meter.partial}</p>}
      {guard?.applies && <GuardPanel guard={guard} />}
      {actions && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/usage" className={buttonClass('amber')}>{t.meter.addReading}</Link>
          <Link to="/bill#limit" className={buttonClass('onNavy')}>{t.meter.changeLimit}</Link>
        </div>
      )}
    </section>
  )
}
