import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ticket } from 'lucide-react'
import { request } from '../api'
import { EmptyState, EventDetails, FormError, Modal, Pagination, useNow } from '../components'
import { dateTime, money } from '../format'
import { useSession } from '../session'
import type { Booking } from '../types'

export default function BookingsPage() {
  const { token } = useSession()
  const cache = useQueryClient()
  const now = useNow()
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<Booking | null>(null)
  const [notice, setNotice] = useState('')
  const bookings = useQuery({
    queryKey: ['bookings', offset],
    queryFn: ({ signal }) =>
      request<Booking[]>(`/bookings/me?limit=12&offset=${offset}`, token, { signal }),
  })
  const cancel = useMutation({
    mutationFn: (id: string) =>
      request<Booking>(`/bookings/${id}/cancel`, token, { method: 'POST' }),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['bookings'] }),
        cache.invalidateQueries({ queryKey: ['events'] }),
      ])
      setSelected(null)
      setNotice('Booking cancelled. Your tickets have been returned to the event.')
    },
  })
  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Your plans, in one place</p>
          <h1>My bookings</h1>
          <p className="muted">Your confirmed tickets and booking history.</p>
        </div>
        <Link className="button secondary" to="/">
          Find events
        </Link>
      </header>
      {notice && (
        <div role="status" className="success-box">
          {notice}
        </div>
      )}
      {bookings.isPending && (
        <p role="status" className="loading-state">
          Loading your bookings…
        </p>
      )}
      <FormError error={bookings.error} />
      {bookings.isError && (
        <button className="button secondary" onClick={() => void bookings.refetch()}>
          Try again
        </button>
      )}
      {bookings.data?.length === 0 && (
        <EmptyState title="Your calendar is open">
          <p>Find an event and your tickets will appear here.</p>
          <Link to="/" className="button primary">
            Find events
          </Link>
        </EmptyState>
      )}
      <div className="booking-list">
        {bookings.data?.map((booking) => {
          const started = new Date(booking.event.starts_at).getTime() <= now
          return (
            <article className={`booking-card ${booking.status}`} key={booking.id}>
              <div className={`booking-icon ${booking.event.category}`}>
                <Ticket size={34} strokeWidth={1.3} aria-hidden="true" />
              </div>
              <div className="booking-main">
                <div className="booking-labels">
                  <span className={`status-badge ${booking.status}`}>{booking.status}</span>
                  <span className="booking-reference">Ref {booking.id.slice(0, 8)}</span>
                </div>
                <h2>{booking.event.name}</h2>
                <EventDetails event={booking.event} />
                <p className="booking-date">Booked {dateTime(booking.booked_at)}</p>
              </div>
              <div className="booking-summary">
                <strong>{money(booking.total_price)}</strong>
                <span>
                  {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
                </span>
                {booking.status === 'confirmed' && !started && (
                  <button
                    className="button secondary"
                    onClick={() => {
                      cancel.reset()
                      setSelected(booking)
                    }}
                  >
                    Cancel booking
                  </button>
                )}
                {booking.status === 'confirmed' && started && (
                  <span className="muted">Event started</span>
                )}
              </div>
            </article>
          )
        })}
      </div>
      <Pagination
        offset={offset}
        count={bookings.data?.length ?? 0}
        pageSize={12}
        onChange={setOffset}
      />
      {selected && (
        <Modal
          title="Cancel this booking?"
          onClose={() => setSelected(null)}
          busy={cancel.isPending}
        >
          <p className="modal-copy">
            Your {selected.tickets} tickets for <strong>{selected.event.name}</strong> will be
            returned to the event. This cannot be undone.
          </p>
          <FormError error={cancel.error} />
          <div className="modal-actions">
            <button
              className="button secondary"
              disabled={cancel.isPending}
              onClick={() => setSelected(null)}
            >
              Keep tickets
            </button>
            <button
              className="button danger"
              disabled={cancel.isPending || new Date(selected.event.starts_at).getTime() <= now}
              onClick={() => cancel.mutate(selected.id)}
            >
              {cancel.isPending ? 'Cancelling…' : 'Cancel booking'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
