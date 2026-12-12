# Saffron Table POS

Restaurant point of sale web app for dine-in, takeaway and delivery.
Built with Next.js 15 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Lucide icons and Zustand.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional, only needed for the Laravel API
npm run dev
```

Open http://localhost:3000. Without `NEXT_PUBLIC_API_URL` the app uses the sample data in `src/data`.

## Folder structure

```
src/
  app/(app)/<module>/page.tsx   one route per screen, wrapped by the app shell
  components/ui/                shadcn/ui components
  components/layout/            sidebar, top bar, search, shift, notifications
  components/common/            shared pieces (page header, confirm dialog, logo)
  config/navigation.ts          sidebar items, shortcuts, build phase per screen
  data/                         sample data only (replace with API data)
  services/                     API layer; falls back to sample data
  features/<module>/            screen components for each module
  store/                        Zustand stores: ui, session, pos, menu, settings, backoffice
  hooks/  lib/  types/
```

## Keyboard shortcuts

| Keys | Action |
|---|---|
| Ctrl+K or / | Open search |
| Ctrl+B | Collapse or expand sidebar |
| Alt+1 to Alt+5 | Dashboard, POS, Tables, Kitchen, Orders |
| ? | Show all shortcuts |
| F2 | POS: search the menu (Enter adds the first result) |
| F4 | POS: send new items to the kitchen (KOT) |
| F8 / F9 | POS: hold order / proceed to payment |
| Ctrl+S / Ctrl+P | POS: save order / print bill |

## Billing rules

- GST is set per item through a tax class (`src/data/menu.ts`), not one rate for all. Most food is 5%; MRP items carry GST inside the price.
- Discount is applied before tax. Service charge (dine-in, off by default), packing and delivery charges are taxed at 5%.
- CGST and SGST are each rounded to paise, and the total is rounded to the nearest rupee.
- Sample tax rates must be confirmed by the restaurant. Change them in Settings > Taxes and charges.
- Orders and payments are saved in the browser for the current day and reset on a new day.

## Live sync between tabs

Open the POS in one tab and the Kitchen Display in another. A KOT sent from the POS appears on
the kitchen screen right away (with a sound alert), and kitchen status changes show on the
Tables screen. This uses browser storage events, so it works only within one browser. Real
multi-device sync needs the Laravel API (for example with broadcasting).

## Build phases

1. Project setup, design tokens and app shell (done)
2. POS billing screen, payment checkout and payments page (done)
3. Dashboard, table management and kitchen display (done)
4. Orders, menu, inventory, customers, staff, reports and settings (done)

## Saved data

Everything is saved in this browser (localStorage) under these keys, so the app works without a backend:
`pos-data` (orders, KOTs, payments, tables), `pos-menu`, `pos-settings`, `pos-backoffice` (inventory,
customers, staff), `pos-session` and `pos-ui`. Settings > Sample data can reset each part.
