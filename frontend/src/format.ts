export function money(value: string): string {
  const [whole, fraction = '00'] = value.split('.')
  const amount = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(BigInt(whole))
  return `${amount}.${fraction.padEnd(2, '0')}`
}

export function ticketTotal(price: string, tickets: number): string {
  const [whole, fraction = '00'] = price.split('.')
  const cents = (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(tickets)
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
}

export function dateTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function localDateInput(value: string): string {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
