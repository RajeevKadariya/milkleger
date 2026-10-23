import { api, apiDownload, type QueryValue } from '@/lib/api/client'
import type {
  AuditLog,
  Customer,
  CustomerBalance,
  CustomerStatement,
  DashboardSummary,
  DeliveryPreview,
  DeliveryProfile,
  DeliveryRegister,
  Expense,
  ExpenseCategory,
  ExpenseReportRow,
  Farmer,
  FarmerBalance,
  FarmerPayment,
  FarmerStatement,
  InventoryRow,
  Message,
  MilkCollection,
  MilkReportRow,
  MilkSummary,
  Movement,
  Page,
  Payment,
  Product,
  ProductionBatch,
  ProductionReportRow,
  ProfitReport,
  ProductBreakdownRow,
  ReportExportKind,
  ReportSummary,
  Sale,
  SalesReportRow,
  Setting,
  Shift,
  User,
} from '@/lib/api/types'
import type { TokenResponse } from '@/lib/auth/session'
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

type Q = Record<string, QueryValue>

export const authApi = {
  login: (email: string, password: string) =>
    api.post<TokenResponse>('/auth/login', { email, password }, undefined),
  me: (signal?: AbortSignal) => api.get<User>('/auth/me', undefined, signal),
  changePassword: (current_password: string, new_password: string) =>
    api.post<void>('/auth/change-password', { current_password, new_password }),
}

export interface ListParams extends Q {
  q?: string
  page?: number
  page_size?: number
}

export const farmersApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Farmer>>('/farmers', params, signal),
  get: (id: number) => api.get<Farmer>(`/farmers/${id}`),
  create: (body: Partial<Farmer>) => api.post<Farmer>('/farmers', body),
  update: (id: number, body: Partial<Farmer>) => api.patch<Farmer>(`/farmers/${id}`, body),
  remove: (id: number) => api.delete<Message>(`/farmers/${id}`),
  balance: (id: number) => api.get<FarmerBalance>(`/farmers/${id}/balance`),
  collections: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<Page<MilkCollection>>(`/farmers/${id}/collections`, params, signal),
  payments: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<Page<FarmerPayment>>(`/farmers/${id}/payments`, params, signal),
  createPayment: (id: number, body: Record<string, unknown>) =>
    api.post<FarmerPayment>(`/farmers/${id}/payments`, body),
  statement: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<FarmerStatement>(`/farmers/${id}/statement`, params, signal),
}

export const customersApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Customer>>('/customers', params, signal),
  get: (id: number) => api.get<Customer>(`/customers/${id}`),
  create: (body: Partial<Customer>) => api.post<Customer>('/customers', body),
  update: (id: number, body: Partial<Customer>) => api.patch<Customer>(`/customers/${id}`, body),
  remove: (id: number) => api.delete<Message>(`/customers/${id}`),
  balance: (id: number) => api.get<CustomerBalance>(`/customers/${id}/balance`),
  sales: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<Page<Sale>>(`/customers/${id}/sales`, params, signal),
  payments: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<Page<Payment>>(`/customers/${id}/payments`, params, signal),
  statement: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<CustomerStatement>(`/customers/${id}/statement`, params, signal),
}

export const deliveriesApi = {
  preview: (params: { delivery_date: string; shift: Shift }, signal?: AbortSignal) =>
    api.get<DeliveryPreview>('/daily-deliveries/preview', params, signal),
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<DeliveryRegister>>('/daily-deliveries', params, signal),
  get: (id: number) => api.get<DeliveryRegister>(`/daily-deliveries/${id}`),
  confirm: (body: DeliveryConfirmInput) => api.post<DeliveryRegister>('/daily-deliveries', body),
  correct: (id: number, body: DeliveryCorrectionInput) =>
    api.patch<DeliveryRegister>(`/daily-deliveries/${id}`, body),
  profiles: (includeInactive = false, signal?: AbortSignal) =>
    api.get<DeliveryProfile[]>(
      '/delivery-profiles',
      { include_inactive: includeInactive },
      signal,
    ),
  createProfile: (body: DeliveryProfileInput) =>
    api.post<DeliveryProfile>('/delivery-profiles', body),
  updateProfile: (id: number, body: DeliveryProfileUpdateInput) =>
    api.patch<DeliveryProfile>(`/delivery-profiles/${id}`, body),
  deactivateProfile: (id: number) => api.delete<Message>(`/delivery-profiles/${id}`),
}

export const milkApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<MilkCollection>>('/milk-collections', params, signal),
  summary: (params: Q, signal?: AbortSignal) =>
    api.get<MilkSummary>('/milk-collections/summary', params, signal),
  create: (body: MilkCollectionCreateInput) => api.post<MilkCollection>('/milk-collections', body),
  update: (id: number, body: Partial<MilkCollectionCreateInput>) =>
    api.patch<MilkCollection>(`/milk-collections/${id}`, body),
  reverse: (id: number, reason: string) =>
    api.post<MilkCollection>(`/milk-collections/${id}/reverse`, { reason }),
}

