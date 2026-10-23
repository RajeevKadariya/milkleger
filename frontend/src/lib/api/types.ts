/**
 * API contract types.
 *
 * IMPORTANT: the backend serialises every `Decimal` as a JSON **string**
 * (e.g. `"64.50"`, `"12.500"`). All money/quantity fields are therefore typed
 * as `string`; convert with `toNumber()` from `@/lib/format` before arithmetic.
 */

export type UserRole = 'admin' | 'staff'
export type Shift = 'morning' | 'evening'
export type ProductCategory =
  | 'raw_milk'
  | 'yogurt'
  | 'paneer'
  | 'ghee'
  | 'butter'
  | 'other'
export type Unit = 'liter' | 'kilogram' | 'piece'
export type PaymentMethod = 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'other'
export type SaleType = 'cash' | 'credit'
export type DocumentStatus = 'posted' | 'reversed'
export type BatchStatus = 'draft' | 'completed' | 'reversed'
export type MovementType =
  | 'opening'
  | 'purchase'
  | 'production_in'
  | 'production_out'
  | 'sale'
  | 'spoilage'
  | 'adjustment'
  | 'reversal'
  | 'return_in'

export type Decimal = string

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export interface User {
  id: number
  email: string
  full_name: string
  role: UserRole
  is_active: boolean
  last_login_at: string | null
  created_at: string
}

export interface Farmer {
  id: number
  code: string
  name: string
  phone: string | null
  email: string | null
  village: string | null
  address: string | null
  default_rate_per_liter: Decimal
  opening_balance: Decimal
  notes: string | null
  is_active: boolean
  created_at: string
}

export interface FarmerBalance {
  farmer_id: number
  total_liters: Decimal
  total_amount: Decimal
  total_paid: Decimal
  balance_payable: Decimal
}

export interface Customer {
  id: number
  code: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  credit_limit: Decimal
  opening_balance: Decimal
  is_walk_in: boolean
  notes: string | null
  is_active: boolean
  created_at: string
}

export interface CustomerBalance {
  customer_id: number
  opening_balance: Decimal
  total_invoiced: Decimal
  total_paid: Decimal
  balance_due: Decimal
  credit_limit: Decimal
  credit_available: Decimal
  is_over_limit: boolean
}

export interface StatementLine {
  date: string
  kind: string
  reference: string
  debit: Decimal
  credit: Decimal
  balance: Decimal
}

export interface CustomerStatement {
  customer: Customer
  opening_balance: Decimal
  closing_balance: Decimal
  lines: StatementLine[]
  totals: CustomerBalance
}

/**
 * Farmer statements differ from customer ones: the backend returns the farmer
 * plus the ledger lines (the opening balance is the first line) and a closing
 * balance — there is no `totals` block.
 */
export interface FarmerStatement {
  farmer: Farmer
  closing_balance: Decimal
  lines: StatementLine[]
}

export interface Message {
  detail: string
}

export interface MilkCollection {
  id: number
  farmer_id: number
  farmer_name: string | null
  farmer_code: string | null
  collection_date: string
  shift: Shift
  quantity_liters: Decimal
  fat_percent: Decimal | null
  snf_percent: Decimal | null
  rate_per_liter: Decimal
  amount: Decimal
  notes: string | null
  is_reversed: boolean
  reversal_reason: string | null
  created_at: string
}

export interface ShiftSummary {
  shift: Shift
  entries: number
  liters: Decimal
  amount: Decimal
}

export interface MilkSummary {
  date_from: string
  date_to: string
  total_entries: number
  total_liters: Decimal
  total_amount: Decimal
  average_rate: Decimal
  by_shift: ShiftSummary[]
  by_day: Array<Record<string, unknown>>
}

export interface Product {
  id: number
  sku: string
  name: string
  category: ProductCategory
  unit: Unit
  unit_price: Decimal
  cost_price: Decimal
  is_raw_material: boolean
  is_sellable: boolean
  reorder_level: Decimal
  description: string | null
  is_active: boolean
  quantity_on_hand: Decimal
  average_cost: Decimal
  stock_value: Decimal
  is_low_stock: boolean
  created_at: string
}

export interface InventoryRow {
  product_id: number
  sku: string
  name: string
  category: ProductCategory
  unit: Unit
  quantity_on_hand: Decimal
  average_cost: Decimal
  stock_value: Decimal
  reorder_level: Decimal
  is_low_stock: boolean
  unit_price: Decimal
}

export interface InventorySummary {
  product_count: number
  stock_value: Decimal
  low_stock_count: number
  total_quantity?: Decimal
}

export interface Movement {
  id: number
  product_id: number
  product_name: string | null
  movement_type: MovementType
  quantity: Decimal
  unit_cost: Decimal
  value: Decimal
  balance_after: Decimal
  occurred_on: string
  reference_type: string | null
  reference_id: number | null
  notes: string | null
  created_at: string
}

export interface SaleItem {
  id: number
  product_id: number
  product_name: string | null
  product_unit: string | null
  quantity: Decimal
  unit_price: Decimal
  line_total: Decimal
  unit_cost: Decimal
  line_cost: Decimal
}

