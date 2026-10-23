import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import * as resources from '@/lib/api/resources'
import type {
  DeliveryConfirmInput,
  DeliveryCorrectionInput,
  DeliveryProfileInput,
  DeliveryProfileUpdateInput,
  ExpenseCreateInput,
  MilkCollectionCreateInput,
  PaymentCreateInput,
  ProductionBatchCreateInput,
  SaleCreateInput,
  StockAdjustmentInput,
} from '@/lib/api/types'
import type { QueryValue } from '@/lib/api/client'
import type { AuditLog, Page, Shift } from '@/lib/api/types'

type Params = Record<string, QueryValue>

/** Query-key factory — one place to keep cache keys consistent. */
export const qk = {
  me: ['me'] as const,
  dashboard: (asOf?: string) => ['dashboard', asOf ?? 'today'] as const,
  farmers: (p: Params) => ['farmers', p] as const,
  farmer: (id: number) => ['farmer', id] as const,
  farmerStatement: (id: number, p: Params) => ['farmer-statement', id, p] as const,
  farmerBalance: (id: number) => ['farmer-balance', id] as const,
  farmerCollections: (id: number, p: Params) => ['farmer-collections', id, p] as const,
  farmerPayments: (id: number, p: Params) => ['farmer-payments', id, p] as const,
  customers: (p: Params) => ['customers', p] as const,
  customer: (id: number) => ['customer', id] as const,
  customerStatement: (id: number, p: Params) => ['customer-statement', id, p] as const,
  customerBalance: (id: number) => ['customer-balance', id] as const,
  customerSales: (id: number, p: Params) => ['customer-sales', id, p] as const,
  customerPayments: (id: number, p: Params) => ['customer-payments', id, p] as const,
  milk: (p: Params) => ['milk', p] as const,
  milkSummary: (p: Params) => ['milk-summary', p] as const,
  products: (p: Params) => ['products', p] as const,
  product: (id: number) => ['product', id] as const,
  inventory: (p: Params) => ['inventory', p] as const,
  movements: (p: Params) => ['movements', p] as const,
  inventorySummary: ['inventory-summary'] as const,
  productMovements: (id: number, p: Params) => ['product-movements', id, p] as const,
  sales: (p: Params) => ['sales', p] as const,
  sale: (id: number) => ['sale', id] as const,
  payments: (p: Params) => ['payments', p] as const,
  production: (p: Params) => ['production', p] as const,
  batch: (id: number) => ['batch', id] as const,
  expenses: (p: Params) => ['expenses', p] as const,
  expense: (id: number) => ['expense', id] as const,
  expenseCategories: ['expense-categories'] as const,
  settings: ['settings'] as const,
  users: (p: Params) => ['users', p] as const,
  audit: (p: Params) => ['audit', p] as const,
  auditActions: ['audit-actions'] as const,
  reportsSummary: (p: Params) => ['reports-summary', p] as const,
  reportsProfit: (p: Params) => ['reports-profit', p] as const,
  reportsCollections: (p: Params) => ['reports-collections', p] as const,
  reportsSales: (p: Params) => ['reports-sales', p] as const,
  reportsProduction: (p: Params) => ['reports-production', p] as const,
  reportsExpenses: (p: Params) => ['reports-expenses', p] as const,
  reportsProducts: (p: Params) => ['reports-products', p] as const,
  deliveryPreview: (date: string, shift: Shift) => ['delivery-preview', date, shift] as const,
  deliveries: (p: Params) => ['deliveries', p] as const,
  delivery: (id: number) => ['delivery', id] as const,
  deliveryProfiles: (includeInactive: boolean) =>
    ['delivery-profiles', includeInactive] as const,
}

