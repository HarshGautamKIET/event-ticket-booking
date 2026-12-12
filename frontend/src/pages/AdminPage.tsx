import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { request } from '../api'
import { EmptyState, Field, fieldErrors, FormError, Modal, Pagination } from '../components'
import { dateTime, localDateInput, money } from '../format'
import { useSession } from '../session'
import { categories, type Event, type EventInput } from '../types'

/** Which admin dialog is open, and for which event. */
type Editor = { kind: 'create' } | { kind: 'edit' | 'seats' | 'delete'; event: Event }

const th = 'bg-[#edf0e8] px-5 py-4 text-[12px] font-semibold'
const td = 'border-t border-divider p-5 text-[13px]'
const modalCopy = 'mb-6 text-[15px] leading-[1.8]'

/** Create/edit form for an event; pre-filled when `event` is given. */
function EventForm({
  event,
  onSubmit,
  pending,
  error,
}: {
  event?: Event
  onSubmit: (input: EventInput) => void
  pending: boolean
  error: unknown
}) {
  const errors = fieldErrors(error)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    onSubmit({
      name: String(fields.get('name')).trim(),
      event_code: String(fields.get('event_code')).trim(),
      venue: String(fields.get('venue')).trim(),
      category: String(fields.get('category')) as EventInput['category'],
      // datetime-local values have no offset; the browser reads them as local time.
      starts_at: new Date(String(fields.get('starts_at'))).toISOString(),
      ticket_price: String(fields.get('ticket_price')),
      seats_available: Number(fields.get('seats_available')),
    })
  }
  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      <Field
        label="Event name"
        name="name"
        required
        maxLength={160}
        defaultValue={event?.name}
        error={errors.name}
      />
      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <Field
          label="Event code"
          name="event_code"
          required
          maxLength={40}
          defaultValue={event?.event_code}
          error={errors.event_code}
        />
        <div className="field">
          <label htmlFor="event-category">Category</label>
          <select
            id="event-category"
            name="category"
            required
            defaultValue={event?.category ?? 'concert'}
          >
            {categories.map((value) => (
              <option key={value} value={value}>
                {value[0].toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Field
        label="Venue"
        name="venue"
        required
        maxLength={200}
        defaultValue={event?.venue}
        error={errors.venue}
      />
      <Field
        label="Date and time (your local time)"
        name="starts_at"
        type="datetime-local"
        required
        defaultValue={event ? localDateInput(event.starts_at) : undefined}
        error={errors.starts_at}
      />
      <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
        <Field
          label="Ticket price (INR)"
          name="ticket_price"
          type="number"
          required
          min={0}
          max="9999999999.99"
          step="0.01"
          defaultValue={event?.ticket_price}
          error={errors.ticket_price}
        />
        <Field
          label="Seats available"
          name="seats_available"
          type="number"
          required
          min={0}
          max={1_000_000}
          step={1}
          defaultValue={event?.seats_available}
          error={errors.seats_available}
        />
      </div>
      {event && (
        <p className="field-hint">
          Seats available replaces current availability. Use “Add seats” to increase it without
          replacing the count.
        </p>
      )}
      <FormError error={error} />
      <button className="button primary w-full" disabled={pending}>
        {pending ? 'Saving…' : event ? 'Save changes' : 'Create event'}
      </button>
    </form>
  )
}

/** Admin event table with dialogs to create, edit, add seats to and delete events. */
export default function AdminPage() {
  const { token } = useSession()
  const cache = useQueryClient()
  const [offset, setOffset] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [notice, setNotice] = useState('')
  const events = useQuery({
    queryKey: ['events', 'admin', offset],
    queryFn: ({ signal }) =>
      request<Event[]>(`/events?limit=12&offset=${offset}`, token, { signal }),
  })
  // One mutation serves every dialog; the open editor decides which confirmation to show.
  const change = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown }) =>
      request(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) }),
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['events'] }),
        cache.invalidateQueries({ queryKey: ['bookings'] }),
      ])
      setNotice(
        editor?.kind === 'delete'
          ? 'Event deleted.'
          : editor?.kind === 'seats'
            ? 'Seats added.'
            : 'Event saved.',
      )
      setEditor(null)
    },
  })
  function open(editor: Editor) {
    change.reset()
    setNotice('')
    setEditor(editor)
  }
  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Manage events</h1>
          <p className="muted">Publish events, update details, and keep seats available.</p>
        </div>
        <button className="button primary" onClick={() => open({ kind: 'create' })}>
          <Plus size={18} aria-hidden="true" />
          Add event
        </button>
      </header>
      {notice && (
        <div role="status" className="success-box">
          {notice}
        </div>
      )}
      {events.isPending && (
        <p role="status" className="loading-state">
          Loading events…
        </p>
      )}
      <FormError error={events.error} />
      {events.isError && (
        <button className="button secondary" onClick={() => void events.refetch()}>
          Try again
        </button>
      )}
      {events.data?.length === 0 && (
        <EmptyState title="No upcoming events">
          <p>Add an event to open bookings.</p>
        </EmptyState>
      )}
      {!!events.data?.length && (
        <div className="overflow-x-auto rounded-[10px] border border-line-strong bg-white">
          <table className="w-full border-collapse text-left whitespace-nowrap">
            <thead>
              <tr>
                <th className={th}>Event</th>
                <th className={th}>Starts</th>
                <th className={th}>Price</th>
                <th className={th}>Available</th>
                <th className={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.data.map((event) => (
                <tr key={event.id}>
                  <td className={td}>
                    <strong className="block max-w-80 text-[15px] whitespace-normal wrap-anywhere">
                      {event.name}
                    </strong>
                    <span className="mt-1.5 block text-[12px] text-muted">
                      {event.event_code} · {event.venue}
                    </span>
                  </td>
                  <td className={td}>{dateTime(event.starts_at)}</td>
                  <td className={td}>{money(event.ticket_price)}</td>
                  <td className={td}>{event.seats_available}</td>
                  <td className={td}>
                    <div className="flex items-center gap-1">
                      <button
                        className="icon-button"
                        aria-label={`Edit ${event.name}`}
                        onClick={() => open({ kind: 'edit', event })}
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => open({ kind: 'seats', event })}
                      >
                        Add seats
                      </button>
                      <button
                        className="icon-button text-[#963c30]"
                        aria-label={`Delete ${event.name}`}
                        onClick={() => open({ kind: 'delete', event })}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        offset={offset}
        count={events.data?.length ?? 0}
        pageSize={12}
        onChange={setOffset}
      />
      {editor && (
        <Modal
          title={
            editor.kind === 'create'
              ? 'Add an event'
              : editor.kind === 'edit'
                ? 'Edit event'
                : editor.kind === 'seats'
                  ? 'Add seats'
                  : 'Delete this event?'
          }
          busy={change.isPending}
          onClose={() => setEditor(null)}
        >
          {(editor.kind === 'create' || editor.kind === 'edit') && (
            <EventForm
              event={editor.kind === 'edit' ? editor.event : undefined}
              pending={change.isPending}
              error={change.error}
              onSubmit={(body) =>
                change.mutate({
                  path: editor.kind === 'create' ? '/events' : `/events/${editor.event.id}`,
                  method: editor.kind === 'create' ? 'POST' : 'PUT',
                  body,
                })
              }
            />
          )}
          {editor.kind === 'seats' && (
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault()
                const seats = Number(new FormData(e.currentTarget).get('seats'))
                change.mutate({
                  path: `/events/${editor.event.id}/add-seats`,
                  method: 'POST',
                  body: { seats },
                })
              }}
            >
              <p className={modalCopy}>
                Add to the {editor.event.seats_available} seats currently available for{' '}
                <strong>{editor.event.name}</strong>.
              </p>
              <Field
                label="Seats to add"
                name="seats"
                type="number"
                min={1}
                max={1_000_000}
                step={1}
                required
                defaultValue={10}
              />
              <FormError error={change.error} />
              <button className="button primary w-full" disabled={change.isPending}>
                {change.isPending ? 'Adding…' : 'Add seats'}
              </button>
            </form>
          )}
          {editor.kind === 'delete' && (
            <>
              <p className={modalCopy}>
                <strong>{editor.event.name}</strong> will be permanently deleted. Events with
                booking history must be kept.
              </p>
              <FormError error={change.error} />
              <div className="mt-7 flex justify-end gap-3 phone:flex-col-reverse">
                <button
                  className="button secondary"
                  disabled={change.isPending}
                  onClick={() => setEditor(null)}
                >
                  Keep event
                </button>
                <button
                  className="button danger"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({ path: `/events/${editor.event.id}`, method: 'DELETE' })
                  }
                >
                  {change.isPending ? 'Deleting…' : 'Delete event'}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
