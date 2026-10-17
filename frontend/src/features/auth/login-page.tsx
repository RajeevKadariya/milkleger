import { CheckCircle2, LogIn, Milk } from 'lucide-react'
import * as React from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/auth/auth-context'
import { useApplyPreferences } from '@/lib/theme'

const DEMO = { admin: { email: 'admin@milkleger.app', password: 'Admin@12345' } }

export function LoginPage() {
  useApplyPreferences()
  const { login, isAuthenticated } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  if (isAuthenticated) return <Navigate to={from} replace />

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(email.trim(), password)
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Sign-in failed. Check your email and password.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Brand panel */}
      <aside className="relative hidden w-[42%] flex-col justify-between bg-sidebar p-10 lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Milk className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="text-base font-semibold tracking-tight text-sidebar-foreground">
            MilkLedger
          </span>
        </div>
        <div className="space-y-6">
          <h1 className="text-2xl font-semibold leading-tight tracking-tight text-sidebar-foreground">
            Run the whole dairy,
            <br />
            from gate to ledger.
          </h1>
          <ul className="space-y-3">
            {[
              'Milk collection, fat/SNF and farmer payables',
              'Production batches with true input cost',
              'Sales, credit control and daily reconciliation',
              'Inventory traceability down to the movement',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-[0.8125rem] text-sidebar-muted">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-2xs text-sidebar-muted/70">
          Exact decimal accounting · concurrency-safe inventory · full audit trail
        </p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Milk className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <span className="text-base font-semibold tracking-tight">MilkLedger</span>
          </div>

          <h2 className="text-lg font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            Use your workspace credentials to continue.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Email" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@milkleger.app"
                invalid={Boolean(error)}
                required
              />
            </Field>

            <Field label="Password" htmlFor="password" required>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                invalid={Boolean(error)}
                required
              />
            </Field>

            {error ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive-muted/50 px-3 py-2 text-[0.8125rem] text-destructive"
              >
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full" loading={submitting}>
              {!submitting ? <LogIn /> : null}
              Sign in
            </Button>
          </form>

          <div className="mt-6 rounded-lg border border-dashed border-border bg-muted/40 p-3">
            <p className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              Demo workspace
            </p>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              admin@milkleger.app · Admin@12345
            </p>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="mt-1 h-auto p-0"
              onClick={() => {
                setEmail(DEMO.admin.email)
                setPassword(DEMO.admin.password)
                setError(null)
              }}
            >
              Fill demo credentials
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
