import { Copy, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { restoreWorkspace, workspaceId } from '../services/workspace'
import { Button, Card, TextField } from './ui'

/** Accounts-free backup: the private id that links this browser to its data. */
export function RecoveryId() {
  const { t, notify, openOwn } = useApp()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()
  const [visible, setVisible] = useState(false)
  const id = workspaceId()

  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      notify(t.recovery.copied)
    } catch {
      setVisible(true) // no clipboard access: show the id so it can be copied by hand
    }
  }

  async function restore(event: FormEvent) {
    event.preventDefault()
    if (!restoreWorkspace(value.trim())) return setError(t.recovery.invalid)
    await openOwn()
    window.location.assign('/')
  }

  return (
    <Card title={t.recovery.title} note={t.recovery.note}>
      <div className="space-y-4">
        <p className="bg-raised rounded-lg px-3 py-2 font-mono text-sm break-all">{visible ? id : `${id.slice(0, 6)}••••••••${id.slice(-4)}`}</p>
        <div className="flex flex-wrap gap-2">
          <Button icon={Copy} onClick={() => void copy()}>{t.recovery.copy}</Button>
          <Button variant="secondary" onClick={() => setVisible(!visible)}>{visible ? t.recovery.hide : t.recovery.show}</Button>
        </div>
        <form onSubmit={restore} noValidate className="border-line space-y-3 border-t pt-4">
          <TextField label={t.recovery.enter} value={value} onChange={(next) => { setValue(next); setError(undefined) }} error={error} maxLength={64} autoComplete="off" />
          <Button type="submit" variant="secondary" icon={KeyRound} disabled={!value.trim()}>{t.recovery.open}</Button>
        </form>
      </div>
    </Card>
  )
}
