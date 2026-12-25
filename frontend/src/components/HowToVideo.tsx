import { Play } from 'lucide-react'
import { useRef, useState } from 'react'
import { useApp } from '../context/AppContext'

/** The recorded walkthrough. Nothing but the poster is downloaded until the user asks to play it. */
export function HowToVideo({ autoPlay = false }: { autoPlay?: boolean }) {
  const { t } = useApp()
  const video = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(autoPlay)
  return (
    <figure className="mb-4 text-center">
      <div className="relative inline-block max-w-full">
        <video ref={video} autoPlay={autoPlay} controls playsInline preload="none" poster="/how-to-urdu.jpg" aria-label={t.guide.video} onPlay={() => setStarted(true)}
          className="border-line bg-navy block aspect-[9/16] h-auto max-h-[75dvh] max-w-full rounded-2xl border">
          <source src="/how-to-urdu.mp4" type="video/mp4" />
        </video>
        {/* The player's own controls can sit below the fold on a phone, so the first play gets a button near the top. */}
        {!started && (
          <button type="button" aria-label={t.guide.play} onClick={() => void video.current?.play().catch(() => undefined)}
            className="bg-amber text-navy absolute top-[24%] left-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow-lg transition-transform hover:scale-105">
            <Play size={28} fill="currentColor" className="ml-1" aria-hidden />
          </button>
        )}
      </div>
      <figcaption className="text-muted mt-2 text-sm">{t.guide.videoNote}</figcaption>
    </figure>
  )
}
