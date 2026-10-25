import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

export function Pagination({
  page,
  pageSize,
  total,
  pages,
  onPageChange,
  onPageSizeChange,
  className,
}: {
  page: number
  pageSize: number
  total: number
  pages: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  className?: string
}) {
  const { language, t } = useLanguage()
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)
  const canPrev = page > 1
  const canNext = page < pages

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row',
        className,
      )}
    >
      <div className="flex items-center gap-4">
        <p className="text-[0.8125rem] text-muted-foreground">
          <span className="tnum font-medium text-foreground">{start.toLocaleString()}</span>–
          <span className="tnum font-medium text-foreground">{end.toLocaleString()}</span> of{' '}
          <span className="tnum font-medium text-foreground">{total.toLocaleString()}</span>
        </p>
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-[0.8125rem] text-muted-foreground">{t('Rows')}</span>
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger className="h-8 w-[4.5rem]" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 25, 50, 100].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <p className="mr-2 text-[0.8125rem] text-muted-foreground">
          {language === 'ne' ? (
            <>
              पृष्ठ <span className="tnum font-medium text-foreground">{page}</span> /{' '}
              <span className="tnum font-medium text-foreground">{Math.max(pages, 1)}</span>
            </>
          ) : (
            <>
              Page <span className="tnum font-medium text-foreground">{page}</span> of{' '}
              <span className="tnum font-medium text-foreground">{Math.max(pages, 1)}</span>
            </>
          )}
        </p>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPageChange(1)}
          disabled={!canPrev}
          aria-label="First page"
        >
          <ChevronsLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPageChange(page - 1)}
          disabled={!canPrev}
          aria-label="Previous page"
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPageChange(page + 1)}
          disabled={!canNext}
          aria-label="Next page"
        >
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onPageChange(pages)}
          disabled={!canNext}
          aria-label="Last page"
        >
          <ChevronsRight />
        </Button>
      </div>
    </div>
  )
}
