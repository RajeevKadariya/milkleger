import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useLanguage } from '@/lib/i18n'

export function NotFoundPage() {
  const { t } = useLanguage()
  return (
    <div className="mx-auto max-w-lg py-16">
      <Card>
        <EmptyState
          icon={Compass}
          title="Page not found"
          description="The page you were looking for doesn’t exist or has moved."
          action={
            <Button asChild variant="secondary">
              <Link to="/">{t('Back to dashboard')}</Link>
            </Button>
          }
        />
      </Card>
    </div>
  )
}
