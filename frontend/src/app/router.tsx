import { createBrowserRouter } from 'react-router-dom'
import { Suspense } from 'react'

import { lazyPage } from '@/app/lazy-page'
import { RequireAdmin } from '@/app/require-admin'
import { RequireAuth } from '@/app/require-auth'
import { RouteFallback } from '@/app/route-fallback'
import { LoginPage } from '@/features/auth/login-page'

/**
 * Every screen is loaded on demand (§9: route-level code splitting), so the
 * first paint only pays for the shell plus the login screen. `LoginPage` stays
 * eager on purpose — it is the entry point, and lazily loading it would add a
 * round-trip before the app can render anything at all.
 *
 * The authenticated shell is deferred too, so signing in does not download the
 * sidebar, command palette and quick-entry forms that only exist after login.
 */
const AppLayout = lazyPage(() => import('@/app/app-layout'), 'AppLayout')
const DashboardPage = lazyPage(() => import('@/features/dashboard/dashboard-page'), 'DashboardPage')
const CollectionsPage = lazyPage(() => import('@/features/milk/collections-page'), 'CollectionsPage')
const DeliveriesPage = lazyPage(
  () => import('@/features/deliveries/daily-deliveries-page'),
  'DailyDeliveriesPage',
)
const ProductionPage = lazyPage(
  () => import('@/features/production/production-page'),
  'ProductionPage',
)
const InventoryPage = lazyPage(() => import('@/features/inventory/inventory-page'), 'InventoryPage')
const SalesPage = lazyPage(() => import('@/features/sales/sales-page'), 'SalesPage')
const PaymentsPage = lazyPage(() => import('@/features/payments/payments-page'), 'PaymentsPage')
const ExpensesPage = lazyPage(() => import('@/features/expenses/expenses-page'), 'ExpensesPage')
const CustomersPage = lazyPage(() => import('@/features/directory/customers-page'), 'CustomersPage')
const FarmersPage = lazyPage(() => import('@/features/directory/farmers-page'), 'FarmersPage')
const ProductsPage = lazyPage(() => import('@/features/directory/products-page'), 'ProductsPage')
const ReportsPage = lazyPage(() => import('@/features/reports/reports-page'), 'ReportsPage')
const AuditPage = lazyPage(() => import('@/features/audit/audit-page'), 'AuditPage')
const SettingsPage = lazyPage(() => import('@/features/settings/settings-page'), 'SettingsPage')
const UsersPage = lazyPage(() => import('@/features/users/users-page'), 'UsersPage')
const NotFoundPage = lazyPage(() => import('@/features/misc/not-found-page'), 'NotFoundPage')

export function createAppRouter() {
  return createBrowserRouter([
    { path: '/login', element: <LoginPage /> },
    {
      element: <RequireAuth />,
      children: [
        {
          element: (
            <Suspense fallback={<RouteFallback />}>
              <AppLayout />
            </Suspense>
          ),
          children: [
            { index: true, element: <DashboardPage /> },
            { path: 'collections', element: <CollectionsPage /> },
            { path: 'deliveries', element: <DeliveriesPage /> },
            { path: 'production', element: <ProductionPage /> },
            { path: 'inventory', element: <InventoryPage /> },
            { path: 'sales', element: <SalesPage /> },
            { path: 'payments', element: <PaymentsPage /> },
            { path: 'expenses', element: <ExpensesPage /> },
            { path: 'customers', element: <CustomersPage /> },
            { path: 'farmers', element: <FarmersPage /> },
            { path: 'products', element: <ProductsPage /> },
            { path: 'reports', element: <ReportsPage /> },
            { path: 'audit', element: (
              <RequireAdmin>
                <AuditPage />
              </RequireAdmin>
            ) },
            { path: 'settings', element: <SettingsPage /> },
            { path: 'users', element: (
              <RequireAdmin>
                <UsersPage />
              </RequireAdmin>
            ) },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ])
}
