import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { CalendarDays, MapPin, Ticket, X } from 'lucide-react'
import { ApiError } from './api'
import { dateTime } from './format'
import type { Event } from './types'

/** Labelled text input. Extra props go to the <input>; `error` renders an accessible message. */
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
        <span className="text-[13px] text-danger" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  )
}

/** Alert box for a failed request; renders nothing when there is no error. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert" className="error-box">
      {error instanceof Error ? error.message : 'Something went wrong. Try again.'}
    </div>
  )
}

/** Per-field validation messages from a 422 response, keyed by field name. */
export function fieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.fields : {}
}

/** Native <dialog> shown modally on mount. Escape closes it unless a request is in flight. */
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
    // Return focus to whatever opened the dialog once it closes.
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
      className="m-auto max-h-[calc(100dvh-40px)] w-[min(540px,calc(100%-32px))] overflow-y-auto rounded-xl border border-line-soft bg-surface p-7 text-ink backdrop:bg-[#102e27aa] backdrop:backdrop-blur-[3px] phone:p-5"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 id={id} className="font-serif text-[30px] font-normal phone:text-[25px]">
          {title}
        </h2>
        <button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Date and venue lines for an event. `className` sets the outer margin for each context. */
export function EventDetails({
  event,
  className = 'mt-4 mb-6',
}: {
  event: Event
  className?: string
}) {
  return (
    <div className={`flex flex-col gap-2.5 text-[13px] text-detail ${className}`}>
      <p className="flex items-center gap-2 wrap-anywhere">
        <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
        <time dateTime={event.starts_at}>{dateTime(event.starts_at)}</time>
      </p>
      <p className="flex items-center gap-2 wrap-anywhere">
        <MapPin size={16} className="shrink-0" aria-hidden="true" />
        {event.venue}
      </p>
    </div>
  )
}

/** Dashed placeholder panel shown when a list has no items. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[10px] border border-dashed border-[#c9d2c2] px-6 py-14 text-center text-sage [&_p]:text-[15px]">
      <Ticket size={36} strokeWidth={1.3} aria-hidden="true" />
      <h2>{title}</h2>
      {children}
    </div>
  )
}

/** Current time, refreshed every second so "has started" checks update without a reload. */
export function useNow() {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** Previous/next paging; hidden when everything fits on the first page. */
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
  // The API does not return a total, so a short page is treated as the last one.
  if (offset === 0 && count < pageSize) return null
  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex items-center justify-center gap-6 text-[13px] phone:flex-wrap phone:gap-3"
    >
      <button
        className="button secondary phone:px-3 phone:text-[12px]"
        disabled={offset === 0}
        onClick={() => onChange(Math.max(0, offset - pageSize))}
      >
        Previous page
      </button>
      <span>Page {Math.floor(offset / pageSize) + 1}</span>
      <button
        className="button secondary phone:px-3 phone:text-[12px]"
        disabled={count < pageSize}
        onClick={() => onChange(offset + pageSize)}
      >
        Next page
      </button>
    </nav>
  )
}
