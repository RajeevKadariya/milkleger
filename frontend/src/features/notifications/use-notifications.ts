import * as React from 'react'

import { useDashboard } from '@/lib/api/queries'
import { formatQty, toNumber } from '@/lib/format'
import { prefsStore } from '@/lib/prefs'

export interface AppNotification {
  id: string
  level: 'warning' | 'error' | 'info' | 'success'
  title: string
  description: string
  to?: string
}

const READ_KEY = 'notifications:read'

/**
 * Derive actionable alerts from live dashboard state (not mock data):
 * low stock, customers over their credit limit, unbooked collections and
 * outstanding farmer payables.
 */
export function useNotifications() {
  const { data, isLoading, isError, refetch } = useDashboard()
  const prefs = prefsStore.use()

  const readIds = React.useMemo(
    () => new Set((prefs.tableState[READ_KEY] as string[] | undefined) ?? []),
    [prefs.tableState],
  )

  const notifications = React.useMemo<AppNotification[]>(() => {
    if (!data) return []
    const list: AppNotification[] = []

    for (const item of data.low_stock) {
      list.push({
        id: `low-stock:${item.product_id}`,
        level: 'warning',
        title: `Low stock · ${item.name}`,
        description: `${formatQty(item.quantity_on_hand)} ${item.unit} on hand (reorder at ${formatQty(item.reorder_level)}).`,
        to: '/inventory?low_stock_only=true',
      })
    }

    for (const debtor of data.top_debtors) {
      if (debtor.is_over_limit) {
        list.push({
          id: `over-limit:${debtor.customer_id}`,
          level: 'error',
          title: `Credit limit exceeded · ${debtor.name}`,
          description: `Owes ${debtor.balance_due} against a limit of ${debtor.credit_limit}.`,
          to: '/customers',
        })
      }
    }

    if (data.today.milk_collections === 0) {
      list.push({
        id: `no-collections:${data.as_of}`,
        level: 'info',
        title: 'No milk collected today',
        description: 'Record today’s morning and evening collections to keep the ledger current.',
        to: '/collections',
      })
    }

    if (toNumber(data.outstanding.payables) > 0) {
      list.push({
        id: 'payables-outstanding',
        level: 'info',
        title: 'Farmer payables outstanding',
        description: `${data.outstanding.payables} pending settlement across active farmers.`,
        to: '/farmers',
      })
    }

    return list
  }, [data])

  const markAllRead = React.useCallback(() => {
    prefsStore.set((p) => ({
      ...p,
      tableState: { ...p.tableState, [READ_KEY]: notifications.map((n) => n.id) },
    }))
  }, [notifications])

  const unread = notifications.filter((n) => !readIds.has(n.id))

  return { notifications, unread, unreadCount: unread.length, markAllRead, isLoading, isError, refetch }
}
