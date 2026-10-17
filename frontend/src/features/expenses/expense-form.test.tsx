import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, vi } from 'vitest'

import { ExpenseForm } from '@/features/expenses/expense-form'

/** Minimal fetch stub: every request answers with an empty category list. */
function stubFetch(body: unknown = []) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify(body),
    })),
  )
}

function renderForm(canManageCategories = false) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ExpenseForm canManageCategories={canManageCategories} />
    </QueryClientProvider>,
  )
}

beforeEach(() => stubFetch())
afterEach(() => vi.unstubAllGlobals())

describe('ExpenseForm', () => {
  it('renders the core fields', () => {
    renderForm()
    expect(screen.getByLabelText(/amount/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/expense date/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /record expense/i })).toBeInTheDocument()
  })

  it('blocks submission and shows inline errors when empty', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.click(screen.getByRole('button', { name: /record expense/i }))

    expect(await screen.findByText(/amount greater than zero/i)).toBeInTheDocument()
    expect(screen.getByText(/minimum 2 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/select a category/i)).toBeInTheDocument()

    // Only the categories GET fired — validation stopped the POST.
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('offers inline category creation only to managers', async () => {
    renderForm(false)
    expect(screen.queryByRole('button', { name: /^category$/i })).not.toBeInTheDocument()
    expect(
      await screen.findByText(/no expense categories exist yet/i),
    ).toBeInTheDocument()
  })
})
