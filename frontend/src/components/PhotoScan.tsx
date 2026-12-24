import { Camera, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { api, serverMessage } from '../services/api'
import type { ScannedAppliance } from '../services/types'
import { n1 } from '../utils/format'
import { encodePhoto } from '../utils/photo'
import { checkNumber } from '../utils/validate'
import { Badge, Button, Modal, Notice, NumberField, TextField } from './ui'

interface Row {
  id: number
  category: string
  source: ScannedAppliance['wattage_source']
  days: number
  included: boolean
  name: string
  wattage: string
  quantity: string
  hours: string
}

/** Photo in, editable appliance rows out. Nothing is saved until the user presses Add. */
export function PhotoScan({ onClose, onSaved, onManual }: { onClose: () => void; onSaved: (count: number) => void; onManual: () => void }) {
  const { t } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController>(null)
  const [preview, setPreview] = useState<string>()
  const [reading, setReading] = useState(false)
  const [rows, setRows] = useState<Row[]>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => request.current?.abort(), [])

  async function choose(file: File | undefined) {
    if (!file) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setPreview(URL.createObjectURL(file))
    setRows(undefined)
    setProblem(undefined)
    setReading(true)
    try {
      let photo
      try {
        photo = await encodePhoto(file)
      } catch {
        setProblem(t.scan.badFile)
        return
      }
      const { data } = await api.post<{ items: ScannedAppliance[] }>('/appliances/scan', photo, { timeout: 75_000, signal: controller.signal })
      setRows(data.items.map((item, id) => ({
        id, category: item.category, source: item.wattage_source, days: item.days_per_month, included: true, name: item.name,
        wattage: String(item.wattage), quantity: String(item.quantity), hours: String(item.hours_per_day),
      })))
    } catch (error) {
      if (!controller.signal.aborted) setProblem(serverMessage(error) ?? t.scan.failed)
    } finally {
      if (request.current === controller) setReading(false)
    }
  }

  const edit = (id: number, change: Partial<Row>) => setRows((current) => current?.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const errorsOf = (row: Row) => ({
    name: row.name.trim() ? undefined : t.errors.required,
    wattage: checkNumber(row.wattage, { required: true, above: 0, max: 50_000 }, t),
    quantity: checkNumber(row.quantity, { required: true, min: 1, max: 500, integer: true }, t),
    hours: checkNumber(row.hours, { required: true, min: 0, max: 24 }, t),
  })
  const chosen = rows?.filter((row) => row.included) ?? []
  const valid = chosen.length > 0 && chosen.every((row) => !Object.values(errorsOf(row)).some(Boolean))
  const units = valid ? chosen.reduce((sum, row) => sum + (Number(row.wattage) * Number(row.quantity) * Number(row.hours) * row.days) / 1000, 0) : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    setBusy(true)
    setProblem(undefined)
    let saved = 0
    try {
      for (const row of chosen) {
        await api.post('/appliances', {
          name: row.name.trim(), category: row.category, wattage: Number(row.wattage), quantity: Number(row.quantity),
          hours_per_day: Number(row.hours), days_per_month: row.days, start_time: null, peak_hours_per_day: null,
        })
        saved++
        // Saved rows leave the list, so trying again after a failure never adds one twice.
        setRows((current) => current?.filter((other) => other.id !== row.id))
      }
      onSaved(saved)
    } catch (error) {
      setProblem(serverMessage(error) ?? t.errors.connection)
      setBusy(false)
    }
  }

  return (
    <Modal title={t.scan.title} onClose={onClose}>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label={t.scan.choose}
        onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = '' }} />

      {!preview && (
        <button type="button" onClick={() => input.current?.click()} className="border-line hover:bg-raised flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-5 py-10 text-center transition-colors">
          <span className="bg-brand-soft text-brand-ink mb-3 grid size-14 place-items-center rounded-2xl"><Camera size={26} aria-hidden /></span>
          <span className="font-semibold">{t.scan.choose}</span>
          <span className="text-muted mt-1 text-sm">{t.scan.tip}</span>
        </button>
      )}

      {preview && (
        <div className="bg-raised relative h-44 overflow-hidden rounded-xl">
          <img src={preview} alt="" className="absolute inset-0 h-full w-full object-contain" />
          {reading && (
            <p role="status" className="bg-navy/75 absolute inset-0 flex items-center justify-center gap-2 text-sm font-semibold text-white">
              <LoaderCircle size={18} className="animate-spin" aria-hidden />{t.scan.reading}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 space-y-4" aria-live="polite">
        {problem && <Notice tone="warning">{problem}</Notice>}
        {rows?.length === 0 && !busy && <Notice tone="warning">{t.scan.none}</Notice>}
        {rows && rows.length > 0 && (
          <form id="scan" onSubmit={submit} noValidate className="space-y-3">
            <p className="text-sm font-medium">{t.scan.check}</p>
            {rows.map((row) => {
              const errors = errorsOf(row)
              return (
                <fieldset key={row.id} className={`border-line rounded-xl border p-3 ${row.included ? '' : 'opacity-60'}`}>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <label className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input type="checkbox" className="accent-brand size-5 shrink-0" checked={row.included} onChange={(event) => edit(row.id, { included: event.target.checked })} />
                      <span className="truncate">{t.categories[row.category]}</span>
                    </label>
                    <Badge tone={row.source === 'label' ? 'good' : 'plain'}>{row.source === 'label' ? t.scan.fromLabel : t.scan.typical}</Badge>
                  </div>
                  {row.included && (
                    <div className="space-y-3">
                      <TextField label={t.appliances.name} value={row.name} maxLength={80} onChange={(name) => edit(row.id, { name })} error={errors.name} />
                      <div className="grid grid-cols-3 items-end gap-3">
                        <NumberField label={t.backup.watts} value={row.wattage} onChange={(wattage) => edit(row.id, { wattage })} error={errors.wattage} />
                        <NumberField label={t.appliances.quantity} value={row.quantity} onChange={(quantity) => edit(row.id, { quantity })} error={errors.quantity} />
                        <NumberField label={t.appliances.hours} value={row.hours} onChange={(hours) => edit(row.id, { hours })} error={errors.hours} />
                      </div>
                    </div>
                  )}
                </fieldset>
              )
            })}
            {units !== null && <Notice>{t.scan.preview(n1(units))}</Notice>}
          </form>
        )}
        {(rows || problem) && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" icon={Camera} disabled={busy || reading} onClick={() => input.current?.click()}>{t.scan.another}</Button>
            {rows && rows.length > 0 ? <Button type="submit" form="scan" busy={busy} disabled={!valid}>{t.scan.add(chosen.length)}</Button>
              : <Button onClick={onManual}>{t.scan.manual}</Button>}
          </div>
        )}
        <p className="text-muted text-xs leading-relaxed">{t.scan.privacy}</p>
      </div>
    </Modal>
  )
}