export interface Sale {
  id: number
  invoice_number: string
  customer_id: number
  customer_name: string | null
  sale_date: string
  sale_type: SaleType
  status: DocumentStatus
  subtotal: Decimal
  discount: Decimal
  total: Decimal
  amount_paid: Decimal
  balance_due: Decimal
  cost_of_goods: Decimal
  gross_profit: Decimal
  notes: string | null
  reversal_reason: string | null
  created_at: string
  items: SaleItem[]
}

export interface Payment {
  id: number
  receipt_number: string
  customer_id: number
  customer_name: string | null
  sale_id: number | null
  invoice_number: string | null
  amount: Decimal
  payment_date: string
  method: PaymentMethod
  reference: string | null
  notes: string | null
  is_reversed: boolean
  reversal_reason: string | null
  created_at: string
}

export interface FarmerPayment {
  id: number
  farmer_id: number
  amount: Decimal
  payment_date: string
  method: PaymentMethod
  reference: string | null
  notes: string | null
  created_at: string
  farmer_name: string | null
}

export interface BatchInput {
  id: number
  product_id: number
  product_name: string | null
  quantity: Decimal
  unit_cost: Decimal
  line_cost: Decimal
}

export interface ProductionBatch {
  id: number
  batch_code: string
  production_date: string
  output_product_id: number
  output_product_name: string | null
  output_quantity: Decimal
  waste_quantity: Decimal
  input_cost_total: Decimal
  overhead_cost: Decimal
  output_unit_cost: Decimal
  total_cost: Decimal
  yield_percent: Decimal
  status: BatchStatus
  notes: string | null
  reversal_reason: string | null
  created_at: string
  inputs: BatchInput[]
}

export interface ExpenseCategory {
  id: number
  name: string
  description: string | null
  is_active: boolean
}

export interface Expense {
  id: number
  category_id: number
  category_name: string | null
  expense_date: string
  amount: Decimal
  description: string
  vendor: string | null
  notes: string | null
  payment_method: PaymentMethod
  attachment_path: string | null
  attachment_name: string | null
  is_reversed: boolean
  reversal_reason: string | null
  created_at: string
}

export interface Setting {
  key: string
  value: string | null
  description: string | null
  updated_at: string
}

export interface AuditLog {
  id: number
  actor_id: number | null
  actor_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  summary: string | null
  changes: Record<string, unknown> | null
  ip_address: string | null
  created_at: string
}

export interface TrendPoint {
  date: string
  milk_liters: Decimal
  sales_amount: Decimal
  expense_amount: Decimal
}

export interface ProductSlice {
  product_id: number
  name: string
  category: ProductCategory
  quantity: Decimal
  amount: Decimal
}

export interface LowStockItem {
  product_id: number
  name: string
  quantity_on_hand: Decimal
  reorder_level: Decimal
  unit: string
}

export interface OutstandingCustomer {
  customer_id: number
  name: string
  balance_due: Decimal
  credit_limit: Decimal
  is_over_limit: boolean
}

export interface OutstandingFarmer {
  farmer_id: number
  name: string
  balance_payable: Decimal
}

export interface PeriodBlock {
  date_from: string
  date_to: string
  milk_liters: Decimal
  milk_cost: Decimal
  milk_collections: number
  sales_total: Decimal
  cost_of_goods: Decimal
  gross_profit: Decimal
  invoices: number
  expenses_total: Decimal
  net_profit: Decimal
}

export interface DashboardSummary {
  as_of: string
  today: PeriodBlock
  month: PeriodBlock
  outstanding: { receivables: Decimal; payables: Decimal }
  inventory: { products: number; stock_value: Decimal; low_stock_count: number }
  profit: {
    today_gross: Decimal
    today_net: Decimal
    month_gross: Decimal
    month_net: Decimal
  }
  trend: TrendPoint[]
  top_products: ProductSlice[]
  low_stock: LowStockItem[]
  top_debtors: OutstandingCustomer[]
  payables: OutstandingFarmer[]
}

export interface ReportRange {
  date_from: string
  date_to: string
}

/** CSV export kinds exposed by `/reports/export/{kind}.csv`. */
export type ReportExportKind =
  | 'collections'
  | 'sales'
  | 'products'
  | 'expenses'
  | 'production'
  | 'inventory-movements'

export interface ReportSummary {
  range: ReportRange
  milk_liters: Decimal
  milk_cost: Decimal
  production_batches: number
  production_output: Decimal
  sales_total: Decimal
  sales_cost: Decimal
  gross_profit: Decimal
  collections_total: Decimal
  expenses_total: Decimal
  net_profit: Decimal
}

export interface ProfitReport {
  range: ReportRange
  revenue: Decimal
  cost_of_goods: Decimal
  gross_profit: Decimal
  milk_purchase_cost: Decimal
  operating_expenses: Decimal
  net_profit: Decimal
  gross_margin_percent: Decimal
  net_margin_percent: Decimal
  expense_by_category: ExpenseReportRow[]
  revenue_by_product: ProductSlice[]
}

