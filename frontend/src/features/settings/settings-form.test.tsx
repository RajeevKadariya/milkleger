import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type * as React from 'react'
import { vi } from 'vitest'

import { SettingsForm } from '@/features/settings/settings-form'
import type { Setting } from '@/lib/api/types'

function setting(key: string, value: string): Setting {
  return { key, value, description: null, updated_at: '2026-10-15T14:11:23' }
}

const BASE: Setting[] = [
  setting('business_name', 'MilkLedger Dairy'),
  setting('currency', 'INR'),
  setting('default_milk_rate', '42.00'),
  setting('fiscal_year_start_month', '4'),
  setting('low_stock_alerts', 'true'),
  setting('raw_milk_product_sku', 'MILK-RAW'),
]

function withOverride(key: string, value: string): Setting[] {
  return BASE.map((s) => (s.key === key ? { ...s, value } : s))
}

const PRODUCT_OPTIONS = [
  { value: '', label: 'None — disable stock intake' },
  { value: 'MILK-RAW', label: 'Raw Milk', hint: 'MILK-RAW' },
  { value: 'GHEE-1', label: 'Desi Ghee (1 kg)', hint: 'GHEE-1' },
]
const PRODUCT_SKUS = new Set(['MILK-RAW', 'GHEE-1'])

function renderForm(props: Partial<React.ComponentProps<typeof SettingsForm>> = {}) {
  const onSave = props.onSave ?? vi.fn()
  render(
    <SettingsForm
      settings={BASE}
      productOptions={PRODUCT_OPTIONS}
      productSkus={PRODUCT_SKUS}
      onSave={onSave}
      {...props}
    />,
  )
  return { onSave }
}

describe('SettingsForm', () => {
  it('renders the setting groups and their controls', () => {
    renderForm()

    expect(screen.getByText('Business profile')).toBeInTheDocument()
    expect(screen.getByText('Operations')).toBeInTheDocument()
    expect(screen.getByLabelText('Business name')).toHaveValue('MilkLedger Dairy')
    expect(screen.getByLabelText('Default milk rate')).toHaveValue('42.00')
    expect(screen.getByRole('switch', { name: 'Low-stock alerts' })).toBeChecked()
  })

  it('starts clean, with saving disabled', () => {
    renderForm()

    expect(screen.getByText('All changes saved.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('sends only the keys that changed', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await user.clear(screen.getByLabelText('Business name'))
    await user.type(screen.getByLabelText('Business name'), 'Green Valley Dairy')
    await user.clear(screen.getByLabelText('Default milk rate'))
    await user.type(screen.getByLabelText('Default milk rate'), '45.50')

    expect(screen.getByText('2 unsaved changes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(onSave).toHaveBeenCalledWith([
      { key: 'business_name', value: 'Green Valley Dairy' },
      { key: 'default_milk_rate', value: '45.50' },
    ])
  })

  it('blocks saving and reports inline errors', async () => {
    const user = userEvent.setup()
    const { onSave } = renderForm()

    await user.clear(screen.getByLabelText('Business name'))
    await user.type(screen.getByLabelText('Business name'), 'X')
    await user.clear(screen.getByLabelText('Default milk rate'))
    await user.type(screen.getByLabelText('Default milk rate'), '0')

    expect(screen.getByText('Enter at least 2 characters.')).toBeInTheDocument()
    expect(screen.getByText('Rate must be greater than zero.')).toBeInTheDocument()
    expect(screen.getByText('Fix the highlighted fields to save.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('flags a stored raw-milk SKU that no longer exists', () => {
    renderForm({ settings: withOverride('raw_milk_product_sku', 'GONE-SKU') })

    expect(screen.getByText(/no product has the sku/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('is read-only and hides the action bar for non-administrators', () => {
    renderForm({ disabled: true })

    expect(screen.getByLabelText('Business name')).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Low-stock alerts' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument()
    expect(screen.getByText(/only administrators can change these settings/i)).toBeInTheDocument()
  })

  it('resets the draft back to the loaded values', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.clear(screen.getByLabelText('Business name'))
    await user.type(screen.getByLabelText('Business name'), 'Temporary')
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))
    expect(screen.getByLabelText('Business name')).toHaveValue('MilkLedger Dairy')
    expect(screen.getByText('All changes saved.')).toBeInTheDocument()
  })
})
