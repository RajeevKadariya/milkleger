import { KeyRound } from 'lucide-react'
import * as React from 'react'

import { ChangePasswordDialog } from '@/components/account/change-password-dialog'
import { ErrorState } from '@/components/feedback/error-state'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ComboboxOption } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { SkeletonRows } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { SettingsForm } from '@/features/settings/settings-form'
import { useAuth } from '@/lib/auth/auth-context'
import { useProductOptionList } from '@/lib/api/options'
import { useSettings, useUpdateSetting } from '@/lib/api/queries'
import { useLanguage } from '@/lib/i18n'

export function SettingsPage() {
  const { user, isAdmin } = useAuth()
  const { t, language, setLanguage } = useLanguage()
  const settingsQuery = useSettings()
  const productsQuery = useProductOptionList()
  const updateSetting = useUpdateSetting()

  const [saving, setSaving] = React.useState(false)
  const [passwordOpen, setPasswordOpen] = React.useState(false)

  const products = React.useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data])

  const productOptions = React.useMemo<ComboboxOption[]>(
    () => [
      { value: '', label: 'None' },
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
      <PageHeader title="Settings" />

      <Card>
        <CardHeader>
          <CardTitle>{t('Language')}</CardTitle>
          <CardDescription>{t('Choose the language you want to use.')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Segmented
            aria-label="Language"
            value={language}
            onChange={(value) => setLanguage(value)}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ne', label: 'नेपाली' },
            ]}
            className="w-full sm:w-64"
          />
          <p className="text-2xs text-muted-foreground">
            {t('This changes the app on this device only.')}
          </p>
        </CardContent>
      </Card>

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
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('Signed in as')}
              </dt>
              <dd className="text-[0.8125rem] font-medium text-foreground">
                {user?.full_name ?? '—'}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('Email')}
              </dt>
              <dd className="truncate text-[0.8125rem] text-foreground">{user?.email ?? '—'}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('Role')}
              </dt>
              <dd>
                <Badge variant={isAdmin ? 'default' : 'neutral'}>{user?.role ?? '—'}</Badge>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-medium text-foreground">{t('Password')}</p>
              <p className="text-2xs text-muted-foreground">
                {t('Change the password used to sign in to this account.')}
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
