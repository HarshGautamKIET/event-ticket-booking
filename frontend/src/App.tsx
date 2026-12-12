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

function Layout() {
  const { user, signOut } = useSession()
  if (!user) return <Navigate to="/login" replace />
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            <Ticket size={27} strokeWidth={1.5} />
            Event Tickets
          </Link>
          <nav aria-label="Main navigation">
            <NavLink to="/" end>
              Find events
            </NavLink>
            <NavLink to="/bookings">My bookings</NavLink>
            {user.is_admin && <NavLink to="/admin">Manage events</NavLink>}
          </nav>
          <div className="account-menu">
            <span className="avatar" aria-hidden="true">
              {user.name[0].toUpperCase()}
            </span>
            <span className="account-name">{user.name}</span>
            <button className="icon-button" aria-label="Log out" onClick={signOut}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="page-wrap">
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>Event Tickets</span>
        <span>All prices in INR · Times shown in your local timezone</span>
      </footer>
    </div>
  )
}

function AdminRoute() {
  return useSession().user?.is_admin ? <AdminPage /> : <Navigate to="/" replace />
}

export default function App() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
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