export const productsApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Product>>('/products', params, signal),
  get: (id: number) => api.get<Product>(`/products/${id}`),
  create: (body: Partial<Product>) => api.post<Product>('/products', body),
  update: (id: number, body: Partial<Product>) => api.patch<Product>(`/products/${id}`, body),
  remove: (id: number) => api.delete<Message>(`/products/${id}`),
  adjust: (id: number, body: StockAdjustmentInput) =>
    api.post<Movement>(`/products/${id}/adjust`, body),
  movements: (id: number, params: Q, signal?: AbortSignal) =>
    api.get<Page<Movement>>(`/products/${id}/movements`, params, signal),
}

export const inventoryApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<InventoryRow>>('/inventory', params, signal),
  movements: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Movement>>('/inventory/movements', params, signal),
  summary: (signal?: AbortSignal) =>
    api.get<{ product_count: number; stock_value: string; low_stock_count: number }>(
      '/inventory/summary',
      undefined,
      signal,
    ),
}

export const productionApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<ProductionBatch>>('/production-batches', params, signal),
  get: (id: number) => api.get<ProductionBatch>(`/production-batches/${id}`),
  create: (body: ProductionBatchCreateInput, complete = true) =>
    api.post<ProductionBatch>('/production-batches', body, { complete }),
  complete: (id: number) => api.post<ProductionBatch>(`/production-batches/${id}/complete`),
  reverse: (id: number, reason: string) =>
    api.post<ProductionBatch>(`/production-batches/${id}/reverse`, { reason }),
}

export const salesApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Sale>>('/sales', params, signal),
  get: (id: number) => api.get<Sale>(`/sales/${id}`),
  create: (body: SaleCreateInput) => api.post<Sale>('/sales', body),
  reverse: (id: number, reason: string) => api.post<Sale>(`/sales/${id}/reverse`, { reason }),
}

export const paymentsApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Payment>>('/payments', params, signal),
  create: (body: PaymentCreateInput) => api.post<Payment>('/payments', body),
  reverse: (id: number, reason: string) => api.post<Payment>(`/payments/${id}/reverse`, { reason }),
}

export const expensesApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<Expense>>('/expenses', params, signal),
  get: (id: number, signal?: AbortSignal) =>
    api.get<Expense>(`/expenses/${id}`, undefined, signal),
  create: (body: ExpenseCreateInput) => api.post<Expense>('/expenses', body),
  update: (id: number, body: Partial<ExpenseCreateInput>) =>
    api.patch<Expense>(`/expenses/${id}`, body),
  reverse: (id: number, reason: string) => api.post<Expense>(`/expenses/${id}/reverse`, { reason }),
  categories: (signal?: AbortSignal) =>
    api.get<ExpenseCategory[]>('/expenses/categories', undefined, signal),
  createCategory: (body: { name: string; description?: string | null; is_active?: boolean }) =>
    api.post<ExpenseCategory>('/expenses/categories', body),
}

export const dashboardApi = {
  get: (asOf?: string, signal?: AbortSignal) =>
    api.get<DashboardSummary>('/dashboard', { as_of: asOf }, signal),
}

export const reportsApi = {
  summary: (params: Q, signal?: AbortSignal) =>
    api.get<ReportSummary>('/reports/summary', params, signal),
  profit: (params: Q, signal?: AbortSignal) =>
    api.get<ProfitReport>('/reports/profit', params, signal),
  collections: (params: Q, signal?: AbortSignal) =>
    api.get<MilkReportRow[]>('/reports/collections', params, signal),
  sales: (params: Q, signal?: AbortSignal) =>
    api.get<SalesReportRow[]>('/reports/sales', params, signal),
  production: (params: Q, signal?: AbortSignal) =>
    api.get<ProductionReportRow[]>('/reports/production', params, signal),
  expenses: (params: Q, signal?: AbortSignal) =>
    api.get<ExpenseReportRow[]>('/reports/expenses', params, signal),
  productBreakdown: (params: Q, signal?: AbortSignal) =>
    api.get<ProductBreakdownRow[]>('/reports/product-breakdown', params, signal),
  /** Authenticated CSV export; returns a blob + the server-suggested filename. */
  download: (kind: ReportExportKind, params: Q) =>
    apiDownload(`/reports/export/${kind}.csv`, params),
}

export const settingsApi = {
  list: (signal?: AbortSignal) => api.get<Setting[]>('/settings', undefined, signal),
  update: (key: string, value: string | null) => api.put<Setting>(`/settings/${key}`, { value }),
}

export const usersApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<User>>('/users', params, signal),
  create: (body: Record<string, unknown>) => api.post<User>('/users', body),
  update: (id: number, body: Record<string, unknown>) => api.patch<User>(`/users/${id}`, body),
  remove: (id: number) => api.delete<void>(`/users/${id}`),
}

export const auditApi = {
  list: (params: ListParams, signal?: AbortSignal) =>
    api.get<Page<AuditLog>>('/audit-logs', params, signal),
  actions: (signal?: AbortSignal) => api.get<string[]>('/audit-logs/actions', undefined, signal),
}
