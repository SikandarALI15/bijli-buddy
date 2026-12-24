import { Activity, ArrowRight, BatteryCharging, LayoutDashboard, MessageCircle, PiggyBank, Plug, PowerOff, ReceiptText, SolarPanel } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'

const STEPS = [['/appliances', Plug], ['/bill', ReceiptText], ['/usage', Activity], ['/', LayoutDashboard], ['/save', PiggyBank]] as const
const EXTRAS = [['/backup', BatteryCharging], ['/outages', PowerOff], ['/solar', SolarPanel], ['/assistant', MessageCircle]] as const

/** The five steps of using the app. Links are left out on the welcome page, where the other pages are not open yet. */
export function GuideSteps({ links = true }: { links?: boolean }) {
  const { t } = useApp()
  return (
    <ol className="space-y-3">
      {STEPS.map(([path, Icon], index) => {
        const [title, text, action] = t.guide.steps[index]
        return (
          <li key={path} className="border-line bg-surface flex gap-4 rounded-2xl border p-4 sm:p-5">
            <span className="bg-brand-soft text-brand-ink grid size-10 shrink-0 place-items-center rounded-xl"><Icon size={20} aria-hidden /></span>
            <div className="min-w-0">
              <h2 className="font-semibold">{index + 1}. {title}</h2>
              <p className="text-muted mt-1 text-sm leading-relaxed">{text}</p>
              {links && (
                <Link to={path} className="text-brand-ink mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline">
                  {action} <ArrowRight size={15} aria-hidden />
                </Link>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function GuideExtras() {
  const { t } = useApp()
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {EXTRAS.map(([path, Icon], index) => (
        <li key={path}>
          <Link to={path} className="border-line hover:bg-raised flex h-full items-center gap-3 rounded-xl border p-3">
            <Icon size={19} className="text-brand-ink shrink-0" aria-hidden />
            <span><span className="block text-sm font-semibold">{t.guide.extras[index][0]}</span><span className="text-muted block text-sm">{t.guide.extras[index][1]}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