function usePaged<T>(
  key: readonly unknown[],
  fetcher: (signal: AbortSignal) => Promise<Page<T>>,
  enabled = true,
) {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetcher(signal),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/* ------------------------------ queries ------------------------------ */

export const useMe = () =>
  useQuery({ queryKey: qk.me, queryFn: ({ signal }) => resources.authApi.me(signal), retry: false })

export const useDashboard = (asOf?: string) =>
  useQuery({
    queryKey: qk.dashboard(asOf),
    queryFn: ({ signal }) => resources.dashboardApi.get(asOf, signal),
  })

export const useFarmers = (p: Params = { page: 1, page_size: 25 }) =>
  usePaged(qk.farmers(p), (s) => resources.farmersApi.list(p, s))
export const useCustomers = (p: Params = { page: 1, page_size: 25 }) =>
  usePaged(qk.customers(p), (s) => resources.customersApi.list(p, s))
export const useCustomer = (id: number, enabled = true) =>
  useQuery({
    queryKey: qk.customer(id),
    queryFn: () => resources.customersApi.get(id),
    enabled,
  })
export const useCustomerBalance = (id: number, enabled = true) =>
  useQuery({
    queryKey: qk.customerBalance(id),
    queryFn: () => resources.customersApi.balance(id),
    enabled,
  })
export const useCustomerStatement = (id: number, p: Params, enabled = true) =>
  useQuery({
    queryKey: qk.customerStatement(id, p),
    queryFn: ({ signal }) => resources.customersApi.statement(id, p, signal),
    enabled,
  })
export const useCustomerSales = (id: number, p: Params, enabled = true) =>
  usePaged(qk.customerSales(id, p), (s) => resources.customersApi.sales(id, p, s), enabled)
export const useCustomerPayments = (id: number, p: Params, enabled = true) =>
  usePaged(qk.customerPayments(id, p), (s) => resources.customersApi.payments(id, p, s), enabled)

export const useDeliveryPreview = (date: string, shift: Shift) =>
  useQuery({
    queryKey: qk.deliveryPreview(date, shift),
    queryFn: ({ signal }) =>
      resources.deliveriesApi.preview({ delivery_date: date, shift }, signal),
  })
export const useDeliveryProfiles = (includeInactive = false) =>
  useQuery({
    queryKey: qk.deliveryProfiles(includeInactive),
    queryFn: ({ signal }) => resources.deliveriesApi.profiles(includeInactive, signal),
  })
export const useDeliveries = (p: Params) =>
  usePaged(qk.deliveries(p), (s) => resources.deliveriesApi.list(p, s))
export const useDelivery = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.delivery(id), queryFn: () => resources.deliveriesApi.get(id), enabled })

export const useFarmer = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.farmer(id), queryFn: () => resources.farmersApi.get(id), enabled })
export const useFarmerBalance = (id: number, enabled = true) =>
  useQuery({
    queryKey: qk.farmerBalance(id),
    queryFn: () => resources.farmersApi.balance(id),
    enabled,
  })
export const useFarmerStatement = (id: number, p: Params, enabled = true) =>
  useQuery({
    queryKey: qk.farmerStatement(id, p),
    queryFn: ({ signal }) => resources.farmersApi.statement(id, p, signal),
    enabled,
  })
export const useFarmerCollections = (id: number, p: Params, enabled = true) =>
  usePaged(qk.farmerCollections(id, p), (s) => resources.farmersApi.collections(id, p, s), enabled)
export const useFarmerPayments = (id: number, p: Params, enabled = true) =>
  usePaged(qk.farmerPayments(id, p), (s) => resources.farmersApi.payments(id, p, s), enabled)

export const useMilkCollections = (p: Params) =>
  usePaged(qk.milk(p), (s) => resources.milkApi.list(p, s))
export const useMilkSummary = (p: Params) =>
  useQuery({ queryKey: qk.milkSummary(p), queryFn: ({ signal }) => resources.milkApi.summary(p, signal) })

export const useProducts = (p: Params = { page: 1, page_size: 25 }) =>
  usePaged(qk.products(p), (s) => resources.productsApi.list(p, s))
export const useProduct = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.product(id), queryFn: () => resources.productsApi.get(id), enabled })

export const useInventory = (p: Params) =>
  usePaged(qk.inventory(p), (s) => resources.inventoryApi.list(p, s))
export const useMovements = (p: Params) =>
  usePaged(qk.movements(p), (s) => resources.inventoryApi.movements(p, s))
