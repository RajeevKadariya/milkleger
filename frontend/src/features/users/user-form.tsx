import * as React from 'react'

import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { ROLE_OPTIONS, roleLabel } from '@/features/users/constants'
import { useCreateUser, useUpdateUser } from '@/lib/api/queries'
import type { User, UserRole } from '@/lib/api/types'
import { useAuth } from '@/lib/auth/auth-context'
import { useFormSubmit } from '@/lib/forms'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Create / edit a workspace user.
 *
 * Mirrors the API's rules (`app/schemas/auth.py`): name 2–150, password ≥ 8 on
 * create (optional on edit), and **email is immutable** once created. Two extra
 * client-side guards protect against locking yourself out, matching the API's
 * own "you cannot deactivate your own account" rule: your own role and active
 * flag are read-only here.
 */
export function UserForm({ user, onDone }: { user?: User | null; onDone?: () => void }) {
  const isEdit = Boolean(user)
  const { user: me } = useAuth()
  const isSelf = Boolean(user && me && user.id === me.id)

  const create = useCreateUser()
  const update = useUpdateUser()
  const { submitting, error, fieldErrors, submit } = useFormSubmit({
    successMessage: isEdit ? 'User updated' : 'User created',
  })

  const [fullName, setFullName] = React.useState(user?.full_name ?? '')
  const [email, setEmail] = React.useState(user?.email ?? '')
  const [role, setRole] = React.useState<UserRole>(user?.role ?? 'staff')
  const [password, setPassword] = React.useState('')
  const [confirm, setConfirm] = React.useState('')
  const [isActive, setIsActive] = React.useState(user?.is_active ?? true)
  const [attempted, setAttempted] = React.useState(false)

  const nameError = (() => {
    const value = fullName.trim()
    if (value.length < 2) return 'Enter a name (minimum 2 characters).'
    if (value.length > 150) return 'Keep the name under 150 characters.'
    return undefined
  })()

  const emailError = isEdit
    ? undefined
    : !email.trim()
      ? 'Enter an email address.'
      : EMAIL_RE.test(email.trim())
        ? undefined
        : 'Enter a valid email address.'

  const passwordError = !isEdit || password
    ? password.length < 8
      ? 'Use at least 8 characters.'
      : undefined
    : undefined

  const confirmError =
    (!isEdit || password) && confirm !== password ? 'Passwords do not match.' : undefined

  const selectedRole = ROLE_OPTIONS.find((option) => option.value === role)

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setAttempted(true)
    if (nameError || emailError || passwordError || confirmError) return

    const body: Record<string, unknown> = {
      full_name: fullName.trim(),
      role,
      is_active: isActive,
    }
    // Email is create-only and the API normalises it to lower case.
    if (!isEdit) body.email = email.trim().toLowerCase()
    // Omitting the password on edit keeps the existing one.
    if (password) body.password = password

    const ok = await submit(() =>
      user ? update.mutateAsync({ id: user.id, body }) : create.mutateAsync(body),
    )
    if (ok) onDone?.()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Full name"
          htmlFor="user-name"
          required
          error={fieldErrors.full_name ?? (attempted ? nameError : undefined)}
          className="sm:col-span-2"
        >
          <Input
            id="user-name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            autoComplete="off"
            placeholder="e.g. Priya Nair"
            invalid={attempted && Boolean(nameError)}
          />
        </Field>

        <Field
          label="Email"
          htmlFor="user-email"
          required={!isEdit}
          error={fieldErrors.email ?? (attempted ? emailError : undefined)}
          hint={isEdit ? 'Email addresses cannot be changed.' : 'Used to sign in.'}
        >
          <Input
            id="user-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="off"
            disabled={isEdit}
            invalid={attempted && Boolean(emailError)}
          />
        </Field>

        <Field
          label="Role"
          htmlFor="user-role"
          error={fieldErrors.role}
          hint={isSelf ? 'You cannot change your own role.' : selectedRole?.hint}
        >
          <Select
            value={role}
            onValueChange={(value) => setRole(value as UserRole)}
            disabled={isSelf}
          >
            <SelectTrigger id="user-role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label={isEdit ? 'New password' : 'Password'}
          htmlFor="user-password"
          required={!isEdit}
          error={fieldErrors.password ?? (attempted ? passwordError : undefined)}
          hint={isEdit ? 'Leave blank to keep the current password.' : 'At least 8 characters.'}
        >
          <Input
            id="user-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            invalid={attempted && Boolean(passwordError)}
          />
        </Field>

        {!isEdit || password ? (
          <Field
            label="Confirm password"
            htmlFor="user-confirm"
            error={attempted ? confirmError : undefined}
          >
            <Input
              id="user-confirm"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              invalid={attempted && Boolean(confirmError)}
            />
          </Field>
        ) : null}
      </div>

      {isEdit ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <div className="min-w-0">
            <label htmlFor="user-active" className="text-[0.8125rem] font-medium text-foreground">
              Active
            </label>
            <p className="text-2xs text-muted-foreground">
              {isSelf
                ? 'You cannot deactivate your own account.'
                : 'Inactive users cannot sign in.'}
            </p>
          </div>
          <Switch
            id="user-active"
            checked={isActive}
            disabled={isSelf}
            onCheckedChange={setIsActive}
          />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-2xs text-muted-foreground">
          {isEdit && role !== user?.role ? `Will become ${roleLabel(role)}.` : ''}
        </p>
        <div className="flex gap-2">
          {onDone ? (
            <Button type="button" variant="ghost" onClick={onDone} disabled={submitting}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" loading={submitting}>
            {isEdit ? 'Save changes' : 'Create user'}
          </Button>
        </div>
      </div>
    </form>
  )
}
