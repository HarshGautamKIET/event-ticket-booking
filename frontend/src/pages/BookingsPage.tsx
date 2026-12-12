import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ticket } from 'lucide-react'
import { request } from '../api'
import { EmptyState, EventDetails, FormError, Modal, Pagination, useNow } from '../components'
import { dateTime, money } from '../format'
import { useSession } from '../session'
import type { Booking } from '../types'

/** The signed-in user's bookings, newest first, with cancellation for future events. */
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
    // Cancelling returns seats to the event, so event listings are refreshed as well.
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
      <div className="flex flex-col gap-5">
        {bookings.data?.map((booking) => {
          const started = new Date(booking.event.starts_at).getTime() <= now
          return (
            <article
              className="flex items-center gap-7 rounded-[10px] border border-line bg-white p-7 phone:flex-wrap phone:gap-4 phone:p-5"
              key={booking.id}
            >
              <div
                className={`grid h-27.5 w-20 shrink-0 place-items-center rounded-lg phone:h-18 phone:w-12 ${
                  booking.status === 'cancelled'
                    ? 'bg-[#edece6] text-[#8a8f83]'
                    : booking.event.category
                }`}
              >
                <Ticket size={34} strokeWidth={1.3} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-3 phone:flex-wrap phone:gap-2">
                  <span
                    className={`rounded-sm px-2 py-1 text-[11px] font-semibold capitalize ${
                      booking.status === 'confirmed'
                        ? 'bg-success-soft text-[#315d35]'
                        : 'bg-[#eeeae4] text-[#786956]'
                    }`}
                  >
                    {booking.status}
                  </span>
                  <span className="text-[12px] text-subtle">Ref {booking.id.slice(0, 8)}</span>
                </div>
                <h2 className="mt-3 text-[22px] wrap-anywhere phone:text-[19px]">
                  {booking.event.name}
                </h2>
                <EventDetails event={booking.event} className="my-3" />
                <p className="text-[12px] text-subtle">Booked {dateTime(booking.booked_at)}</p>
              </div>
              <div className="flex min-w-45 flex-col items-end gap-2 self-stretch border-l border-dashed border-[#d4dbce] pl-7 phone:w-full phone:items-start phone:border-t phone:border-l-0 phone:px-0 phone:pt-4 phone:pb-0">
                <strong className="text-[24px]">{money(booking.total_price)}</strong>
                <span className="text-[13px] text-detail">
                  {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
                </span>
                {booking.status === 'confirmed' && !started && (
                  <button
                    className="button secondary mt-auto phone:mt-3 phone:w-full"
                    onClick={() => {
                      cancel.reset()
                      setSelected(booking)
                    }}
                  >
                    Cancel booking
                  </button>
                )}
                {booking.status === 'confirmed' && started && (
                  <span className="muted text-[13px] text-detail">Event started</span>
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
          <p className="mb-6 text-[15px] leading-[1.8]">
            Your {selected.tickets} tickets for <strong>{selected.event.name}</strong> will be
            returned to the event. This cannot be undone.
          </p>
          <FormError error={cancel.error} />
          <div className="mt-7 flex justify-end gap-3 phone:flex-col-reverse">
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