export interface ProductBreakdownRow {
  product_id: number
  sku: string
  name: string
  quantity: Decimal
  amount: Decimal
  cost: Decimal
  profit: Decimal
}

export interface MilkReportRow {
  date: string
  farmer_id: number
  farmer_name: string
  morning_liters: Decimal
  evening_liters: Decimal
  total_liters: Decimal
  amount: Decimal
}

export interface SalesReportRow {
  date: string
  invoices: number
  quantity: Decimal
  subtotal: Decimal
  discount: Decimal
  total: Decimal
  cost: Decimal
  profit: Decimal
}

export interface ProductionReportRow {
  date: string
  batches: number
  input_quantity: Decimal
  output_quantity: Decimal
  waste_quantity: Decimal
  cost: Decimal
}

export interface ExpenseReportRow {
  category_id: number
  category_name: string
  entries: number
  amount: Decimal
}

/* ------------------------------- deliveries ------------------------------ */

export interface DeliveryProfile {
  id: number
  customer_id: number
  customer_name: string
  customer_code: string
  shift: Shift
  product_id: number
  product_name: string
  product_unit: Unit
  unit_price: Decimal
  default_quantity: Decimal
  is_active: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

export interface DeliveryItem {
  id: number
  customer_id: number
  customer_name: string
  customer_code: string
  profile_id: number | null
  product_id: number | null
  product_name: string | null
  product_unit: Unit | null
  usual_quantity: Decimal
  quantity: Decimal
  unit_price: Decimal
  amount: Decimal
  is_skipped: boolean
  notes: string | null
}

export interface DeliveryUnitTotal {
  unit: Unit
  quantity: Decimal
}

export interface DeliveryRegister {
  id: number
  register_date: string
  shift: Shift
  total_quantity: Decimal
  total_amount: Decimal
  item_count: number
  customer_count: number
  totals_by_unit: DeliveryUnitTotal[]
  notes: string | null
  confirmed_at: string | null
  confirmed_by_name: string | null
  correction_count: number
  last_corrected_at: string | null
  last_corrected_by_name: string | null
  last_correction_reason: string | null
  created_at: string
  items: DeliveryItem[]
}

export interface DeliveryPreviewRow {
  profile_id: number | null
  customer_id: number
  customer_name: string
  customer_code: string
  phone: string | null
  product_id: number
  product_name: string
  product_unit: Unit
  usual_quantity: Decimal
  quantity: Decimal
  unit_price: Decimal
  amount: Decimal
  is_skipped: boolean
  notes: string | null
}

export interface DeliveryPreview {
  delivery_date: string
  shift: Shift
  saved_register: DeliveryRegister | null
  rows: DeliveryPreviewRow[]
}

/* ------------------------------- payloads ------------------------------- */

export interface SaleItemInput {
  product_id: number
  quantity: string
  unit_price?: string | null
}

export interface SaleCreateInput {
  customer_id: number
  sale_date: string
  sale_type: SaleType
  discount?: string
  amount_paid?: string
  payment_method?: PaymentMethod
  notes?: string | null
  items: SaleItemInput[]
}

export interface PaymentCreateInput {
  customer_id: number
  sale_id?: number | null
  amount: string
  payment_date: string
  method?: PaymentMethod
  reference?: string | null
  notes?: string | null
}

export interface MilkCollectionCreateInput {
  farmer_id: number
  collection_date: string
  shift: Shift
  quantity_liters: string
  fat_percent?: string | null
  snf_percent?: string | null
  rate_per_liter?: string | null
  notes?: string | null
}

export interface BatchInputInput {
  product_id: number
  quantity: string
  unit_cost?: string | null
}

export interface ProductionBatchCreateInput {
  production_date: string
  output_product_id: number
  output_quantity: string
  waste_quantity?: string
  overhead_cost?: string
  notes?: string | null
  inputs: BatchInputInput[]
}

export interface ExpenseCreateInput {
  category_id: number
  expense_date: string
  amount: string
  description: string
  vendor?: string | null
  notes?: string | null
  payment_method?: PaymentMethod
}

export interface StockAdjustmentInput {
  quantity_delta: string
  movement_type?: MovementType
  unit_cost?: string | null
  occurred_on?: string | null
  reason: string
}

export interface DeliveryItemInput {
  customer_id: number
  profile_id?: number | null
  product_id?: number | null
  quantity: string
  is_skipped: boolean
  notes?: string | null
}

export interface DeliveryConfirmInput {
  delivery_date: string
  shift: Shift
  notes?: string | null
  items: DeliveryItemInput[]
}

export interface DeliveryCorrectionInput {
  reason: string
  delivery_date?: string
  shift?: Shift
  notes?: string | null
  items?: DeliveryItemInput[]
}

export interface DeliveryProfileInput {
  customer_id: number
  shift: Shift
  product_id: number
  default_quantity: string
  notes?: string | null
}

export interface DeliveryProfileUpdateInput {
  shift?: Shift
  product_id?: number
  default_quantity?: string
  is_active?: boolean
  notes?: string | null
}
