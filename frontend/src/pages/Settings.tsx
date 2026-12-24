import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LanguageSwitch } from '../components/Layout'
import { useProfileForm } from '../components/ProfileForm'
import { RecoveryId } from '../components/RecoveryId'
import { Button, Card, Confirm, Notice, PageHeader } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'

export default function Settings() {
  const { t, profile, theme, toggleTheme, notify, notifyError, openDemo, openOwn } = useApp()
  const navigate = useNavigate()
  const form = useProfileForm(profile!, () => notify(t.common.saved))
  const [erasing, setErasing] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t.settings.title} intro={t.tagline} />
      <div className="space-y-4">
        {profile!.is_demo && <Notice tone="warning">{t.settings.readOnlyDemo}</Notice>}
        <Card title={t.settings.profile}>
          <form onSubmit={form.submit} noValidate className="space-y-4">
            {form.about}{form.connection}{form.lastBill}{form.goal}
            <Button type="submit" busy={form.busy}>{t.common.save}</Button>
          </form>
        </Card>
        <Card title={t.settings.display}>
          <div className="flex flex-wrap items-center gap-3">
            <LanguageSwitch />
            <div className="border-line flex rounded-lg border p-0.5" role="group" aria-label={t.common.theme}>
              {(['light', 'dark'] as const).map((key) => (
                <button key={key} type="button" aria-pressed={theme === key} onClick={() => theme !== key && toggleTheme()} className={`min-h-9 rounded-md px-3 text-xs font-semibold ${theme === key ? 'bg-[#1d6ff2] text-white' : 'text-muted'}`}>{t.settings[key]}</button>
              ))}
            </div>
          </div>
        </Card>
        {!profile!.is_demo && <RecoveryId />}
        <Card title={t.settings.data} note={t.settings.dataNote}>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" busy={busy} onClick={async () => { setBusy(true); if (await openDemo()) navigate('/'); else setBusy(false) }}>{profile!.is_demo ? t.demo.reset : t.demo.load}</Button>
            {profile!.is_demo ? <Button variant="secondary" onClick={async () => { await openOwn(); navigate('/') }}>{t.demo.exit}</Button>
              : <Button variant="danger" onClick={() => setErasing(true)}>{t.settings.erase}</Button>}
          </div>
        </Card>
      </div>
      {erasing && (
        <Confirm title={t.settings.eraseTitle} note={t.settings.eraseNote} action={t.settings.erase} onClose={() => setErasing(false)}
          onConfirm={async () => {
            try {
              await api.delete('/profile')
              notify(t.settings.erased)
              await openOwn()
              navigate('/welcome')
            } catch (error) {
              notifyError(error)
              setErasing(false)
            }
          }} />
      )}
    </div>
  )
}
