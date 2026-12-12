import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, SlidersHorizontal, Search } from 'lucide-react'
import { request } from '../api'
import {
  EmptyState,
  EventDetails,
  Field,
  FormError,
  Modal,
  Pagination,
  useNow,
} from '../components'
import { money, ticketTotal } from '../format'
import { useSession } from '../session'
import { categories, type Booking, type Event } from '../types'

const pageSize = 12

export function BookingDialog({
  event,
  onClose,
  onBooked,
}: {
  event: Event
  onClose: () => void
  onBooked: () => void
}) {
  const { token } = useSession()
  const cache = useQueryClient()
  const [quantity, setQuantity] = useState('1')
  const tickets = Number(quantity)
  const valid =
    Number.isInteger(tickets) &&
    tickets >= 1 &&
    tickets <= Math.min(event.seats_available, 1_000_000)
  const now = useNow()
  const started = new Date(event.starts_at).getTime() <= now
  const booking = useMutation({
    mutationFn: () =>
      request<Booking>(`/events/${event.id}/book`, token, {
        method: 'POST',
        body: JSON.stringify({ tickets }),
      }),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['events'] }),
        cache.invalidateQueries({ queryKey: ['bookings'] }),
      ])
      onBooked()
    },
    onError: () => {
      void cache.invalidateQueries({ queryKey: ['events'] })
    },
  })

  return (
    <Modal title="Book tickets" onClose={onClose} busy={booking.isPending}>
      <div className="booking-event">
        <span className={`category ${event.category}`}>{event.category}</span>
        <h3>{event.name}</h3>
        <EventDetails event={event} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && !started) booking.mutate()
        }}
        className="form-stack"
      >
        <Field
          label="Number of tickets"
          name="tickets"
          type="number"
          min={1}
          max={Math.min(event.seats_available, 1_000_000)}
          step={1}
          required
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <p className="field-hint">
          {event.seats_available} seats available · {money(event.ticket_price)} per ticket
        </p>
        <div className="total-row">
          <span>Total</span>
          <strong>{valid ? money(ticketTotal(event.ticket_price, tickets)) : '—'}</strong>
        </div>
        <p className="muted text-sm">
          You can cancel your booking any time before the event starts.
        </p>
        <FormError error={booking.error} />
        <button className="button primary wide" disabled={!valid || started || booking.isPending}>
          {started ? 'Event started' : booking.isPending ? 'Booking tickets…' : 'Confirm booking'}
        </button>
      </form>
    </Modal>
  )
}

