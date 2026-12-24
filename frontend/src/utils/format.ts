const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const twoDecimals = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const n0 = (value: number) => whole.format(value)
export const n1 = (value: number) => oneDecimal.format(value)
export const n2 = (value: number) => twoDecimals.format(value)
export const pkr = (value: number) => `Rs ${whole.format(value)}`

/** "2026-09-18" -> "18 Sep 2026", without a time zone shift. */
export function day(iso: string, withYear = true): string {
  const [year, month, date] = iso.split('-').map(Number)
  return `${date} ${MONTHS[month - 1]}${withYear ? ` ${year}` : ''}`
}

export function month(iso: string): string {
  const [year, index] = iso.split('-').map(Number)
  return `${MONTHS[index - 1]} ${year}`
}

/** "18:30:00" -> "6:30 pm" */
export function clock(value: string): string {
  const [hours, minutes] = value.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
