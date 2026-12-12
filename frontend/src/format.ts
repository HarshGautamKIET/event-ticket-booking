/**
 * Money arrives from the API as decimal strings. These helpers work on the digits directly
 * (BigInt for whole rupees and paise) so prices are never rounded through floating point.
 */

/** Format a decimal string as INR with Indian digit grouping, e.g. "₹1,25,000.50". */
export function money(value: string): string {
  const [whole, fraction = '00'] = value.split('.')
  const amount = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(BigInt(whole))
  return `${amount}.${fraction.padEnd(2, '0')}`
}

/** Exact total for `tickets` at `price`, computed in paise and returned as a decimal string. */
export function ticketTotal(price: string, tickets: number): string {
  const [whole, fraction = '00'] = price.split('.')
  const cents = (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(tickets)
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
}

/** Medium date and short time in the browser's local timezone. */
export function dateTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

/** Convert an ISO timestamp to the local "YYYY-MM-DDTHH:mm" value a datetime-local input needs. */
export function localDateInput(value: string): string {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
