import { useState, type FormEvent } from 'react'
import { ArrowUpRight, Ticket } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { request } from '../api'
import { Field, fieldErrors, FormError } from '../components'
import { useSession } from '../session'

const authInput = 'h-12.5 bg-transparent'

/** Login and registration screen; `register` switches the form to account creation. */
export default function AuthPage({ register = false }: { register?: boolean }) {
  const session = useSession()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (session.user) return <Navigate to="/" replace />
  const errors = fieldErrors(error)

  // Registration signs the new user straight in, so both modes end on the events page.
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
    <main className="grid min-h-dvh grid-cols-2 phone:flex phone:flex-col" id="main">
      <a className="skip-link" href="#auth-form">
        Skip to account form
      </a>
      <section className="flex flex-col overflow-hidden bg-[#173e39] px-16 pt-12 pb-8 text-[#f2f3e8] tablet:p-10 phone:p-6">
        <Link className="brand self-start" to="/login">
          <Ticket size={28} strokeWidth={1.5} />
          Event Tickets
        </Link>
        <div
          className="mt-[clamp(48px,8vh,96px)] max-w-[460px] animate-enter phone:mt-9"
          data-enter
        >
          <p className="eyebrow mb-6 text-[11px] text-[#b8cfbd] phone:mb-4">Be there in person</p>
          <h1 className="mb-6 text-[length:clamp(58px,5.2vw,82px)] leading-[1.02] phone:text-[48px]">
            Your next
            <br />
            live event.
          </h1>
          <p className="max-w-80 text-[16px] leading-[1.7] text-[#c4d3c7] phone:text-[14px]">
            Find a concert, catch a match, or take your seat at the theatre.
          </p>
        </div>
        <div
          className="mt-12 grid max-w-[420px] grid-cols-[1fr_auto] items-center gap-6 rounded-lg bg-[#e5ca97] p-7 text-[#263f34] phone:hidden"
          aria-hidden="true"
        >
          <div>
            <span className="text-[11px] tracking-[0.1em] uppercase">One account</span>
            <strong className="mt-3 block font-serif text-[29px] leading-[1.14] font-normal">
              A world of
              <br />
              live events.
            </strong>
          </div>
          <Ticket size={52} strokeWidth={1} />
          <div className="col-span-full -mx-7 border-t border-dashed border-[#927f5d]" />
          <span className="col-span-full text-[11px]">
            Concerts / Conferences / Sports / Theatre
          </span>
        </div>
        <p className="mt-auto pt-10 text-[11px] text-[#b2c9ba] phone:hidden">
          Choose your event. Book your tickets. Make a plan.
        </p>
      </section>
      <section
        className="flex items-center justify-center bg-[#fcfbf7] p-12 phone:px-6 phone:pt-9 phone:pb-12"
        id="auth-form"
      >
        <div className="w-full max-w-[380px] phone:max-w-full">
          <span className="mb-4 block text-[12px] text-[#56705d]">
            {register ? 'Your first ticket starts here' : 'Welcome back'}
          </span>
          <h2 className="mb-3.5 font-serif text-[35px] leading-[1.2] font-normal phone:text-[30px]">
            {register ? 'Create an account' : 'Log in to your account'}
          </h2>
          <p className="muted mb-8 text-[14px]">
            {register
              ? 'Keep your tickets and plans in one place.'
              : 'Your next event is waiting to be found.'}
          </p>
          <form onSubmit={submit} className="flex flex-col gap-5">
            {register && (
              <Field
                className={authInput}
                label="Full name"
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                error={errors.name}
              />
            )}
            <Field
              className={authInput}
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              error={errors.email}
            />
            <Field
              className={authInput}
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
            <button className="button primary mt-1 h-12.5 w-full justify-between" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}
              <ArrowUpRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="mt-7 text-[13px] text-muted">
            {register ? 'Already have an account?' : 'New to Event Tickets?'}{' '}
            <Link
              to={register ? '/login' : '/register'}
              className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4"
            >
              {register ? 'Log in' : 'Create account'}
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
