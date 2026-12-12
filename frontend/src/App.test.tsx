import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import App from './App'

const event = {
  id: 'event-1',
  event_code: 'LIVE-01',
  name: 'Riverfront Sessions',
  venue: 'Riverfront Hall',
  category: 'concert',
  starts_at: new Date(Date.now() + 86400000 * 7).toISOString(),
  ticket_price: '1250.50',
  seats_available: 8,
}
const person = { id: 'user-1', name: 'Asha', email: 'asha@example.com', is_admin: false }
const booking = {
  id: 'booking-1',
  event_id: event.id,
  user_id: person.id,
  event,
  tickets: 2,
  total_price: '2501.00',
  status: 'confirmed',
  booked_at: new Date().toISOString(),
}
let events = [event]
let rejectLogin = false
const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
  if (path.endsWith('/auth/login')) {
    return new Response(
      JSON.stringify(
        rejectLogin ? { detail: 'Incorrect email or password' } : { access_token: 'test-token' },
      ),
      { status: rejectLogin ? 401 : 200 },
    )
  }
  if (path.endsWith('/auth/register')) return new Response(JSON.stringify(person), { status: 201 })
  if (path.endsWith('/auth/me')) return new Response(JSON.stringify(person))
  if (path.endsWith('/book')) return new Response(JSON.stringify(booking), { status: 201 })
  if (path.endsWith('/cancel'))
    return new Response(JSON.stringify({ ...booking, status: 'cancelled' }))
  if (path.includes('/bookings/me')) return new Response(JSON.stringify([booking]))
  if (path.includes('/events')) return new Response(JSON.stringify(events))
  throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`)
})

beforeEach(() => {
  events = [event]
  rejectLogin = false
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

function setup(path = '/login') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

async function login(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email'), person.email)
  await user.type(screen.getByLabelText('Password'), 'correct-horse-staple')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  await screen.findByRole('heading', { name: 'Upcoming events' })
}

it('shows a useful login error and stays on the form', async () => {
  rejectLogin = true
  const user = setup()
  await user.type(screen.getByLabelText('Email'), person.email)
  await user.type(screen.getByLabelText('Password'), 'incorrect-password')
  await user.click(screen.getByRole('button', { name: 'Log in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
  expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
})

it('registers without sending an admin role', async () => {
  const user = setup('/register')
  await user.type(screen.getByLabelText('Full name'), 'Asha')
  await user.type(screen.getByLabelText('Email'), person.email)
  await user.type(screen.getByLabelText('Password'), 'correct-horse-staple')
  await user.click(screen.getByRole('button', { name: 'Create account' }))
  await screen.findByRole('heading', { name: 'Upcoming events' })
  const request = fetchMock.mock.calls.find(([path]) => path.endsWith('/auth/register'))!
  expect(JSON.parse(request[1]!.body as string)).toEqual({
    name: 'Asha',
    email: person.email,
    password: 'correct-horse-staple',
  })
})

it('searches by name and venue and does not show admin navigation to guests', async () => {
  const user = setup()
  await login(user)
  await screen.findByRole('heading', { name: event.name })
  expect(screen.queryByRole('link', { name: 'Manage events' })).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Event name'), 'Riverfront')
  await user.type(screen.getByLabelText('Venue'), 'Hall')
  await user.click(screen.getByRole('button', { name: 'Find events' }))
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(
        ([path]) => path.includes('name=Riverfront') && path.includes('venue=Hall'),
      ),
    ).toBe(true),
  )
})

it('books the selected whole number of tickets and shows confirmation', async () => {
  const user = setup()
  await login(user)
  await user.click(await screen.findByRole('button', { name: 'Book tickets' }))
  const dialog = screen.getByRole('dialog')
  const quantity = within(dialog).getByLabelText('Number of tickets')
  await user.clear(quantity)
  await user.type(quantity, '2')
  expect(within(dialog).getByText(/2,501/)).toBeInTheDocument()
  await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }))
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(
        ([path, options]) =>
          path.endsWith('/book') && options?.body === JSON.stringify({ tickets: 2 }),
      ),
    ).toBe(true),
  )
  expect(await screen.findByRole('status')).toHaveTextContent('Booking confirmed')
})

it('disables booking for sold out and started events', async () => {
  events = [
    { ...event, seats_available: 0 },
    { ...event, id: 'past', name: 'Earlier concert', starts_at: '2020-01-01T00:00:00Z' },
  ]
  const user = setup()
  await login(user)
  expect(await screen.findByRole('button', { name: 'Sold out' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Event started' })).toBeDisabled()
})

it('asks for confirmation before cancelling a booking', async () => {
  const user = setup()
  await login(user)
  await user.click(screen.getByRole('link', { name: 'My bookings' }))
  await user.click(await screen.findByRole('button', { name: 'Cancel booking' }))
  expect(fetchMock.mock.calls.some(([path]) => path.endsWith('/cancel'))).toBe(false)
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel booking' }),
  )
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([path]) => path.endsWith('/cancel'))).toBe(true),
  )
})
