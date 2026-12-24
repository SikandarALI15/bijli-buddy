import { Camera } from 'lucide-react'
import { useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api, serverMessage } from '../services/api'
import { encodePhoto } from '../utils/photo'
import { Button, Notice } from './ui'

/** onRead fills the form. It returns false when nothing was readable, or a warning to show.
 *  Reads a meter or bill photo into a form. The user checks the values and saves them. Hidden without a Gemini key. */
export function PhotoFill<T>({ kind, onRead }: { kind: 'meter' | 'bill'; onRead: (result: T) => boolean | string }) {
  const { t } = useApp()
  const { data: ai } = useApi<{ gemini_configured: boolean }>('/assistant')
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'good' | 'warning'; text: string }>()
  if (!ai?.gemini_configured) return null

  async function read(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setNote(undefined)
    try {
      const photo = await encodePhoto(file).catch(() => null)
      if (!photo) return setNote({ tone: 'warning', text: t.scan.badFile })
      const { data } = await api.post<T>(`/photos/${kind}`, photo, { timeout: 75_000 })
      const outcome = onRead(data)
      if (typeof outcome === 'string') setNote({ tone: 'warning', text: outcome })
      else setNote(outcome ? { tone: 'good', text: t.photo.check } : { tone: 'warning', text: t.photo.unreadable })
    } catch (error) {
      setNote({ tone: 'warning', text: serverMessage(error) ?? t.photo.unreadable })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2" aria-live="polite">
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label={t.photo[kind]}
        onChange={(event) => { void read(event.target.files?.[0]); event.target.value = '' }} />
      <Button variant="secondary" icon={Camera} busy={busy} onClick={() => input.current?.click()} className="w-full">{t.photo[kind]}</Button>
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      <p className="text-muted text-xs leading-relaxed">{kind === 'bill' ? t.photo.billPrivacy : t.photo.meterPrivacy}</p>
    </div>
  )
}