export const useInventorySummary = () =>
  useQuery({
    queryKey: qk.inventorySummary,
    queryFn: ({ signal }) => resources.inventoryApi.summary(signal),
  })
export const useProductMovements = (id: number, p: Params, enabled = true) =>
  usePaged(qk.productMovements(id, p), (s) => resources.productsApi.movements(id, p, s), enabled)

export const useSales = (p: Params) => usePaged(qk.sales(p), (s) => resources.salesApi.list(p, s))
export const useSale = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.sale(id), queryFn: () => resources.salesApi.get(id), enabled })

export const usePayments = (p: Params) =>
  usePaged(qk.payments(p), (s) => resources.paymentsApi.list(p, s))

export const useProductionBatches = (p: Params) =>
  usePaged(qk.production(p), (s) => resources.productionApi.list(p, s))
export const useBatch = (id: number, enabled = true) =>
  useQuery({ queryKey: qk.batch(id), queryFn: () => resources.productionApi.get(id), enabled })

export const useExpenses = (p: Params) =>
  usePaged(qk.expenses(p), (s) => resources.expensesApi.list(p, s))
export const useExpense = (id: number, enabled = true) =>
  useQuery({
    queryKey: qk.expense(id),
    queryFn: ({ signal }) => resources.expensesApi.get(id, signal),
    enabled,
  })
export const useExpenseCategories = () =>
  useQuery({
    queryKey: qk.expenseCategories,
    queryFn: ({ signal }) => resources.expensesApi.categories(signal),
  })

export const useSettings = () =>
  useQuery({ queryKey: qk.settings, queryFn: ({ signal }) => resources.settingsApi.list(signal) })

export const useUsers = (p: Params) => usePaged(qk.users(p), (s) => resources.usersApi.list(p, s))
export const useAuditLogs = (p: Params) =>
  usePaged<AuditLog>(qk.audit(p), (s) => resources.auditApi.list(p, s))

/**
 * The distinct actions present in the log, straight from the API, so the
 * filter can never drift from the data. The log only grows, so caching it for
 * the session is safe.
 */
export const useAuditActions = () =>
  useQuery({
    queryKey: qk.auditActions,
    queryFn: ({ signal }) => resources.auditApi.actions(signal),
    staleTime: 5 * 60_000,
  })

export const useReportSummary = (p: Params) =>
  useQuery({ queryKey: qk.reportsSummary(p), queryFn: ({ signal }) => resources.reportsApi.summary(p, signal) })
export const useProfitReport = (p: Params) =>
  useQuery({ queryKey: qk.reportsProfit(p), queryFn: ({ signal }) => resources.reportsApi.profit(p, signal) })
export const useReportCollections = (p: Params) =>
  useQuery({ queryKey: qk.reportsCollections(p), queryFn: ({ signal }) => resources.reportsApi.collections(p, signal) })
export const useReportSales = (p: Params) =>
  useQuery({ queryKey: qk.reportsSales(p), queryFn: ({ signal }) => resources.reportsApi.sales(p, signal) })
export const useReportProduction = (p: Params) =>
  useQuery({ queryKey: qk.reportsProduction(p), queryFn: ({ signal }) => resources.reportsApi.production(p, signal) })
export const useReportExpenses = (p: Params) =>
  useQuery({ queryKey: qk.reportsExpenses(p), queryFn: ({ signal }) => resources.reportsApi.expenses(p, signal) })
export const useReportProducts = (p: Params) =>
  useQuery({ queryKey: qk.reportsProducts(p), queryFn: ({ signal }) => resources.reportsApi.productBreakdown(p, signal) })

/* ------------------------------ mutations ------------------------------ */

function useInvalidatingMutation<TData, TVars>(
  mutationFn: (vars: TVars) => Promise<TData>,
  keys: readonly (readonly unknown[])[],
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      keys.forEach((key) => qc.invalidateQueries({ queryKey: key }))
    },
  })
}

/** Invalidate a broad prefix, e.g. ['farmers'] clears every farmer list. */
const P = (root: string) => [root] as const

