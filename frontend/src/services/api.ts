import axios from 'axios'
import { store, workspaceId } from './workspace'

export const api = axios.create({
  baseURL: `${(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')}/api`,
  timeout: 25_000,
})

api.interceptors.request.use((config) => {
  config.headers['X-Workspace-Id'] = workspaceId()
  config.params = { lang: store.get('bb.lang') === 'ur' ? 'ur' : 'en', ...config.params }
  return config
})

/** The server's own message when there is one, otherwise undefined (offline or server fault). */
export function serverMessage(error: unknown): string | undefined {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string' && error.response!.status < 500) return detail
  }
  return undefined
}