export default function EventsPage() {
  const { token } = useSession()
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<Event | null>(null)
  const [notice, setNotice] = useState('')
  const [filterError, setFilterError] = useState('')
  const now = useNow()
  const params = new URLSearchParams({
    ...filters,
    limit: String(pageSize),
    offset: String(offset),
  })
  const events = useQuery({
    queryKey: ['events', params.toString()],
    queryFn: ({ signal }) => request<Event[]>(`/events/search?${params}`, token, { signal }),
    refetchInterval: 30000,
  })

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = Object.fromEntries(
      [...data.entries()]
        .map(([key, value]) => [key, String(value).trim()])
        .filter(([, value]) => value),
    )
    if (next.date_from && next.date_to && next.date_from > next.date_to) {
      setFilterError('The end date must be on or after the start date.')
      return
    }
    if (next.min_price && next.max_price && Number(next.min_price) > Number(next.max_price)) {
      setFilterError('The maximum price must be at least the minimum price.')
      return
    }
    if (next.date_from) next.date_from = new Date(`${next.date_from}T00:00:00`).toISOString()
    if (next.date_to) next.date_to = new Date(`${next.date_to}T23:59:59.999`).toISOString()
    setFilterError('')
    setFilters(next)
    setOffset(0)
  }

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Make a plan</p>
          <h1>Upcoming events</h1>
          <p className="muted">Concerts, conferences, sports and theatre. Find your next ticket.</p>
        </div>
        <div className="heading-note">
          <span className="live-dot" />
          Live availability
        </div>
      </header>
      <form
        className="search-panel"
        onSubmit={search}
        onReset={() => {
          setFilters({})
          setOffset(0)
          setFilterError('')
        }}
      >
        <div className="search-main">
          <Field
            label="Event name"
            name="name"
            placeholder="What do you want to see?"
            maxLength={160}
          />
          <Field label="Venue" name="venue" placeholder="Find a venue" maxLength={200} />
          <div className="field">
            <label htmlFor="category">Category</label>
            <select name="category" id="category">
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category[0].toUpperCase() + category.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <button className="button primary" type="submit">
            <Search size={18} aria-hidden="true" />
            Find events
          </button>
        </div>
        <details className="advanced-filters">
          <summary>
            <SlidersHorizontal size={16} aria-hidden="true" />
            Dates & price range
          </summary>
          <div className="filter-grid">
            <Field label="From date" name="date_from" type="date" />
            <Field label="To date" name="date_to" type="date" />
            <Field
              label="Minimum price (INR)"
              name="min_price"
              type="number"
              min={0}
              max="9999999999.99"
              step="0.01"
            />
            <Field
              label="Maximum price (INR)"
              name="max_price"
              type="number"
              min={0}
              max="9999999999.99"
              step="0.01"
            />
          </div>
        </details>
        {Object.keys(filters).length > 0 && (
          <button className="text-button" type="reset">
            Clear filters
          </button>
        )}
        {filterError && (
          <div role="alert" className="error-box">
            {filterError}
          </div>
        )}
      </form>
      {notice && (
        <div className="success-box" role="status">
          {notice}
          <button className="text-button" onClick={() => setNotice('')}>
            Dismiss
          </button>
        </div>
      )}
      <div className="results-heading">
        <h2>{Object.keys(filters).length ? 'Matching events' : 'On the calendar'}</h2>
        <span>{events.data?.length ?? 0} events on this page</span>
      </div>
      {events.isPending && (
        <div className="loading-state" role="status">
          Finding events…
        </div>
      )}
      <FormError error={events.error} />
      {events.isError && (
        <button className="button secondary" onClick={() => void events.refetch()}>
          Try again
        </button>
      )}
      {events.data?.length === 0 && (
        <EmptyState title="No events found">
          <p>Try a different name, date or category.</p>
        </EmptyState>
      )}
      <div className="event-grid">
        {events.data?.map((event) => {
          const started = new Date(event.starts_at).getTime() <= now
          const soldOut = event.seats_available === 0
          return (
            <article className="event-card" key={event.id}>
              <div className={`event-art ${event.category}`} aria-hidden="true">
                <span>{event.category}</span>
                <strong>
                  {new Intl.DateTimeFormat('en', { month: 'short' }).format(
                    new Date(event.starts_at),
                  )}
                  <br />
                  {new Date(event.starts_at).getDate()}
                </strong>
                <span className="art-code">{event.event_code}</span>
                <div className="art-orbit" />
              </div>
              <div className="event-card-body">
                <div className="event-card-top">
                  <span className={`category ${event.category}`}>{event.category}</span>
                  <span className={soldOut ? 'seat-count sold-out' : 'seat-count'}>
                    {soldOut ? 'No seats left' : `${event.seats_available} seats left`}
                  </span>
                </div>
                <h3>{event.name}</h3>
                <EventDetails event={event} />
                <div className="card-action">
                  <div>
                    <strong>{money(event.ticket_price)}</strong>
                    <span>per ticket</span>
                  </div>
                  <button
                    className="button primary"
                    disabled={started || soldOut}
                    onClick={() => {
                      setNotice('')
                      setSelected(event)
                    }}
                  >
                    {started ? 'Event started' : soldOut ? 'Sold out' : 'Book tickets'}
                    {!started && !soldOut && <ArrowUpRight size={17} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
      <Pagination
        offset={offset}
        count={events.data?.length ?? 0}
        pageSize={pageSize}
        onChange={setOffset}
      />
      {selected && (
        <BookingDialog
          event={selected}
          onClose={() => setSelected(null)}
          onBooked={() => {
            setSelected(null)
            setNotice('Booking confirmed. Your tickets are in My bookings.')
          }}
        />
      )}
    </>
  )
}
