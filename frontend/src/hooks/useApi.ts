import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'

/** GET a path and keep it fresh. Old data stays on screen while reloading. */
export function useApi<T>(path: string) {
  const { lang } = useApp()
  const [data, setData] = useState<T>()
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latest.current
    try {
      const response = await api.get<T>(path, { params: { lang } })
      if (request === latest.current) {
        setData(response.data)
        setFailed(false)
      }
    } catch {
      if (request === latest.current) setFailed(true)
    }
  }, [path, lang])

  useEffect(() => {
    void reload()
    return () => {
      latest.current++
    }
  }, [reload])

  return { data, failed, reload }
}
