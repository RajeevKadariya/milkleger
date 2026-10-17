import { useUI } from '@/app/ui-context'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ExpenseForm } from '@/features/expenses/expense-form'
import { StockAdjustmentForm } from '@/features/inventory/stock-adjustment-form'
import { MilkCollectionForm } from '@/features/milk/milk-form'
import { PaymentForm } from '@/features/payments/payment-form'
import { BatchForm } from '@/features/production/batch-form'
import { SaleForm } from '@/features/sales/sale-form'
import { useAuth } from '@/lib/auth/auth-context'

export function QuickEntryHost() {
  const { quickEntry, quickEntryProductId, closeQuickEntry } = useUI()
  const { isAdmin } = useAuth()

  return (
    <>
      <Dialog open={quickEntry === 'milk'} onOpenChange={(open) => !open && closeQuickEntry()}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New milk collection</DialogTitle>
            <DialogDescription>
              Record a farmer’s delivery. Amount is computed from quantity × rate.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <MilkCollectionForm onDone={closeQuickEntry} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quickEntry === 'sale'} onOpenChange={(open) => !open && closeQuickEntry()}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>New sale invoice</DialogTitle>
            <DialogDescription>
              Add products as line items. Stock and totals are validated by the server on save.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <SaleForm onDone={closeQuickEntry} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quickEntry === 'payment'} onOpenChange={(open) => !open && closeQuickEntry()}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Record customer payment</DialogTitle>
            <DialogDescription>
              Optionally allocate the receipt to one of the customer’s unpaid invoices.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <PaymentForm onDone={closeQuickEntry} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quickEntry === 'expense'} onOpenChange={(open) => !open && closeQuickEntry()}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Record expense</DialogTitle>
            <DialogDescription>
              Log an operating cost against a category. Reversing it later keeps the original entry.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <ExpenseForm onDone={closeQuickEntry} canManageCategories={isAdmin} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quickEntry === 'batch'} onOpenChange={(open) => !open && closeQuickEntry()}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>New production batch</DialogTitle>
            <DialogDescription>
              Record what was consumed and produced. Completing the batch moves stock; the server
              re-prices inputs at the actual average cost.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <BatchForm onDone={closeQuickEntry} />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={quickEntry === 'adjustment'}
        onOpenChange={(open) => !open && closeQuickEntry()}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Adjust stock</DialogTitle>
            <DialogDescription>
              Record a stock movement for one product. Every adjustment is stored on the ledger with
              its reason and running balance.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            <StockAdjustmentForm onDone={closeQuickEntry} productId={quickEntryProductId} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
