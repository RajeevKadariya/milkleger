import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { UserForm } from '@/features/users/user-form'
import type { User } from '@/lib/api/types'

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  auth: { user: null as User | null },
}))

vi.mock('@/lib/api/queries', () => ({
  useCreateUser: () => ({ mutateAsync: mocks.mutateAsync }),
  useUpdateUser: () => ({ mutateAsync: mocks.mutateAsync }),
}))

vi.mock('@/lib/auth/auth-context', () => ({
  useAuth: () => ({ user: mocks.auth.user }),
}))

vi.mock('@/components/ui/toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

const ADMIN: User = {
  id: 1,
  email: 'admin@milkleger.app',
  full_name: 'Dairy Administrator',
  role: 'admin',
  is_active: true,
  last_login_at: '2026-10-16T04:41:59',
  created_at: '2026-10-15T14:11:24',
}

const STAFF: User = {
  id: 2,
  email: 'staff@milkleger.app',
  full_name: 'Counter Staff',
  role: 'staff',
  is_active: true,
  last_login_at: null,
  created_at: '2026-10-15T14:11:24',
}

beforeEach(() => {
  mocks.mutateAsync.mockReset()
  mocks.mutateAsync.mockResolvedValue(STAFF)
  mocks.auth.user = ADMIN
})

describe('UserForm', () => {
  it('renders the create fields and blocks submission when incomplete', async () => {
    const user = userEvent.setup()
    render(<UserForm />)

    expect(screen.getByLabelText(/^Full name/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Email/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Role/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Password/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /create user/i }))

    expect(screen.getByText('Enter a name (minimum 2 characters).')).toBeInTheDocument()
    expect(screen.getByText('Enter an email address.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    // Validation stopped the request.
    expect(mocks.mutateAsync).not.toHaveBeenCalled()
  })

  it('creates a user with a normalised email and the typed password', async () => {
    const user = userEvent.setup()
    render(<UserForm />)

    await user.type(screen.getByLabelText(/^Full name/), 'Priya Nair')
    await user.type(screen.getByLabelText(/^Email/), 'Priya@Example.COM')
    await user.type(screen.getByLabelText(/^Password/), 'LongEnough1')
    await user.type(screen.getByLabelText(/^Confirm password/), 'LongEnough1')
    await user.click(screen.getByRole('button', { name: /create user/i }))

    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      full_name: 'Priya Nair',
      email: 'priya@example.com',
      role: 'staff',
      is_active: true,
      password: 'LongEnough1',
    })
  })

  it('refuses mismatched passwords and surfaces API failures', async () => {
    const user = userEvent.setup()
    render(<UserForm />)

    await user.type(screen.getByLabelText(/^Full name/), 'Priya Nair')
    await user.type(screen.getByLabelText(/^Email/), 'priya@example.com')
    await user.type(screen.getByLabelText(/^Password/), 'LongEnough1')
    await user.type(screen.getByLabelText(/^Confirm password/), 'Different1')
    await user.click(screen.getByRole('button', { name: /create user/i }))

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()
    expect(mocks.mutateAsync).not.toHaveBeenCalled()

    mocks.mutateAsync.mockRejectedValue(
      new Error('a user with email priya@example.com already exists'),
    )
    await user.clear(screen.getByLabelText(/^Confirm password/))
    await user.type(screen.getByLabelText(/^Confirm password/), 'LongEnough1')
    await user.click(screen.getByRole('button', { name: /create user/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'a user with email priya@example.com already exists',
    )
  })

  it('locks the email on edit and keeps the password when left blank', async () => {
    const user = userEvent.setup()
    render(<UserForm user={STAFF} />)

    expect(screen.getByLabelText(/^Email/)).toBeDisabled()
    expect(screen.getByText('Email addresses cannot be changed.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^New password/)).toBeInTheDocument()
    // The confirm field only appears once a new password is being typed.
    expect(screen.queryByLabelText(/^Confirm password/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      id: 2,
      body: { full_name: 'Counter Staff', role: 'staff', is_active: true },
    })
    const body = mocks.mutateAsync.mock.calls[0]![0].body as Record<string, unknown>
    expect(body).not.toHaveProperty('password')
    expect(body).not.toHaveProperty('email')
  })

  it('protects your own account from role changes and deactivation', () => {
    render(<UserForm user={ADMIN} />)

    expect(screen.getByLabelText(/^Role/)).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Active' })).toBeDisabled()
    expect(screen.getByText('You cannot change your own role.')).toBeInTheDocument()
    expect(screen.getByText('You cannot deactivate your own account.')).toBeInTheDocument()
  })

  it('lets an administrator change another user role and status', () => {
    render(<UserForm user={STAFF} />)

    expect(screen.getByLabelText(/^Role/)).toBeEnabled()
    expect(screen.getByRole('switch', { name: 'Active' })).toBeEnabled()
    expect(screen.getByRole('switch', { name: 'Active' })).toBeChecked()
  })
})
