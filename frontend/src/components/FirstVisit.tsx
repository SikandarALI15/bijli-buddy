import { Compass, Play } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { store } from '../services/workspace'
import { GuideSteps } from './GuideSteps'
import { HowToVideo } from './HowToVideo'
import { LanguageSwitch } from './Layout'
import { Button, Modal } from './ui'

const OFFERED_KEY = 'bb.offered'

/** Offers the tour and the video once in each browser, whichever page is opened first. */
export function FirstVisit() {
  const { t, profile, openDemo, startTour, markGuideSeen } = useApp()
  const navigate = useNavigate()
  const [offer, setOffer] = useState(() => !store.get(OFFERED_KEY))
  const [watching, setWatching] = useState(false)
  const [busy, setBusy] = useState(false)

  function close() {
    store.set(OFFERED_KEY, '1')
    setOffer(false)
  }

  /** The tour needs a home with data in it, so a new visitor sees it on the demo home. */
  async function tour() {
    setBusy(true)
    if (profile?.onboarded || (await openDemo())) {
      close()
      navigate('/')
      startTour()
    }
    setBusy(false)
  }

  if (watching) {
    return <Modal title={t.guide.title} onClose={() => setWatching(false)}><HowToVideo autoPlay /><GuideSteps links={false} /></Modal>
  }
  if (!offer) return null
  return (
    <Modal title={t.guide.offerTitle} onClose={close}>
      <p className="text-muted leading-relaxed">{t.guide.offer}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Button icon={Play} disabled={busy} onClick={() => { close(); markGuideSeen(); setWatching(true) }}>{t.guide.watch}</Button>
        <Button icon={Compass} variant="secondary" busy={busy} onClick={tour}>{t.tour.start}</Button>
        <Button variant="ghost" disabled={busy} onClick={close}>{t.guide.skip}</Button>
      </div>
      <div className="mt-5 flex justify-center"><LanguageSwitch /></div>
    </Modal>
  )
}
