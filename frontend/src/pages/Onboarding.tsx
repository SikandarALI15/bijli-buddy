import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Brand, LanguageSwitch } from '../components/Layout'
import { useProfileForm } from '../components/ProfileForm'
import { Button } from '../components/ui'
import { useApp } from '../context/AppContext'

export default function Onboarding() {
  const { t, profile } = useApp()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const form = useProfileForm(profile!, () => navigate('/'))
  const last = step === 2

  function next(event: FormEvent) {
    event.preventDefault()
    if (step === 0 && form.errors.people) return form.showErrors()
    if (step === 1 && form.errors.sanctioned_load_kw) return
    if (last) return void form.submit()
    setStep(step + 1)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4"><Brand /><LanguageSwitch /></header>
      <main className="my-auto py-8">
        <p className="text-muted text-sm">{t.onboarding.step(step + 1, 3)}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t.onboarding.steps[step]}</h1>
        <p className="text-muted mt-1">{last ? t.onboarding.lastBillNote : t.onboarding.note}</p>
        <div className="mt-5 mb-6 grid grid-cols-3 gap-2" aria-hidden>
          {[0, 1, 2].map((index) => <span key={index} className={`h-1.5 rounded-full transition-colors ${index <= step ? 'bg-brand' : 'bg-line'}`} />)}
        </div>
        <form onSubmit={next} noValidate className="border-line bg-surface rounded-2xl border p-5 sm:p-6">
          <div key={step} className="enter">{[form.about, form.connection, form.lastBill][step]}</div>
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <Button variant="ghost" onClick={() => (step ? setStep(step - 1) : navigate('/welcome'))}>{t.onboarding.back}</Button>
            <Button type="submit" busy={form.busy}>{last ? t.onboarding.finish : t.onboarding.next}</Button>
          </div>
        </form>
      </main>
    </div>
  )
}
