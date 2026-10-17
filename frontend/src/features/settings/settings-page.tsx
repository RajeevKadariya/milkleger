import { KeyRound } from 'lucide-react'
import * as React from 'react'

import { ChangePasswordDialog } from '@/components/account/change-password-dialog'
import { ErrorState } from '@/components/feedback/error-state'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ComboboxOption } from '@/components/ui/combobox'
import { SkeletonRows } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { SettingsForm } from '@/features/settings/settings-form'
import { useAuth } from '@/lib/auth/auth-context'
import { useProductOptionList } from '@/lib/api/options'
import { useSettings, useUpdateSetting } from '@/lib/api/queries'

export function SettingsPage() {
  const { user, isAdmin } = useAuth()
  const settingsQuery = useSettings()
  const productsQuery = useProductOptionList()
  const updateSetting = useUpdateSetting()

  const [saving, setSaving] = React.useState(false)
  const [passwordOpen, setPasswordOpen] = React.useState(false)

  const products = React.useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data])

  const productOptions = React.useMemo<ComboboxOption[]>(
    () => [
      { value: '', label: 'None — disable stock intake' },
      ...products.map((product) => ({
        value: product.sku,
        label: product.name,
        hint: product.sku,
      })),
    ],
    [products],
  )
  const productSkus = React.useMemo(
    () => new Set(products.map((product) => product.sku)),
    [products],
  )

  const settings = settingsQuery.data
  // Remount the form whenever the server values change so its draft is fresh.
  const signature = React.useMemo(
    () => (settings ?? []).map((setting) => `${setting.key}=${setting.value ?? ''}`).join('|'),
    [settings],
  )

  const onSave = async (changes: { key: string; value: string }[]) => {
    setSaving(true)
    try {
      for (const change of changes) await updateSetting.mutateAsync(change)
      toast.success(
        changes.length === 1 ? 'Setting saved' : `${changes.length} settings saved`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Workspace configuration stored in the app settings table. Every change is written individually and recorded in the audit log."
      />

      {settingsQuery.isError ? (
        <ErrorState
          title="Could not load settings"
          error={settingsQuery.error}
          onRetry={settingsQuery.refetch}
        />
      ) : settingsQuery.isLoading ? (
        <Card>
          <CardHeader>
            <CardTitle>Business profile</CardTitle>
            <CardDescription>Loading configuration…</CardDescription>
          </CardHeader>
          <CardContent className="pb-5">
            <SkeletonRows rows={4} />
          </CardContent>
        </Card>
      ) : (
        <SettingsForm
          key={signature || 'empty'}
          settings={settings ?? []}
          productOptions={productOptions}
          productSkus={productSkus}
          disabled={!isAdmin}
          saving={saving}
          onSave={onSave}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Access &amp; security</CardTitle>
          <CardDescription>Your account details and sign-in credentials.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                Signed in as
              </dt>
              <dd className="text-[0.8125rem] font-medium text-foreground">
                {user?.full_name ?? '—'}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                Email
              </dt>
              <dd className="truncate text-[0.8125rem] text-foreground">{user?.email ?? '—'}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                Role
              </dt>
              <dd>
                <Badge variant={isAdmin ? 'default' : 'neutral'}>{user?.role ?? '—'}</Badge>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-medium text-foreground">Password</p>
              <p className="text-2xs text-muted-foreground">
                Change the password used to sign in to this account.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)}>
              <KeyRound />
              Change password
            </Button>
          </div>
        </CardContent>
      </Card>

      <ChangePasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </div>
  )
}
