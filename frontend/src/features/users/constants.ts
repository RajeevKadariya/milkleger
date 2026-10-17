import type { UserRole } from '@/lib/api/types'

export interface RoleOption {
  value: UserRole
  label: string
  hint: string
}

/**
 * The two roles the API accepts (`app/models/enums.py::UserRole`), with the
 * capability difference spelled out — staff are read-only on reversals,
 * settings, users and the audit trail.
 */
export const ROLE_OPTIONS: RoleOption[] = [
  {
    value: 'admin',
    label: 'Administrator',
    hint: 'Full access: reversals, settings, users and the audit trail',
  },
  {
    value: 'staff',
    label: 'Staff',
    hint: 'Day-to-day operations; cannot reverse documents or manage users',
  },
]

export function roleLabel(role: UserRole | string): string {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role
}
