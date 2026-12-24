import type { Dict } from '../i18n/en'

interface Rule {
  min?: number
  max?: number
  above?: number
  required?: boolean
  integer?: boolean
}

export const toNumber = (text: string): number | null => (text.trim() === '' ? null : Number(text))

/** Checks a number typed as text. Returns a message to show, or undefined when it is fine. */
export function checkNumber(text: string, rule: Rule, t: Dict): string | undefined {
  const value = toNumber(text)
  if (value === null) return rule.required ? t.errors.required : undefined
  if (!Number.isFinite(value)) return t.errors.number
  if (rule.above !== undefined && value <= rule.above) return t.errors.above(rule.above)
  if (rule.min !== undefined && value < rule.min) return t.errors.min(rule.min)
  if (rule.max !== undefined && value > rule.max) return t.errors.max(rule.max)
  if (rule.integer && !Number.isInteger(value)) return t.errors.integer
  return undefined
}

export const hasErrors = (errors: Record<string, string | undefined>) => Object.values(errors).some(Boolean)
