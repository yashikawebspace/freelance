# FreelanceOS UI guide (MUI v9)

The UI is built only with **MUI v9 + Emotion**. It uses no Tailwind classes, no `sonner`, no `recharts` and no `lucide-react`.

## Foundations
- **Theme:** `client/src/theme.ts` is a CSS-variables theme.
  - Light is the default; dark is a toggle in the top bar.
  - Colours always come from the theme:
    - `sx={{ color: 'text.secondary' }}`, `bgcolor: 'background.default'`, `borderColor: 'divider'`;
    - or `sx={(t) => ({ bgcolor: \`rgba(${t.vars.palette.success.mainChannel} / 0.12)\` })}`.
  - Never hard-code hex colours. The one exception is the invoice paper, which is always white.
- **Palette roles:**
  - `primary` (emerald-teal) is for main actions and money.
  - `secondary` (iris) is for AI features.
  - `success` / `warning` / `error` / `info` are for states.
- **Type:** Plus Jakarta Sans.
  - Page title: `h4` (via `PageHeader`). Card titles: `h6`. Body: `body2`. Hints: `caption`.
  - Every number gets `className="tnum"`.
- **Spacing:** 8px grid. Page sections use `spacing={3}` (24px) and card grids `spacing={2.5}`. Cards have 20px padding.
- **Layout:** use `Grid` with the `size={{ xs: 12, md: 6 }}` prop (no `item`/`xs` props), plus `Stack` and `Box`.
- **Icons:** `@mui/icons-material/<Name>Rounded`, imported by default path, e.g. `import AddRounded from '@mui/icons-material/AddRounded'`.
- **v9 APIs only:** use `slotProps` (`slotProps={{ input: {...}, htmlInput: {...} }}`), not removed props such as `InputProps` or `PaperProps`. Use `Button loading={...}` for pending states.

## Kit (`client/src/components/kit/`)
| Import | Use |
|---|---|
| `PageHeader` (layout.tsx) | Title, subtitle and actions at the top of every page |
| `SectionCard` | A card with a header; pass `noPadding` for tables and grids |
| `StatCard` | KPI tile: icon, label, big number, hint; pick a `color` |
| `EmptyState`, `LoadMore`, `ExternalLink` (http(s) only, noopener), `KeyValue` | — |
| `StatusChip status="PAID"` / `FitChip score={92}` (status.tsx) | Every enum status, coloured consistently |
| `FormDialog` / `ConfirmDialog` (dialogs.tsx) | All forms and destructive confirmations; fullscreen on mobile |
| `toast.success / error / info / warning` (toast.tsx) | Feedback after mutations |
| `PageSkeleton`, `SkeletonStatRow`, `SkeletonList`, `SkeletonTable`, `FullScreenLoader`, `ErrorBoundary` (feedback.tsx) | Loading and error states shaped like the real content |

**Data:**
- **Tables:** use `@mui/x-data-grid` (`DataGrid`, MIT) for real tables (bids, invoices, expenses). Use MUI `Table` for small static tables.
- **Charts:** use `@mui/x-charts` (`BarChart`, `LineChart`, `PieChart`).
- **Forms:** validate with the shared zod schema through `lib/forms.ts` (`validate`, `serverFieldErrors`, `majorToMinor`). Show errors via `TextField error helperText`.

## Routes & deep links
| Path | Deep links |
|---|---|
| `/` Overview | – |
| `/radar` | `?job=<id>`, `?add=1` |
| `/bids` | – |
| `/clients` | `?contract=<id>`, `?new=1`, `?sow=1` |
| `/invoices` | `?invoice=<id>`, `?new=PROFORMA\|FINAL_EXPORT_INVOICE&contract=<id>&milestone=<id>` |
| `/finance` | `?addExpense=1\|connects` |
| `/portfolio` | `?new=1` |
| `/settings` | `?tab=business\|rules\|security\|integrations` |

## Behaviour rules
- **Every feature must keep working:**
  - all mutations and optimistic updates;
  - infinite lists (`LoadMore`) and filters;
  - deep links and prefetch;
  - real-time cache updates;
  - the virtualized Radar feed;
  - print.
- **Destructive actions** (void, delete, disable 2FA) always go through `ConfirmDialog`.
- **Responsive at 390px width:** master/detail layouts stack, wide tables scroll inside their card, and nothing scrolls horizontally at page level.
