import { PowerOff, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, buttonClass, Card, Empty, ErrorState, IconButton, Notice, PageHeader, PageSkeleton, Table, TextField } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import { api } from '../services/api'
import type { Outage } from '../services/types'
import { clock, day, n1 } from '../utils/format'
import { hasErrors } from '../utils/validate'

const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))

export default function Outages() {
  const { t, profile, notify, notifyError } = useApp()
  const { data, failed, reload } = useApi<Outage[]>('/outages')
  const [form, setForm] = useState({ outage_date: profile!.as_of, area: '', start_time: '', end_time: '' })
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!data) return failed ? <ErrorState onRetry={reload} /> : <PageSkeleton />

  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))
  const required = (value: string) => (value.trim() ? undefined : t.errors.required)
  const errors = {
    outage_date: required(form.outage_date) ?? (form.outage_date > profile!.as_of ? t.usage.future : undefined), area: required(form.area), start_time: required(form.start_time),
    end_time: required(form.end_time) ?? (form.end_time === form.start_time ? t.outages.sameTime : undefined),
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)
  const length = (minutes: number) => `${Math.floor(minutes / 60)} ${t.backup.h} ${minutes % 60} ${t.backup.m}`
  const preview = form.start_time && form.end_time && form.start_time !== form.end_time ? (minutesOf(form.end_time) - minutesOf(form.start_time) + 1440) % 1440 : null
  const longest = Math.max(0, ...data.map((row) => row.duration_minutes))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.post('/outages', { ...form, area: form.area.trim() })
      setForm({ ...form, start_time: '', end_time: '' })
      setShown(false)
      notify(t.common.saved)
      void reload()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: number) {
    try {
      await api.delete(`/outages/${id}`)
      notify(t.common.deleted)
    } catch (error) {
      notifyError(error)
    }
    void reload()
  }

  return (
    <>
      <PageHeader title={t.outages.title} intro={t.outages.intro} />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.6fr]">
        <Card title={t.outages.add}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <TextField type="date" label={t.common.date} value={form.outage_date} max={profile!.as_of} onChange={set('outage_date')} error={visible.outage_date} />
            <TextField label={t.outages.area} value={form.area} onChange={set('area')} error={visible.area} maxLength={100} placeholder="Gulshan-e-Iqbal" />
            <div className="grid grid-cols-2 gap-4">
              <TextField type="time" label={t.outages.start} value={form.start_time} onChange={set('start_time')} error={visible.start_time} />
              <TextField type="time" label={t.outages.end} value={form.end_time} onChange={set('end_time')} error={visible.end_time} />
            </div>
            {preview !== null && <Notice>{t.outages.duration}: {length(preview)}{form.end_time < form.start_time && ` (${t.outages.overnight})`}</Notice>}
            <Button type="submit" busy={busy} className="w-full">{t.common.save}</Button>
          </form>
        </Card>
        <Card>
          {data.length === 0 ? <Empty icon={PowerOff} title={t.outages.empty} note={t.outages.emptyNote} /> : (
            <>
              <dl className="border-line mb-3 grid grid-cols-3 gap-3 border-b pb-4">
                {[[t.outages.count, data.length], [t.outages.totalTime, length(data.reduce((sum, item) => sum + item.duration_minutes, 0))], [t.outages.longest, length(longest)]].map(([label, value]) => (
                  <div key={label}><dt className="text-muted text-sm">{label}</dt><dd className="font-bold tabular-nums sm:text-lg">{value}</dd></div>
                ))}
              </dl>
              <Table head={[t.common.date, t.outages.area, t.outages.duration, '']} rows={data.map((item) => [
                <>{day(item.outage_date)}<span className="text-muted block text-xs">{clock(item.start_time)} – {clock(item.end_time)}</span></>,
                <>{item.area} {item.source === 'demo' && <span className="block sm:inline"><Badge tone="plain">{t.common.demoData}</Badge></span>}</>, length(item.duration_minutes),
                <IconButton icon={Trash2} label={`${t.common.delete}: ${day(item.outage_date)}`} onClick={() => void remove(item.id)} />,
              ])} />
              <Link to={`/backup?hours=${n1(longest / 60)}`} className={`${buttonClass('secondary')} mt-3`}>{t.outages.plan}</Link>
            </>
          )}
        </Card>
      </div>
      <div className="mt-4"><Notice>{t.outages.note}</Notice></div>
    </>
  )
}
