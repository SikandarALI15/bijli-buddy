import { useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import type { Profile } from '../services/types'
import { checkNumber, hasErrors, toNumber } from '../utils/validate'
import { NumberField, SelectField, TextField } from './ui'

export const CITIES = ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Gujranwala', 'Sialkot', 'Sukkur']

/** Shared by onboarding (one section at a time) and settings (all sections). */
export function useProfileForm(profile: Profile, onSaved: () => void) {
  const { t, notifyError, reloadProfile } = useApp()
  const [form, setForm] = useState({
    name: profile.name ?? '', city: profile.city ?? '', provider: profile.provider ?? '', account_type: profile.account_type as string,
    people: profile.people?.toString() ?? '', meter_type: profile.meter_type ?? '', billing_type: profile.billing_type as string,
    previous_units: profile.previous_units?.toString() ?? '', previous_bill_pkr: profile.previous_bill_pkr?.toString() ?? '',
    sanctioned_load_kw: profile.sanctioned_load_kw?.toString() ?? '', savings_goal_percent: profile.savings_goal_percent.toString(),
  })
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState(false)
  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }))

  const errors = {
    people: checkNumber(form.people, { min: 1, max: 100, integer: true }, t),
    previous_units: checkNumber(form.previous_units, { above: 0, max: 1_000_000 }, t),
    previous_bill_pkr: checkNumber(form.previous_bill_pkr, { min: 0, max: 100_000_000 }, t),
    sanctioned_load_kw: checkNumber(form.sanctioned_load_kw, { above: 0, max: 500 }, t),
    savings_goal_percent: checkNumber(form.savings_goal_percent, { required: true, min: 1, max: 60 }, t),
  }
  const visible = shown ? errors : ({} as Partial<typeof errors>)

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    setShown(true)
    if (hasErrors(errors)) return
    setBusy(true)
    try {
      await api.put('/profile', {
        name: form.name.trim() || null, city: form.city.trim() || null, provider: form.provider || null,
        account_type: form.account_type, people: form.account_type === 'household' ? toNumber(form.people) : null,
        meter_type: form.meter_type || null, billing_type: form.billing_type,
        previous_units: toNumber(form.previous_units), previous_bill_pkr: toNumber(form.previous_bill_pkr),
        sanctioned_load_kw: toNumber(form.sanctioned_load_kw), savings_goal_percent: Number(form.savings_goal_percent),
      })
      await reloadProfile()
      onSaved()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  const grid = (children: ReactNode) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>
  const about = grid(
    <>
      <TextField label={t.profile.name} optional value={form.name} onChange={set('name')} maxLength={80} autoComplete="given-name" />
      <TextField label={t.profile.city} optional value={form.city} onChange={set('city')} maxLength={80} list="cities" />
      <datalist id="cities">{CITIES.map((city) => <option key={city} value={city} />)}</datalist>
      <SelectField label={t.profile.account} value={form.account_type} onChange={set('account_type')} options={[['household', t.profile.household], ['business', t.profile.business]]} />
      {form.account_type === 'household' && <NumberField label={t.profile.people} optional value={form.people} onChange={set('people')} error={visible.people} />}
    </>,
  )
  const connection = grid(
    <>
      <SelectField label={t.profile.provider} optional value={form.provider} onChange={set('provider')} options={[['', t.profile.choose], ['K-Electric', 'K-Electric'], ['LESCO', 'LESCO'], ['IESCO', 'IESCO'], ['Other', t.profile.other]]} />
      <SelectField label={t.profile.meter} optional value={form.meter_type} onChange={set('meter_type')} options={[['', t.profile.choose], ['single_phase', t.profile.single_phase], ['three_phase', t.profile.three_phase]]} />
      <SelectField label={t.profile.billing} hint={t.profile.touHint} value={form.billing_type} onChange={set('billing_type')} options={[['normal', t.profile.normal], ['tou', t.profile.tou]]} />
      <NumberField label={t.profile.load} optional hint={t.profile.loadHint} value={form.sanctioned_load_kw} onChange={set('sanctioned_load_kw')} error={errors.sanctioned_load_kw} />
    </>,
  )
  const lastBill = grid(
    <>
      <NumberField label={t.profile.prevUnits} optional value={form.previous_units} onChange={set('previous_units')} error={visible.previous_units} />
      <NumberField label={t.profile.prevBill} optional value={form.previous_bill_pkr} onChange={set('previous_bill_pkr')} error={visible.previous_bill_pkr} />
    </>,
  )
  const goal = <div className="sm:max-w-56"><NumberField label={t.profile.goal} value={form.savings_goal_percent} onChange={set('savings_goal_percent')} error={visible.savings_goal_percent} /></div>

  return { about, connection, lastBill, goal, submit, busy, errors, showErrors: () => setShown(true) }
}
