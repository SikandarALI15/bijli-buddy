/**
 * Two private random ids live in this browser: one for the person's own data, one for the demo.
 * Keeping them apart means loading the demo can never overwrite real entries.
 */
export type Mode = 'own' | 'demo'

const memory = new Map<string, string>()

/** localStorage, falling back to memory when the browser blocks storage. */
export const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key) ?? memory.get(key) ?? null
    } catch {
      return memory.get(key) ?? null
    }
  },
  set(key: string, value: string) {
    memory.set(key, value)
    try {
      localStorage.setItem(key, value)
    } catch {
      // Private browsing: the value lasts until the tab closes.
    }
  },
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const getMode = (): Mode => (store.get('bb.mode') === 'demo' ? 'demo' : 'own')
export const setMode = (mode: Mode) => store.set('bb.mode', mode)

export function workspaceId(): string {
  const key = `bb.workspace.${getMode()}`
  let id = store.get(key)
  if (!id) {
    id = randomId()
    store.set(key, id)
  }
  return id
}
