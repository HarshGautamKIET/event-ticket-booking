import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { LogOut, Ticket } from 'lucide-react'
import { ApiError } from './api'
import { SessionProvider, useSession } from './session'
import AuthPage from './pages/AuthPage'
import EventsPage from './pages/EventsPage'
import BookingsPage from './pages/BookingsPage'
import AdminPage from './pages/AdminPage'
import './styles.css'

const navLink =
  'flex items-center border-b-2 border-transparent py-3 text-[14px] text-muted hover:text-brand [&.active]:border-brand [&.active]:font-semibold [&.active]:text-brand phone:text-[13px]'

/** Signed-in page frame: header navigation, main content outlet and footer. */
function Layout() {
  const { user, signOut } = useSession()
  // Every page inside the layout requires a session; anonymous visitors go to login.
  if (!user) return <Navigate to="/login" replace />
  return (
    <div>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="border-b border-[#e1e4db] bg-surface">
        <div className="mx-auto flex min-h-22 max-w-[1328px] items-center justify-between gap-6 px-8 phone:flex-wrap phone:gap-4 phone:px-5 phone:pt-4 phone:pb-0">
          <Link to="/" className="brand phone:text-[20px]">
            <Ticket size={27} strokeWidth={1.5} />
            Event Tickets
          </Link>
          <nav
            aria-label="Main navigation"
            className="flex gap-7 self-stretch phone:order-3 phone:min-h-12.5 phone:w-full phone:justify-start phone:gap-6"
          >
            <NavLink to="/" end className={navLink}>
              Find events
            </NavLink>
            <NavLink to="/bookings" className={navLink}>
              My bookings
            </NavLink>
            {user.is_admin && (
              <NavLink to="/admin" className={navLink}>
                Manage events
              </NavLink>
            )}
          </nav>
          <div className="flex items-center gap-3 phone:ml-auto phone:gap-1">
            <span
              className="grid size-8.5 place-items-center rounded-full bg-[#e8eddf] text-[13px] font-semibold phone:hidden"
              aria-hidden="true"
            >
              {user.name[0].toUpperCase()}
            </span>
            <span className="max-w-32.5 truncate text-[14px] tablet:hidden">{user.name}</span>
            <button className="icon-button" aria-label="Log out" onClick={signOut}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main
        id="main"
        className="mx-auto min-h-[calc(100dvh-174px)] max-w-[1328px] px-8 pt-14 pb-18 phone:px-5 phone:pt-8 phone:pb-12"
      >
        <Outlet />
      </main>
      <footer className="mx-auto flex max-w-[1264px] justify-between gap-4 border-t border-line-strong pt-6.5 pb-8 text-[12px] text-[#68766b] tablet:mx-8 phone:mx-5 phone:flex-col phone:gap-2 phone:text-[11px]">
        <span className="font-semibold text-[#334e3f]">Event Tickets</span>
        <span>All prices in INR · Times shown in your local timezone</span>
      </footer>
    </div>
  )
}

/** Admin-only route; signed-in attendees are sent back to the events page. */
function AdminRoute() {
  return useSession().user?.is_admin ? <AdminPage /> : <Navigate to="/" replace />
}

/** Application root: query cache, session state and the route table. */
export default function App() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Retry once on network or server errors; 4xx responses will not change on retry.
            retry: (count, error) =>
              !(error instanceof ApiError && error.status < 500) && count < 1,
            staleTime: 10000,
          },
          mutations: { retry: false },
        },
      }),
  )
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route path="/register" element={<AuthPage register key="register" />} />
          <Route element={<Layout />}>
            <Route index element={<EventsPage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/admin" element={<AdminRoute />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SessionProvider>
    </QueryClientProvider>
  )
}
