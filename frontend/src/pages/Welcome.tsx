import { Activity, BatteryCharging, CircleHelp, Compass, Play, Plug } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Brand, LanguageSwitch } from '../components/Layout'
import { GuideSteps } from '../components/GuideSteps'
import { HowToVideo } from '../components/HowToVideo'
import { UnitMeter } from '../components/UnitMeter'
import { Badge, Button, Modal } from '../components/ui'
import { useApp } from '../context/AppContext'
import { store } from '../services/workspace'
import type { ActiveGuard, UnitWatch } from '../services/types'

const SAMPLE: UnitWatch = {
  limit: 200, cycle_start: '2026-09-01', cycle_end: '2026-09-30', last_reading_date: '2026-09-10', used_kwh: 71.3, is_partial: false,
  days_elapsed: 10, days_remaining: 20, current_per_day: 7.1, safe_per_day: 6.4, projected_kwh: 214, status: 'risk',
}
/** The same figures the demo home gets from the server. backend/tests/test_api.py pins them. */
const SAMPLE_GUARD: ActiveGuard = {
  applies: true, protected: true, assumed: false, high_load: false, months_known: 6, crossed_months: [], recovery_months: 0, load_kw: 2,
  used: 71.3, projected: 214, units_left: 128.7, safe_per_day: 6.4, days_remaining: 20, will_cross: true,
  bill: { units: 214, protected: false, slab: '201-300', rate: 33.1, energy: 7083, fixed: 700, total: 7783 },
  planned: null, planned_bill: null, needs_cut: true,
  at_200: { units: 200, protected: true, slab: '101-200', rate: 13.01, energy: 2355, fixed: 600, total: 2955 },
  at_201: { units: 201, protected: false, slab: '201-300', rate: 33.1, energy: 6653, fixed: 700, total: 7353 },
  jump: 4398, source: '', source_url: '', effective: '2026-02-11',
}
const OFFERED_KEY = 'bb.offered'
const ICONS = [Plug, Activity, BatteryCharging]

export default function Welcome() {
  const { t, openDemo, openOwn, profile, startTour } = useApp()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<'demo' | 'own'>()
  const [guide, setGuide] = useState<'open' | 'playing'>()
  const [offer, setOffer] = useState(() => !profile?.onboarded && !store.get(OFFERED_KEY))
  const returning = profile?.onboarded && !profile.is_demo

  function closeOffer() {
    store.set(OFFERED_KEY, '1')
    setOffer(false)
  }

  async function demo() {
    setBusy('demo')
    if (await openDemo()) navigate('/')
    else setBusy(undefined)
  }

  /** The tour needs a home with data in it, so a new visitor sees it on the demo home. */
  async function tour() {
    closeOffer()
    setBusy('demo')
    if (await openDemo()) {
      navigate('/')
      startTour()
    } else setBusy(undefined)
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
              <Button variant="ghost" icon={CircleHelp} onClick={() => setGuide('open')} className="mt-3 -ml-4">{t.guide.title}</Button>
              <p className="text-muted mt-1 text-sm">{t.welcome.demoNote}</p>
            </div>
            <figure>
              <UnitMeter watch={SAMPLE} guard={SAMPLE_GUARD} actions={false} />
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
        {offer && (
          <Modal title={t.guide.offerTitle} onClose={closeOffer}>
            <p className="text-muted leading-relaxed">{t.guide.offer}</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button icon={Compass} onClick={tour}>{t.tour.start}</Button>
              <Button icon={Play} variant="secondary" onClick={() => { closeOffer(); setGuide('playing') }}>{t.guide.watch}</Button>
              <Button variant="ghost" onClick={closeOffer}>{t.guide.skip}</Button>
            </div>
            <div className="mt-5 flex justify-center"><LanguageSwitch /></div>
          </Modal>
        )}
        {guide && <Modal title={t.guide.title} onClose={() => setGuide(undefined)}><HowToVideo autoPlay={guide === 'playing'} /><GuideSteps links={false} /></Modal>}
      </div>
    </div>
  )
}
