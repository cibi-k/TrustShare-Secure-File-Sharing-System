# TrustShare – UI Design System (`Classic Editorial × Green Liquid Glass Morphism`)

## 1. Aesthetic Direction & Typography
TrustShare pairs classic editorial hierarchy with restrained frosted and smoked green liquid glass surfaces designed for high-trust file custody and auditability.

- **Display Serif:** `Newsreader` (`font-serif`) — page headings (`EditorialHeading`), landing hero display, dialog headers, KPI figures.
- **Body Sans-Serif:** `Plus Jakarta Sans` + `Inter` (`font-sans`) — controls, navigation, forms, dense data tables.
- **Monospace Metadata:** `JetBrains Mono` (`font-mono`) — SHA-256 digests, audit event codes, file sizes, timestamps.

---

## 2. Official Color System

| Token | Hex Value | Usage |
| :--- | :--- | :--- |
| Primary Forest Green | `#166534` | Brand forest accents, hover states, active badges |
| Action Green | `#15803D` | Primary actions, active pill border, focus outlines (`:focus-visible`) |
| Deep Forest Green | `#0B2418` | Smoked glass custody card, vault quota card, footer surface |
| Dark Charcoal | `#101722` | Primary editorial headline and table ink |
| Dark Navy | `#172235` | Input labels and structural subtitles |
| Slate | `#344256` | Secondary metadata copy and inactive nav labels |
| Soft White Canvas | `#F7F8FA` | Balanced editorial workspace background (`editorial-backdrop`) |
| Light Mint | `#DCFCE7` | Frosted active liquid pill fill, green badges, focus halo |
| Neutral Grey | `#E5E7EB` | Hairline dividers and light input borders |

---

## 3. Core Components & Interaction Patterns

- **Glass Surfaces ([index.css](../frontend/src/index.css)):** `.glass-panel` (light frosted translucency + top specular highlight), `.glass-smoked` (deep green smoked glass card), and `.glass-header` (frosted sticky header).
- **Shared-Element Liquid Pill Navigation ([Sidebar.jsx](../frontend/src/components/layout/Sidebar.jsx)):** Tracks active button bounds inside `Workspace` and `Governance & Security` groups, smoothly animating `.liquid-pill-indicator` between routes across both desktop and mobile drawer views.
- **Native Top-Layer `<dialog>` ([Modal.jsx](../frontend/src/components/ui/Modal.jsx)):** Uses `showModal()`, `closedby="any"` + outside pointer light-dismiss fallback, `overscroll-behavior: contain`, `Esc` dismissal, and native focus return.
- **Split-Confirm Destructive Actions ([SplitConfirmButton.jsx](../frontend/src/components/ui/SplitConfirmButton.jsx)):** Replaces blocking `window.confirm()` dialogs on file trash/purge, folder deletion, and drawer actions without shifting controls under the cursor.
- **Semantic Skeletons ([SkeletonCard.jsx](../frontend/src/components/ui/SkeletonCard.jsx)) & Accessible Toasts ([App.jsx](../frontend/src/App.jsx)):** Reserve layout dimensions via `.skeleton[aria-busy="true"]` and announce transient results cleanly in an `aria-live="polite"` toast region.
- **Motion & Accessibility:** Honors `@media (prefers-reduced-motion: reduce)` across magnetic buttons ([Button.jsx](../frontend/src/components/ui/Button.jsx)), view transitions (`document.startViewTransition`), skeleton shimmers, and pill glides.
