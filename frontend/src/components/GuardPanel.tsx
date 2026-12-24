import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { useApp } from '../context/AppContext'
import type { ActiveGuard, SlabBill } from '../services/types'
import { n0, n1, pkr } from '../utils/format'

function Side({ bill, tone }: { bill: SlabBill; tone: string }) {
  const { t } = useApp()
  return (
    <div className={`min-w-0 rounded-xl p-3 ring-1 ${tone}`}>
      <dt className="text-xs text-[#d5def0]">{t.guard.at(n0(bill.units))}</dt>
      <dd className="text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">{pkr(bill.total)}</dd>
    </div>
  )
}

/** The 200-unit cliff, drawn on the navy meter card. Every figure comes from the server's tariff engine. */
export function GuardPanel({ guard }: { guard: ActiveGuard }) {
  const { t } = useApp()
  const g = t.guard
  const Icon = guard.protected ? ShieldCheck : ShieldAlert
  const status = guard.protected ? (guard.assumed ? g.assumed(guard.months_known) : g.protected) : guard.high_load ? g.highLoad : g.unprotected
  return (
    <div className="mt-5 border-t border-white/15 pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <p className={`flex items-center gap-2 font-semibold ${guard.protected ? 'text-[#5fd6ab]' : 'text-[#ff9b93]'}`}><Icon size={18} className="shrink-0" aria-hidden />{status}</p>
        {guard.units_left !== null && <p className="text-[#d5def0]">{guard.units_left > 0 ? g.left(n0(guard.units_left)) : g.crossed}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <Side bill={guard.at_200} tone="bg-[#14b89a]/15 ring-[#14b89a]/50" />
        <Side bill={guard.at_201} tone="bg-[#f2645a]/15 ring-[#f2645a]/60" />
      </dl>
      <p className="mt-2.5 text-sm font-medium">{g.jump(pkr(guard.jump))} {guard.protected && g.lose}</p>
      {guard.bill && guard.projected !== null && <p className="mt-1 text-sm text-[#d5def0]">{g.heading(n0(guard.bill.units), pkr(guard.bill.total))}</p>}
      {guard.planned !== null && guard.planned_bill && <p className="mt-1 text-sm font-semibold text-[#5fd6ab]">{g.planned(n0(guard.planned), pkr(guard.planned_bill.total))}</p>}
      {guard.recovery_months > 0 && <p className="mt-1 text-sm text-[#ffc56b]">{g.recovery(guard.recovery_months)}</p>}
      <p className="mt-2 text-xs leading-relaxed text-[#b4c2de]">{guard.load_kw === null ? g.noLoad : g.load(n1(guard.load_kw))} {g.excluded}</p>
    </div>
  )
}
