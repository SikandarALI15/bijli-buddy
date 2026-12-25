import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Button } from './ui'

/** Page, the data-tour mark on the element to point at, and whether to skip the stop when that element is not there. */
const STOPS = [
  ['/', 'meter', false], ['/appliances', 'add', false], ['/appliances', 'details', true], ['/bill', 'bill', false],
  ['/usage', 'reading', false], ['/save', 'suggestion', true], ['/', 'more', false], ['/', 'guide', false],
] as const
const WAIT_MS = 3000
const GAP = 8

interface Box { top: number; left: number; width: number; height: number }

/** The phone and the desktop menu share a mark, so take the one that is on screen. */
const findTarget = (mark: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${mark}"]`)].find((element) => element.getClientRects().length > 0)

function boxOf(element: HTMLElement): Box {
  const rect = element.getBoundingClientRect()
  const top = Math.max(4, rect.top - GAP)
  const left = Math.max(4, rect.left - GAP)
  return { top, left, width: Math.min(innerWidth - 4, rect.right + GAP) - left, height: Math.min(innerHeight - 4, rect.bottom + GAP) - top }
}

/** Walks through the real pages and lights up one real element at a time. */
export function Tour() {
  const { t, profile, openOwn, endTour } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<Box>()
  const [place, setPlace] = useState<{ top: number; left: number }>()
  const width = Math.min(360, innerWidth - 24)
  const direction = useRef(1)
  const stop = STOPS[index]
  const finished = !stop

  const move = useCallback((by: number) => {
    direction.current = by
    setBox(undefined)
    setIndex((current) => Math.max(0, current + by))
  }, [])

  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    if (stop && pathname !== stop[0]) navigate(stop[0])
  }, [stop, pathname, navigate])

  // Wait for the page to load, bring the element into view, then keep the light on it while things move.
  useEffect(() => {
    if (!stop || pathname !== stop[0]) return
    const [, mark, optional] = stop
    const started = Date.now()
    let shown: HTMLElement | undefined
    const timer = setInterval(() => {
      const target = findTarget(mark)
      if (!target) {
        if (optional && Date.now() - started > WAIT_MS) move(direction.current)
        return
      }
      if (target !== shown) {
        shown = target
        // A tall element is lined up near the top, under the page header, so its start stays visible.
        const rect = target.getBoundingClientRect()
        const tall = rect.height > innerHeight * 0.45
        if (tall || rect.top < 80 || rect.bottom > innerHeight - 80) scrollBy(0, rect.top - (tall ? 90 : (innerHeight - rect.height) / 3))
      }
      const next = boxOf(target)
      setBox((old) => (old && old.top === next.top && old.left === next.left && old.width === next.width && old.height === next.height ? old : next))
    }, 120)
    return () => clearInterval(timer)
  }, [stop, pathname, move])

  // Below or above the element if there is room, else beside it, else over its lower end.
  useLayoutEffect(() => {
    const height = card.current!.offsetHeight
    const centre = { top: Math.max(12, (innerHeight - height) / 2), left: (innerWidth - width) / 2 }
    if (!box) return setPlace(centre)
    const [right, bottom] = [box.left + box.width, box.top + box.height]
    const left = Math.min(Math.max(12, box.left), innerWidth - width - 12)
    const level = Math.min(Math.max(12, box.top), innerHeight - height - 12)
    if (bottom + 12 + height < innerHeight - 12) setPlace({ top: bottom + 12, left })
    else if (box.top - 12 - height > 12) setPlace({ top: box.top - 12 - height, left })
    else if (right + 12 + width < innerWidth - 12) setPlace({ top: level, left: right + 12 })
    else if (box.left - 12 - width > 12) setPlace({ top: level, left: box.left - 12 - width })
    else setPlace({ top: innerHeight - height - 12, left })
  }, [box, index, t, width])

  const [title, text] = finished ? [t.tour.endTitle, profile?.is_demo ? t.tour.endDemo : t.tour.endOwn] : t.tour.stops[index]

  return (
    <dialog ref={dialog} aria-labelledby="tour-title" aria-describedby="tour-text" onCancel={(event) => { event.preventDefault(); endTour() }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent">
      {box && !finished
        ? <div className="pointer-events-none absolute rounded-2xl transition-all duration-200" style={{ ...box, boxShadow: '0 0 0 3px var(--color-amber), 0 0 0 9999px rgb(4 9 26 / 0.62)' }} />
        : <div className="absolute inset-0 bg-[rgb(4_9_26/0.62)]" />}
      <div ref={card} className="bg-surface text-ink absolute rounded-2xl p-4 shadow-2xl" style={{ ...place, width }}>
        <div aria-live="polite">
          {!finished && <p className="text-muted text-xs font-semibold tabular-nums">{index + 1} / {STOPS.length}</p>}
          <h2 id="tour-title" className="mt-0.5 font-semibold">{title}</h2>
          <p id="tour-text" className="text-muted mt-1 text-sm leading-relaxed">{text}</p>
        </div>
        {finished ? (
          <div className="mt-4 flex flex-col gap-2">
            {profile?.is_demo && <Button onClick={async () => { const own = await openOwn(); endTour(); navigate(own?.onboarded ? '/' : '/onboarding') }}>{t.welcome.own}</Button>}
            <Button variant={profile?.is_demo ? 'secondary' : 'primary'} onClick={endTour}>{profile?.is_demo ? t.tour.stay : t.tour.done}</Button>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-2">
            <Button variant="ghost" className="-ml-2 px-2" onClick={endTour}>{t.tour.skip}</Button>
            <div className="flex gap-2">
              {index > 0 && <Button variant="secondary" onClick={() => move(-1)}>{t.tour.back}</Button>}
              <Button autoFocus onClick={() => move(1)}>{t.tour.next}</Button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
