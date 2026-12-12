import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { CalendarDays, MapPin, Ticket, X } from 'lucide-react'
import { ApiError } from './api'
import { dateTime } from './format'
import type { Event } from './types'

export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  )
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert" className="error-box">
      {error instanceof Error ? error.message : 'Something went wrong. Try again.'}
    </div>
  )
}

export function fieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fields : {}
}

export function Modal({
  title,
  children,
  onClose,
  busy = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    const previous = document.activeElement as HTMLElement | null
    dialog.showModal()
    return () => {
      dialog.close()
      previous?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="modal-head">
        <h2 id={id}>{title}</h2>
        <button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function EventDetails({ event }: { event: Event }) {
  return (
    <div className="event-details">
      <p>
        <CalendarDays size={16} aria-hidden="true" />
        <time dateTime={event.starts_at}>{dateTime(event.starts_at)}</time>
      </p>
      <p>
        <MapPin size={16} aria-hidden="true" />
        {event.venue}
      </p>
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <Ticket size={36} strokeWidth={1.3} aria-hidden="true" />
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export function useNow() {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export function Pagination({
  offset,
  count,
  pageSize,
  onChange,
}: {
  offset: number
  count: number
  pageSize: number
  onChange: (offset: number) => void
}) {
  if (offset === 0 && count < pageSize) return null
  return (
    <nav aria-label="Pagination" className="pagination">
      <button
        className="button secondary"
        disabled={offset === 0}
        onClick={() => onChange(Math.max(0, offset - pageSize))}
      >
        Previous page
      </button>
      <span>Page {Math.floor(offset / pageSize) + 1}</span>
      <button
        className="button secondary"
        disabled={count < pageSize}
        onClick={() => onChange(offset + pageSize)}
      >
        Next page
      </button>
    </nav>
  )
}
