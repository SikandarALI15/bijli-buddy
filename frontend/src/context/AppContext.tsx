import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en, type Dict } from '../i18n/en'
import { ur } from '../i18n/ur'
import { api, serverMessage } from '../services/api'
import type { Profile } from '../services/types'
import { getMode, setMode, store, type Mode } from '../services/workspace'

export type Lang = 'en' | 'ur'
type Theme = 'light' | 'dark'
export interface Toast {
  id: number
  text: string
  bad: boolean
}

interface AppState {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Dict
  theme: Theme
  toggleTheme: () => void
  profile?: Profile
  profileFailed: boolean
  reloadProfile: () => Promise<Profile | undefined>
  /** Changes whenever the active workspace changes, so pages remount with fresh data. */
  session: number
  openDemo: () => Promise<boolean>
  openOwn: () => Promise<Profile | undefined>
  /** The guided tour of the real screens. */
  touring: boolean
  startTour: () => void
  endTour: () => void
  /** The guide button glows until the guide or its video has been opened. */
  guideSeen: boolean
  markGuideSeen: () => void
  toast?: Toast
  notify: (text: string, bad?: boolean) => void
  notifyError: (error: unknown) => void
}

const Context = createContext<AppState | null>(null)

const systemTheme = (): Theme => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (store.get('bb.lang') === 'ur' ? 'ur' : 'en'))
  const [theme, setTheme] = useState<Theme>(() => (store.get('bb.theme') as Theme | null) ?? systemTheme())
  const [profile, setProfile] = useState<Profile>()
  const [profileFailed, setProfileFailed] = useState(false)
  const [session, setSession] = useState(0)
  const [guideSeen, setGuideSeen] = useState(() => store.get('bb.guide') !== null)
  const [touring, setTouring] = useState(false)
  const [toast, setToast] = useState<Toast>()
  const t = lang === 'ur' ? ur : en

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    // "ur-Latn" tells screen readers this is Urdu in Latin letters.
    document.documentElement.lang = lang === 'ur' ? 'ur-Latn' : 'en'
  }, [lang])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(undefined), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  const setLang = useCallback((next: Lang) => {
    store.set('bb.lang', next)
    setLangState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      store.set('bb.theme', next)
      return next
    })
  }, [])

  const notify = useCallback((text: string, bad = false) => setToast({ id: Date.now(), text, bad }), [])
  const notifyError = useCallback(
    (error: unknown) => notify(serverMessage(error) ?? t.errors.connection, true),
    [notify, t],
  )

  const reloadProfile = useCallback(async () => {
    try {
      const { data } = await api.get<Profile>('/profile')
      setProfile(data)
      setProfileFailed(false)
      return data
    } catch {
      setProfileFailed(true)
      return undefined
    }
  }, [])

  useEffect(() => {
    void reloadProfile()
  }, [reloadProfile])

  const openDemo = useCallback(async () => {
    const before: Mode = getMode()
    setMode('demo')
    try {
      setProfile((await api.post<Profile>('/demo/reset')).data)
      setSession((value) => value + 1)
      return true
    } catch (error) {
      setMode(before)
      notifyError(error)
      return false
    }
  }, [notifyError])

  const openOwn = useCallback(async () => {
    setMode('own')
    const own = await reloadProfile()
    setSession((value) => value + 1)
    return own
  }, [reloadProfile])

  const startTour = useCallback(() => setTouring(true), [])
  const markGuideSeen = useCallback(() => {
    store.set('bb.guide', '1')
    setGuideSeen(true)
  }, [])
  const endTour = useCallback(() => setTouring(false), [])

  const value = useMemo<AppState>(
    () => ({
      lang, setLang, t, theme, toggleTheme, profile, profileFailed, reloadProfile, session, openDemo, openOwn,
      touring, startTour, endTour, guideSeen, markGuideSeen, toast, notify, notifyError,
    }),
    [lang, setLang, t, theme, toggleTheme, profile, profileFailed, reloadProfile, session, openDemo, openOwn, touring, startTour, endTour, guideSeen, markGuideSeen, toast, notify, notifyError],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp must be used inside AppProvider')
  return value
}
