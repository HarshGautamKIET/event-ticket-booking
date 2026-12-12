import { useState, type FormEvent } from 'react'
import { ArrowUpRight, Ticket } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { request } from '../api'
import { Field, fieldErrors, FormError } from '../components'
import { useSession } from '../session'

export default function AuthPage({ register = false }: { register?: boolean }) {
  const session = useSession()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (session.user) return <Navigate to="/" replace />
  const errors = fieldErrors(error)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password'))
    setBusy(true)
    setError(null)
    try {
      if (register)
        await request('/auth/register', null, {
          method: 'POST',
          body: JSON.stringify({ name: String(form.get('name')).trim(), email, password }),
        })
      await session.signIn(email, password)
      navigate('/', { replace: true })
    } catch (error) {
      setError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page" id="main">
      <a className="skip-link" href="#auth-form">
        Skip to account form
      </a>
      <section className="auth-story">
        <Link className="brand" to="/login">
          <Ticket size={28} strokeWidth={1.5} />
          Event Tickets
        </Link>
        <div className="auth-headline" data-enter>
          <p className="eyebrow">Be there in person</p>
          <h1>
            Your next
            <br />
            live event.
          </h1>
          <p>Find a concert, catch a match, or take your seat at the theatre.</p>
        </div>
        <div className="auth-ticket" aria-hidden="true">
          <div>
            <span>One account</span>
            <strong>
              A world of
              <br />
              live events.
            </strong>
          </div>
          <Ticket size={52} strokeWidth={1} />
          <div className="ticket-perforation" />
          <span className="ticket-bottom">Concerts / Conferences / Sports / Theatre</span>
        </div>
        <p className="auth-foot">Choose your event. Book your tickets. Make a plan.</p>
      </section>
      <section className="auth-form-panel" id="auth-form">
        <div className="auth-form-inner">
          <span className="section-index">
            {register ? 'Your first ticket starts here' : 'Welcome back'}
          </span>
          <h2>{register ? 'Create an account' : 'Log in to your account'}</h2>
          <p className="muted">
            {register
              ? 'Keep your tickets and plans in one place.'
              : 'Your next event is waiting to be found.'}
          </p>
          <form onSubmit={submit} className="form-stack">
            {register && (
              <Field
                label="Full name"
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                error={errors.name}
              />
            )}
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              error={errors.email}
            />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              required
              minLength={register ? 10 : 1}
              maxLength={128}
              error={errors.password}
            />
            {register && <p className="field-hint">Use at least 10 characters.</p>}
            <FormError error={error} />
            <button className="button primary wide" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New to Event Tickets?'}{' '}
            <Link to={register ? '/login' : '/register'}>
              {register ? 'Log in' : 'Create account'}
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
