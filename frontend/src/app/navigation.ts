import {
  ArrowLeftRight,
  Banknote,
  Boxes,
  ClipboardList,
  Factory,
  LayoutDashboard,
  Milk,
  Receipt,
  ScrollText,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  UserCog,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  /** Only admins may see / use this route. */
  adminOnly?: boolean
  /** Group heading in the sidebar. */
  group: string
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard, group: 'Overview' },
  { label: 'Collections', path: '/collections', icon: Milk, group: 'Operations' },
  { label: 'Deliveries', path: '/deliveries', icon: Truck, group: 'Operations' },
  { label: 'Production', path: '/production', icon: Factory, group: 'Operations' },
  { label: 'Inventory', path: '/inventory', icon: Boxes, group: 'Operations' },
  { label: 'Sales', path: '/sales', icon: ShoppingCart, group: 'Commerce' },
  { label: 'Payments', path: '/payments', icon: Banknote, group: 'Commerce' },
  { label: 'Expenses', path: '/expenses', icon: Receipt, group: 'Commerce' },
  { label: 'Customers', path: '/customers', icon: Users, group: 'Directory' },
  { label: 'Farmers', path: '/farmers', icon: ArrowLeftRight, group: 'Directory' },
  { label: 'Products', path: '/products', icon: ClipboardList, group: 'Directory' },
  { label: 'Reports', path: '/reports', icon: ScrollText, group: 'Insight' },
  { label: 'Audit log', path: '/audit', icon: ScrollText, group: 'Insight', adminOnly: true },
  { label: 'Settings', path: '/settings', icon: Settings, group: 'Administration' },
  { label: 'Users', path: '/users', icon: UserCog, group: 'Administration', adminOnly: true },
]

export const NAV_GROUPS = ['Overview', 'Operations', 'Commerce', 'Directory', 'Insight', 'Administration']

/** Path → human label, used by breadcrumbs and the command palette. */
export const ROUTE_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/collections': 'Collections',
  '/deliveries': 'Deliveries',
  '/production': 'Production',
  '/inventory': 'Inventory',
  '/sales': 'Sales',
  '/payments': 'Payments',
  '/expenses': 'Expenses',
  '/customers': 'Customers',
  '/farmers': 'Farmers',
  '/products': 'Products',
  '/reports': 'Reports',
  '/audit': 'Audit log',
  '/settings': 'Settings',
  '/users': 'Users',
}

export function labelForPath(path: string): string {
  const clean = path.split('?')[0]
  if (ROUTE_LABELS[clean]) return ROUTE_LABELS[clean]
  const segment = clean.split('/').filter(Boolean).pop() ?? ''
  return segment ? segment.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'Dashboard'
}
