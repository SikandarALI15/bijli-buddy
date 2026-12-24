import { Send } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, PageHeader } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api, serverMessage } from '../services/api'

interface Entry {
  mine: boolean
  text: string
  gemini?: boolean
}

export default function Assistant() {
  const { t } = useApp()
  const { data: status } = useApi<{ gemini_configured: boolean }>('/assistant')
  const [entries, setEntries] = useState<Entry[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (entries.length) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [entries, busy])

  async function ask(text: string) {
    const clean = text.trim()
    if (clean.length < 2 || busy) return
    setEntries((current) => [...current, { mine: true, text: clean }])
    setQuestion('')
    setBusy(true)
    try {
      const { data } = await api.post<{ answer: string; engine: string }>('/assistant', { question: clean })
      setEntries((current) => [...current, { mine: false, text: data.answer, gemini: data.engine === 'gemini' }])
    } catch (error) {
      setEntries((current) => [...current, { mine: false, text: serverMessage(error) ?? t.errors.connection }])
    } finally {
      setBusy(false)
    }
  }

  const bubble = 'enter max-w-[88%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line'
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.assistant.title} intro={t.assistant.intro} />
      <div className="border-line bg-surface flex min-h-[60dvh] flex-col rounded-2xl border">
        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5" aria-live="polite">
          <p className={`${bubble} bg-raised self-start`}>{t.assistant.hello}</p>
          {entries.map((entry, index) => (
            <div key={index} className={`${bubble} ${entry.mine ? 'self-end bg-[#1d6ff2] text-white' : 'bg-raised self-start'}`}>
              {entry.text}
              {entry.gemini && <span className="text-muted mt-2 block text-xs">{t.assistant.byGemini}</span>}
            </div>
          ))}
          {busy && <p className="text-muted animate-pulse self-start px-2 text-sm">{t.assistant.thinking}…</p>}
          <div ref={end} className="scroll-mb-40" />
        </div>
        <div className="border-line border-t p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {t.assistant.questions.map((text) => (
              <button key={text} type="button" disabled={busy} onClick={() => void ask(text)} className="border-line hover:bg-raised min-h-9 rounded-lg border px-3 py-1.5 text-left text-sm disabled:opacity-50">{text}</button>
            ))}
          </div>
          <form onSubmit={(event: FormEvent) => { event.preventDefault(); void ask(question) }} className="flex gap-2">
            <input className="input" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={t.assistant.placeholder} aria-label={t.assistant.placeholder} maxLength={500} />
            <Button type="submit" icon={Send} disabled={busy || question.trim().length < 2}>{t.assistant.send}</Button>
          </form>
          <p className="text-muted mt-3 text-xs">{status?.gemini_configured ? t.assistant.gemini : t.assistant.rules}</p>
        </div>
      </div>
    </div>
  )
}
