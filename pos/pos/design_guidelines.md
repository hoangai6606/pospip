# POS Web Application Design Guidelines

## Design Approach: Material Design System (Utility-Focused)

**Rationale:** POS systems demand efficiency, speed, and clarity. Material Design provides robust component patterns optimized for touch interactions and information density - critical for retail environments.

**Key Principles:**
- Speed over aesthetics - every interaction optimized for transaction velocity
- Touch-first design with generous tap targets
- Clear visual hierarchy for rapid scanning
- Zero distractions - no animations or decorative elements

---

## Typography

**Font Family:** Inter or Roboto via Google Fonts CDN

**Hierarchy:**
- Display Numbers (prices, totals): 32-48px, Bold (font-bold)
- Product Names: 16-18px, Medium (font-medium)
- Labels/Categories: 14px, Regular (font-normal)
- Metadata (SKU, stock): 12-13px, Regular, reduced opacity (text-gray-600)

**Treatment:** High contrast for instant readability. No decorative fonts.

---

## Layout System

**Spacing Primitives:** Tailwind units: **2, 4, 6, 8, 12** (p-2, p-4, gap-6, m-8, p-12)

**Grid Structure:**
- Desktop: 3-column layout (Product Grid | Cart Summary | Quick Actions)
- Product Grid: 4-5 columns of product cards
- Tablet: 2-column (Products span 70% | Cart 30%)
- Mobile: Single column with sticky cart summary

**Containers:**
- Full-width application (w-full h-screen)
- No max-width constraints - utilize full screen real estate
- Fixed header with navigation and search (h-16)

---

## Component Library

### Core Components

**Product Card:**
- Large square card (160-200px) with prominent product image
- Product name (truncate to 2 lines)
- Price in bold, large text
- Stock indicator badge
- Entire card is clickable with subtle hover lift (shadow increase only)

**Shopping Cart:**
- Sticky sidebar (desktop) or bottom sheet (mobile)
- Line items with: thumbnail, name, quantity controls, price
- Large increment/decrement buttons (min 44px touch target)
- Subtotal, tax, total in progressive text sizes
- Primary checkout button (full-width, large - h-14)

**Product Search/Scan:**
- Prominent search bar in header (min h-12)
- Barcode icon indicator
- Autofocus on load for quick scanning
- Live search results dropdown

**Checkout Modal:**
- Full-screen overlay (mobile) or centered modal (desktop)
- Payment method selection (large radio cards)
- Numeric keypad for cash payment entry
- Receipt preview before confirmation

**Transaction History:**
- Table layout with alternating row backgrounds
- Columns: Order ID, Date/Time, Items Count, Total, Status, Actions
- Click row to expand receipt details

**Inventory Display:**
- Compact table with product, SKU, stock level, status badge
- Color-coded stock alerts (low stock warning states)

### Navigation

**Top Bar:**
- Logo/business name (left)
- Search/scan input (center, emphasized)
- Quick actions: History, Settings (right)
- Active cart indicator with item count badge

**Category Tabs:**
- Horizontal scrollable tabs below header
- Large touch targets (h-12)
- Active state with bottom border indicator

---

## Touch Optimization

- Minimum touch target: 44x44px for all interactive elements
- Generous padding within cards and buttons (p-4 minimum)
- Clear spacing between adjacent clickable elements (gap-4 minimum)
- Immediate visual feedback on tap (no animations, instant state change)

---

## Form Elements

**Number Inputs:** 
- Large increment/decrement buttons flanking value
- Direct numeric input for keyboard users
- Currency prefix for money fields

**Payment Selection:**
- Large card-style radio buttons (h-20)
- Icons for each payment method
- Clear selected state with border and background change

---

## Images

**Product Images:**
- Square format (1:1 aspect ratio)
- Centered within cards with object-cover
- Fallback placeholder for missing images

**No hero images** - This is a utility application, not a marketing site. Focus entirely on functional interface.

---

## Responsive Behavior

**Desktop (lg+):** 3-column layout with persistent cart sidebar
**Tablet (md):** 2-column with collapsible cart
**Mobile (base):** Stacked layout, floating cart button that opens bottom sheet

**Critical:** All touch targets scale appropriately - larger on mobile (min 48px)

---

## Performance Priorities

- Instant product search/filter response
- Optimistic UI updates (cart changes appear immediately)
- Minimal DOM manipulation - fast list rendering
- Keyboard shortcuts for power users (Enter to checkout, ESC to clear)

This POS system prioritizes transaction efficiency above all else. Every design decision serves the goal of completing sales quickly and accurately.