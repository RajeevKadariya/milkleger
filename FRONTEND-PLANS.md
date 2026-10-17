Implement MilkLedger using a modern industrial ERP design system.

Visual direction:
- Warm ivory workspace (#F6F5F0)
- Forest-charcoal sidebar (#202A26)
- Muted green primary accent (#47785D)
- White cards with subtle neutral borders
- Amber warnings and restrained red error states
- Inter or Geist Sans typography
- Lucide icons
- 8–12 px border radii and minimal shadows

Layout:
- Fixed-width collapsible sidebar on desktop
- Compact top navigation with date, search, and user menu
- Responsive main content area
- Dashboard with KPI cards, milk balance, financial summaries, and recent transactions
- Data-dense but legible tables with search, sorting, filters, pagination, and row actions

Interaction:
- Prioritize keyboard-accessible, low-friction data entry
- Support inline validation, loading states, empty states, confirmation dialogs, and useful error messages
- Use real API data, not mock values, once backend integration is available
- Make every visible button functional
- Use reusable components and consistent spacing tokens
- Ensure accessible contrast and responsive layouts

Avoid:
- Excessive gradients, glassmorphism, oversized headings, giant empty cards, unnecessary animations, and generic SaaS landing-page styling
- Decorative charts that do not help with operational decisions

Build the design system and application shell first. Then implement the collection, sales, payments, inventory, and production workflows using shared components.



### Frontend productivity and polish requirements

Extend the MilkLedger frontend with the following features:

1. Global command palette activated by Ctrl+K, supporting navigation, entity search, and common actions.
2. Keyboard-first quick-entry forms for milk collection, sales, payments, and expenses.
3. Reusable advanced data tables with sorting, filtering, pagination, column visibility, and persistent filter state.
4. Slide-over detail panels for customers, farmers, products, and transactions.
5. A notification center with actionable alerts and unread states.
6. Light and dark themes with persisted user preferences.
7. Compact and comfortable density modes for tables and forms.
8. Toast notifications, skeleton loaders, useful empty states, and clear error handling.
9. Breadcrumbs, consistent navigation, and preserved page state.
10. Accessible confirmation dialogs and safe transaction-reversal workflows.
11. Responsive layouts optimized for desktop while retaining essential mobile functionality.
12. A reusable design system with consistent typography, spacing, colors, icons, and component variants.

Implementation constraints:
- Use reusable components instead of duplicating UI logic.
- Connect every feature to real application state and backend APIs where appropriate.
- Persist preferences appropriately.
- Ensure keyboard shortcuts do not interfere with typing inside inputs.
- Handle loading, errors, permissions, and empty data explicitly.
- Do not implement fake controls or decorative functionality.
- Add component and end-to-end tests for important interactions.

Prioritize quick data entry, legibility, and operational efficiency over animations and decorative effects.
