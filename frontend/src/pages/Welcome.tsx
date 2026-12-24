import { Activity, BatteryCharging, Play, Plug } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Brand, LanguageSwitch } from '../components/Layout'
import { UnitMeter } from '../components/UnitMeter'
import { Badge, Button } from '../components/ui'
import { useApp } from '../context/AppContext'
import type { UnitWatch } from '../services/types'

const SAMPLE: UnitWatch = {
  limit: 200, cycle_start: '2026-09-01', cycle_end: '2026-09-30', last_reading_date: '2026-09-18', used_kwh: 132, is_partial: false,
  days_elapsed: 18, days_remaining: 12, current_per_day: 7.3, safe_per_day: 5.7, projected_kwh: 220, status: 'risk',
}
const ICONS = [Plug, Activity, BatteryCharging]

export default function Welcome() {
  const { t, openDemo, openOwn, profile } = useApp()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<'demo' | 'own'>()
  const returning = profile?.onboarded && !profile.is_demo

  async function demo() {
    setBusy('demo')
    if (await openDemo()) navigate('/')
    else setBusy(undefined)
  }

  async function own() {
    setBusy('own')
    await openOwn()
    // A returning visitor is already onboarded and is sent on to the dashboard from there.
    navigate(returning ? '/' : '/onboarding')
  }

  return (
    <div className="bg-surface min-h-dvh">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 py-4"><Brand /><LanguageSwitch /></header>

        <main className="enter">
          <section className="grid items-center gap-10 py-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-16">
            <div>
              <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight sm:text-5xl">{t.welcome.title}</h1>
              <p className="text-muted mt-5 max-w-xl text-lg leading-relaxed">{t.welcome.intro}</p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Button icon={Play} busy={busy === 'demo'} disabled={Boolean(busy)} onClick={demo} className="px-5">{t.demo.load}</Button>
                <Button variant="secondary" busy={busy === 'own'} disabled={Boolean(busy)} onClick={own} className="px-5">{returning ? t.welcome.continue : t.welcome.own}</Button>
              </div>
              <p className="text-muted mt-3 text-sm">{t.welcome.demoNote}</p>
            </div>
            <figure>
              <UnitMeter watch={SAMPLE} actions={false} />
              <figcaption className="mt-3 text-center"><Badge tone="plain">{t.welcome.sample}</Badge></figcaption>
            </figure>
          </section>

          <ul className="border-line grid gap-8 border-t py-10 sm:grid-cols-3">
            {t.welcome.points.map(([title, text], index) => {
              const Icon = ICONS[index]
              return (
                <li key={title}>
                  <Icon className="text-brand-ink mb-3" aria-hidden />
                  <h2 className="font-semibold">{title}</h2>
                  <p className="text-muted mt-1 text-sm leading-relaxed">{text}</p>
                </li>
              )
            })}
          </ul>
        </main>
        <footer className="border-line text-muted border-t py-6 text-sm">{t.welcome.privacy}</footer>
      </div>
    </div>
  )
}