export const useCreateMilk = () =>
  useInvalidatingMutation(
    (body: MilkCollectionCreateInput) => resources.milkApi.create(body),
    [P('milk'), P('milk-summary'), P('dashboard'), P('movements'), P('inventory')],
  )
export const useReverseMilk = () =>
  useInvalidatingMutation(
    (v: { id: number; reason: string }) => resources.milkApi.reverse(v.id, v.reason),
    [P('milk'), P('milk-summary'), P('dashboard'), P('movements')],
  )

export const useCreateSale = () =>
  useInvalidatingMutation((body: SaleCreateInput) => resources.salesApi.create(body), [
    P('sales'),
    P('dashboard'),
    P('inventory'),
    P('movements'),
    P('products'),
    P('payments'),
    P('customer-balance'),
    P('customer-statement'),
    P('customer-sales'),
  ])
export const useReverseSale = () =>
  useInvalidatingMutation(
    (v: { id: number; reason: string }) => resources.salesApi.reverse(v.id, v.reason),
    [
      P('sales'),
      P('sale'),
      P('dashboard'),
      P('inventory'),
      P('movements'),
      P('products'),
      P('customer-balance'),
      P('customer-statement'),
      P('customer-sales'),
    ],
  )

export const useCreatePayment = () =>
  useInvalidatingMutation((body: PaymentCreateInput) => resources.paymentsApi.create(body), [
    P('payments'),
    P('dashboard'),
    P('customers'),
    P('customer-balance'),
    P('customer-statement'),
    P('customer-payments'),
    P('customer-sales'),
    P('sales'),
  ])
export const useReversePayment = () =>
  useInvalidatingMutation(
    (v: { id: number; reason: string }) => resources.paymentsApi.reverse(v.id, v.reason),
    [
      P('payments'),
      P('dashboard'),
      P('customers'),
      P('customer-balance'),
      P('customer-statement'),
      P('customer-payments'),
      P('sales'),
    ],
  )

export const useAdjustStock = () =>
  useInvalidatingMutation(
    (v: { id: number; body: StockAdjustmentInput }) => resources.productsApi.adjust(v.id, v.body),
    [P('inventory'), P('movements'), P('products'), P('dashboard')],
  )

export const useCreateBatch = () =>
  useInvalidatingMutation(
    (v: { body: ProductionBatchCreateInput; complete?: boolean }) =>
      resources.productionApi.create(v.body, v.complete ?? true),
    [P('production'), P('inventory'), P('movements'), P('products'), P('dashboard')],
  )
export const useCompleteBatch = () =>
  useInvalidatingMutation((id: number) => resources.productionApi.complete(id), [
    P('production'),
    P('batch'),
    P('inventory'),
  ])
export const useReverseBatch = () =>
  useInvalidatingMutation(
    (v: { id: number; reason: string }) => resources.productionApi.reverse(v.id, v.reason),
    [P('production'), P('batch'), P('inventory'), P('movements'), P('products')],
  )

export const useCreateExpense = () =>
  useInvalidatingMutation((body: ExpenseCreateInput) => resources.expensesApi.create(body), [
    P('expenses'),
    P('dashboard'),
    P('reports-expenses'),
  ])
export const useUpdateExpense = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Partial<ExpenseCreateInput> }) =>
      resources.expensesApi.update(v.id, v.body),
    [P('expenses'), P('expense'), P('dashboard'), P('reports-expenses')],
  )
export const useReverseExpense = () =>
  useInvalidatingMutation(
    (v: { id: number; reason: string }) => resources.expensesApi.reverse(v.id, v.reason),
    [P('expenses'), P('expense'), P('dashboard'), P('reports-expenses')],
  )
export const useCreateExpenseCategory = () =>
  useInvalidatingMutation(
    (body: { name: string; description?: string | null; is_active?: boolean }) =>
      resources.expensesApi.createCategory(body),
    [P('expense-categories')],
  )

/* ---------------------------- daily deliveries --------------------------- */

export const useConfirmDelivery = () =>
  useInvalidatingMutation((body: DeliveryConfirmInput) => resources.deliveriesApi.confirm(body), [
    P('delivery-preview'),
    P('deliveries'),
    P('dashboard'),
  ])

