import {
  Activity, BatteryCharging, CircleHelp, EllipsisVertical, LayoutDashboard, MessageCircle, Moon, PiggyBank, Plug, PowerOff,
  ReceiptText, Settings, SolarPanel, Sun, Zap, type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { day } from '../utils/format'
import { Modal } from './ui'

const ITEMS = [
  ['/', 'dashboard', LayoutDashboard], ['/appliances', 'appliances', Plug], ['/bill', 'bill', ReceiptText],
  ['/save', 'save', PiggyBank], ['/usage', 'usage', Activity], ['/backup', 'backup', BatteryCharging],
  ['/outages', 'outages', PowerOff], ['/solar', 'solar', SolarPanel], ['/assistant', 'assistant', MessageCircle],
  ['/guide', 'guide', CircleHelp], ['/settings', 'settings', Settings],
] as const satisfies readonly (readonly [string, string, LucideIcon])[]

export function Brand({ onNavy = false }: { onNavy?: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 text-lg font-bold tracking-tight ${onNavy ? 'text-white' : ''}`}>
      <span className="bg-navy-2 text-amber grid size-9 place-items-center rounded-xl"><Zap size={19} fill="currentColor" aria-hidden /></span>
      Bijli Buddy
    </span>
  )
}

export function LanguageSwitch({ onNavy = false }: { onNavy?: boolean }) {
  const { lang, setLang, t } = useApp()
  return (
    <div role="group" aria-label={t.common.language} className={`flex rounded-lg border p-0.5 ${onNavy ? 'border-white/25' : 'border-line'}`}>
      {([['en', 'English'], ['ur', 'Roman Urdu']] as const).map(([key, label]) => (
        <button key={key} type="button" aria-pressed={lang === key} onClick={() => setLang(key)}
          className={`min-h-9 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${lang === key ? 'bg-[#1d6ff2] text-white' : onNavy ? 'text-white/80 hover:text-white' : 'text-muted hover:text-ink'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

function ThemeButton() {
  const { theme, toggleTheme, t } = useApp()
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button type="button" onClick={toggleTheme} aria-label={t.common.theme} title={t.common.theme} className="text-muted hover:bg-raised hover:text-ink grid size-11 place-items-center rounded-lg">
      <Icon size={18} aria-hidden />
    </button>
  )
}

function DemoBanner() {
  const { profile, openDemo, openOwn, notify, t } = useApp()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  if (!profile?.is_demo) return null
  const link = 'min-h-9 font-semibold underline underline-offset-2 disabled:opacity-50'
  return (
    <div className="bg-amber text-navy flex flex-wrap items-center justify-center gap-x-4 px-4 py-1.5 text-center text-sm">
      <span>{t.demo.banner(day(profile.as_of))}</span>
      <span className="flex gap-4">
        <button type="button" className={link} disabled={busy} onClick={async () => {
          setBusy(true)
          if (await openDemo()) notify(t.demo.resetDone)
          setBusy(false)
        }}>{t.demo.reset}</button>
        <button type="button" className={link} disabled={busy} onClick={async () => { setBusy(true); await openOwn(); navigate('/') }}>{t.demo.exit}</button>
      </span>
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { t, guideSeen } = useApp()
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)

  useEffect(() => {
    setMore(false)
    scrollTo(0, 0)
  }, [pathname])

  const mobile = ITEMS.slice(0, 4)
  const rest = ITEMS.slice(4)
  const inMore = rest.some(([path]) => path === pathname)
  const mobileClass = (active: boolean) => `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? 'text-brand-ink' : 'text-muted'}`

  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="bg-navy fixed inset-y-0 left-0 z-30 hidden w-60 flex-col p-4 lg:flex">
        <div className="mb-7 px-1 pt-1"><Brand onNavy /></div>
        <nav data-tour="more" aria-label={t.nav.main} className="flex flex-col gap-1">
          {ITEMS.map(([path, key, Icon]) => (
            <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? 'bg-[#1d6ff2] text-white' : 'text-[#b4c2de] hover:bg-white/8 hover:text-white'}`}>
              <Icon size={18} aria-hidden /> {t.nav[key]}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto px-3 text-xs leading-relaxed text-[#93a4c6]">{t.tagline}</p>
      </aside>

      <DemoBanner />
      <header className="border-line bg-surface/90 sticky top-0 z-20 flex items-center justify-between gap-2 border-b px-4 py-2 backdrop-blur lg:justify-end lg:px-8">
        <div className="lg:hidden"><Brand /></div>
        <div className="flex items-center gap-1">
          <Link to="/guide" data-tour="guide" className={`text-brand-ink hover:bg-raised flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap ${guideSeen ? '' : 'beckon'}`}>
            <CircleHelp size={18} aria-hidden /> {t.nav.guide}
          </Link>
          <div className="hidden sm:block"><LanguageSwitch /></div>
          <ThemeButton />
        </div>
      </header>

      <main className="enter mx-auto max-w-6xl px-4 pt-5 pb-28 lg:px-8 lg:pt-7 lg:pb-12" key={pathname}>{children}</main>

      <nav aria-label={t.nav.main} className="border-line bg-surface fixed inset-x-0 bottom-0 z-30 flex border-t pb-[env(safe-area-inset-bottom)] lg:hidden">
        {mobile.map(([path, key, Icon]) => (
          <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => mobileClass(isActive)}>
            <Icon size={20} aria-hidden /> {t.nav[key]}
          </NavLink>
        ))}
        <button type="button" data-tour="more" className={mobileClass(inMore)} onClick={() => setMore(true)}>
          <EllipsisVertical size={20} aria-hidden /> {t.nav.more}
        </button>
      </nav>

      {more && (
        <Modal title={t.nav.more} onClose={() => setMore(false)}>
          <nav className="mb-4 grid grid-cols-2 gap-2">
            {rest.map(([path, key, Icon]) => (
              <NavLink key={path} to={path} onClick={() => setMore(false)} className="border-line hover:bg-raised flex min-h-14 items-center gap-3 rounded-xl border px-3 text-sm font-semibold">
                <Icon size={19} className="text-brand-ink" aria-hidden /> {t.nav[key]}
              </NavLink>
            ))}
          </nav>
          <div className="flex justify-center"><LanguageSwitch /></div>
        </Modal>
      )}
    </div>
  )
}
