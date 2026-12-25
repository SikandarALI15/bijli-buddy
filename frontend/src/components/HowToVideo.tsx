import { useApp } from '../context/AppContext'

/** The recorded walkthrough. Nothing but the poster is downloaded until the user presses play. */
export function HowToVideo() {
  const { t } = useApp()
  return (
    <figure className="mb-4">
      <video controls playsInline preload="none" poster="/how-to.jpg" aria-label={t.guide.video} className="border-line bg-navy aspect-video w-full rounded-2xl border">
        <source src="/how-to.mp4" type="video/mp4" />
      </video>
      <figcaption className="text-muted mt-2 text-sm">{t.guide.videoNote}</figcaption>
    </figure>
  )
}