export const useCorrectDelivery = () =>
  useInvalidatingMutation(
    (v: { id: number; body: DeliveryCorrectionInput }) =>
      resources.deliveriesApi.correct(v.id, v.body),
    [P('delivery-preview'), P('deliveries'), P('delivery')],
  )

export const useCreateDeliveryProfile = () =>
  useInvalidatingMutation(
    (body: DeliveryProfileInput) => resources.deliveriesApi.createProfile(body),
    [P('delivery-profiles'), P('delivery-preview')],
  )

export const useUpdateDeliveryProfile = () =>
  useInvalidatingMutation(
    (v: { id: number; body: DeliveryProfileUpdateInput }) =>
      resources.deliveriesApi.updateProfile(v.id, v.body),
    [P('delivery-profiles'), P('delivery-preview')],
  )

export const useDeactivateDeliveryProfile = () =>
  useInvalidatingMutation(
    (id: number) => resources.deliveriesApi.deactivateProfile(id),
    [P('delivery-profiles'), P('delivery-preview')],
  )

export const useCreateFarmer = () =>
  useInvalidatingMutation((body: Record<string, unknown>) => resources.farmersApi.create(body), [
    P('farmers'),
  ])
export const useUpdateFarmer = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Record<string, unknown> }) =>
      resources.farmersApi.update(v.id, v.body),
    [P('farmers'), P('farmer'), P('farmer-balance'), P('farmer-statement')],
  )
export const useCreateCustomer = () =>
  useInvalidatingMutation((body: Record<string, unknown>) => resources.customersApi.create(body), [
    P('customers'),
  ])
export const useUpdateCustomer = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Record<string, unknown> }) =>
      resources.customersApi.update(v.id, v.body),
    [P('customers'), P('customer'), P('customer-balance'), P('customer-statement')],
  )
export const useCreateProduct = () =>
  useInvalidatingMutation((body: Record<string, unknown>) => resources.productsApi.create(body), [
    P('products'),
    P('inventory'),
  ])
export const useUpdateProduct = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Record<string, unknown> }) =>
      resources.productsApi.update(v.id, v.body),
    [P('products'), P('inventory')],
  )

/* --------------------- directory: deactivate / pay ---------------------- */

/** Soft-deactivate (DELETE) — the API never hard-deletes a party or product. */
export const useDeactivateCustomer = () =>
  useInvalidatingMutation((id: number) => resources.customersApi.remove(id), [
    P('customers'),
    P('customer'),
    P('customer-balance'),
    P('customer-statement'),
  ])
export const useDeactivateFarmer = () =>
  useInvalidatingMutation((id: number) => resources.farmersApi.remove(id), [
    P('farmers'),
    P('farmer'),
    P('farmer-balance'),
    P('farmer-statement'),
  ])
export const useDeactivateProduct = () =>
  useInvalidatingMutation((id: number) => resources.productsApi.remove(id), [
    P('products'),
    P('product'),
    P('inventory'),
  ])

export const usePayFarmer = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Record<string, unknown> }) =>
      resources.farmersApi.createPayment(v.id, v.body),
    [
      P('farmers'),
      P('farmer'),
      P('farmer-payments'),
      P('farmer-balance'),
      P('farmer-statement'),
      P('dashboard'),
    ],
  )

export const useUpdateSetting = () =>
  useInvalidatingMutation(
    (v: { key: string; value: string | null }) => resources.settingsApi.update(v.key, v.value),
    [P('settings')],
  )

export const useCreateUser = () =>
  useInvalidatingMutation((body: Record<string, unknown>) => resources.usersApi.create(body), [
    P('users'),
  ])
export const useUpdateUser = () =>
  useInvalidatingMutation(
    (v: { id: number; body: Record<string, unknown> }) => resources.usersApi.update(v.id, v.body),
    [P('users')],
  )

export const useDeactivateUser = () =>
  useInvalidatingMutation((id: number) => resources.usersApi.remove(id), [P('users')])
