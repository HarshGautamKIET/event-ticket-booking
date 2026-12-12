/** Shapes of the API's JSON payloads; ids are UUID strings and money is a decimal string. */

export const categories = ['concert', 'conference', 'sports', 'theatre'] as const
export type Category = (typeof categories)[number]

export interface User {
  id: string
  name: string
  email: string
  is_admin: boolean
}

export interface Event {
  id: string
  event_code: string
  name: string
  venue: string
  category: Category
  starts_at: string
  ticket_price: string
  seats_available: number
}

export type EventInput = Omit<Event, 'id'>

export interface Booking {
  id: string
  user_id: string
  event_id: string
  tickets: number
  total_price: string
  booked_at: string
  status: 'confirmed' | 'cancelled'
  event: Event
}
