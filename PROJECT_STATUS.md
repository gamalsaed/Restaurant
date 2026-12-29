# Project Status: Admin Orders Management

Handoff for a new Claude Code session. Written 2026-12-29, updated after TASK 08.

**Where things stand:** TASKS 01–08 are complete and validated, but nothing is committed. TASK 09 is next and has not started. The full TASK 09–14 list is **not recorded in the repo or in past sessions**, so get it from the user (see section 4).

---

## 1. Project overview

A bilingual (Arabic/English) restaurant app: customer site, admin area, and an API shared with a mobile app.

### Installed versions

| Area | Packages |
| --- | --- |
| Runtime | Node 22.23.5, TypeScript 5.9.3 |
| Framework | next 16.5.3 (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), react / react-dom 19.3.1 |
| Data | prisma, @prisma/client, @prisma/adapter-pg 7.10.1, pg 8.23.1 (PostgreSQL), zod 4.6.7 |
| Auth | better-auth 1.7.31 |
| Client state | @tanstack/react-query 5.108.9, @tanstack/react-table 9.3.8, nuqs 2.10.3 |
| i18n | next-intl 4.17.4 |
| UI | tailwindcss 4.3.3, shadcn 4.24.1, @base-ui/react 1.10.0, lucide-react 1.95.0, class-variance-authority 0.7.1, sonner 2.0.8, next-themes 0.4.6 |
| Forms | react-hook-form 7.94.0, @hookform/resolvers 7.0.26 |
| Other | resend 6.51.0, maplibre-gl 6.23.1, react-map-gl 8.2.0, terra-draw 1.42.0, @turf/turf 7.5.1 |
| Lint | eslint 10.17.0, eslint-config-next 16.5.3 |

TanStack Table is **v9** (`useTable` / `tableFeatures`), so v8 examples do not apply.

### Layers

```
Server Component / Server Action / API route   -> checks the user, validates input
        -> service (server-only)               -> the only layer that uses Prisma
Client Component -> TanStack Query hook -> client service -> API route
```

### Folders

```
src/app/[locale]/(admin)/        admin area: layout, header, sidebar, _services/admin.service.ts
src/app/[locale]/(admin)/admin/  overview page, orders/
src/app/api/                     address, admin, auth, check-email, notifications
src/features/                    admin-orders, notifications (code used by more than one entry point)
src/shared/                      _services, _schemas, _types, _utils, components, providers
src/components/ui/               shadcn components
src/lib/                         auth, api-auth, api-error, permissions
messages/                        ar.json, en.json
prisma/                          schema and migrations
tests/                           node --test files, setup.mjs, helpers.mjs
```

Conventions are in `AGENTS.md`: kebab-case files, `_components/_types/_schemas/_hooks/_actions/_services/_utils`, endings such as `.service.ts` and `.utils.ts`, few comments, no new folder types.

### Commands

- `npm test` runs `node --test "tests/*.test.mjs"` against an isolated in-memory PGlite database. It never touches the real one.
- `npx tsc --noEmit`, `npx eslint src tests`, `npx next build`.
- Do not run `tsc` during `next build`: it can report a false error in `.next/types/validator.ts`.

---

## 2. Completed tasks

"Tests" is the full suite result when that task finished. Paths starting with `_` are inside the feature or page folder named in the task.

### Final validation (all eight tasks together)

| Check | Result | When |
| --- | --- | --- |
| `npm test` | 156/156 pass | End of TASK 08 |
| `npx tsc --noEmit` | No errors | End of TASK 08 |
| `npx eslint src tests` | 0 errors, 1 older warning (unused `buttonVariants` in the customer `checkout-form.tsx`) | End of TASK 08 |
| `npx next build` | Pass | End of TASK 08, after the last source change |
| Chrome, real app with a temporary in-memory database | 32/32 table checks (ar/en, 320–1920 px) | End of TASK 07 |
| Same setup, toolbar and paging | 37/37 checks (ar/en, 320–1920 px) | End of TASK 08 |

### TASK 01: Admin Orders Listing API — complete

- **Objective:** a read-only, admin-only orders list with filters, sorting and pagination.
- **Files:** `src/app/api/admin/orders/route.ts`; in `src/features/admin-orders/`: `_schemas/admin-orders.schema.ts`, `_types/admin-orders.types.ts`, `_services/admin-orders.service.ts`; `requireAdmin` added to `src/lib/api-auth.ts`; `tests/admin-orders.test.mjs`.
- **Contract:** `GET /api/admin/orders`

| Param | Values | Default |
| --- | --- | --- |
| `page` | 1 and up | 1 |
| `limit` | 1–100 | 10 |
| `search` | up to 100 characters: name, phone or `#number` | none |
| `status` | an `OrderStatus` | none |
| `driverId` | driver id or `unassigned` | none |
| `date` | `YYYY-MM-DD` in the restaurant's timezone | none |
| `sortBy` | `createdAt`, `number`, `total` | `createdAt` |
| `sort` | `asc`, `desc` | `desc` |

```ts
{ success: true, data: AdminOrderListItem[],
  pagination: { page, limit, total, totalPages, hasNextPage, hasPreviousPage } }

// AdminOrderListItem
{ id, number, customerName, customerPhone, total /* string "164.00" */, paymentMethod,
  paymentStatus, deliveryAddress /* or null */, driver /* { id, number, name } or null */,
  status, createdAt /* ISO UTC */ }
```

- Errors are `{ error, fields? }` with 400, 401 or 403. Responses are `Cache-Control: private, no-store`.
- `driver` is the latest delivery attempt's driver, unless that attempt was cancelled.
- **Tests:** 77/77.

### TASK 02: Delivery Options API — complete

- **Objective:** driver options for the orders filter.
- **Files:** `src/app/api/admin/delivery-options/route.ts`, `_services/delivery-options.service.ts`, `tests/admin-delivery-options.test.mjs`.
- **Contract:** `GET /api/admin/delivery-options` returns `{ success: true, data: AdminOrderDriver[] }`, ordered by driver number. It includes busy drivers, and former drivers who have past deliveries.
- **Follow-up fix:** the role must match `driver` exactly. A `contains` match also accepted `non_driver`; a regression test covers it.
- **Tests:** 89/89 (88 plus the regression test).

### TASK 03: Generic DataTable — complete

- **Objective:** a typed table that any admin page can reuse.
- **Files:** `src/shared/components/data-table/{data-table,data-table-message,data-table-pagination}.tsx`, `src/shared/_types/data-table.types.ts`, `DataTable` messages, `tests/data-table.test.mjs`.
- **Tests:** 96/96, plus 32/32 Chrome checks.

### TASK 04: Client data layer — complete

- **Objective:** typed query hooks that both the Table and Board views can use.
- **Files in `src/features/admin-orders/`:**
  - `_hooks/use-admin-orders.ts`: `useAdminOrders({ userId, filters })`, `adminOrdersOptions`
  - `_hooks/use-delivery-options.ts`: `useDeliveryOptions(userId)`, `deliveryOptionsOptions`
  - `_services/admin-orders-client.service.ts`: `fetchAdminOrders`, `fetchDeliveryOptions` (HTTP status is in `error.cause`)
  - `_utils/admin-orders-query.utils.ts`: `adminOrdersKeys`, `serializeAdminOrdersQuery`, `isSameListExceptPage`, `shouldRetry`, `hideDataOnAccessError`
- **Test file:** `tests/admin-orders-client.test.mjs`. **Tests:** 110/110.

### TASK 05: URL state with nuqs — complete

- **Objective:** filters, sorting and paging in the URL; search text kept out of it.
- **Files:** `_hooks/use-orders-filters.ts` and `_utils/orders-filters.utils.ts` in `src/features/admin-orders/`; `NuqsAdapter` in `src/shared/providers/providers.tsx`; `tests/orders-filters.test.mjs`.
- **`useOrdersFilters()`** (call it once per page) returns `filters`, `searchInput`, `setSearchInput`, `setStatus`, `setDriverId`, `setDate`, `setPage`, `setLimit`, `sorting`, `setSorting`, `hasActiveFilters`, `clearFilters`, `resetAll`.
- **Tests:** 126/126, plus 22/22 Chrome checks in a throwaway Next.js app.

### TASK 06: Page shell and filters UI — complete

- **Objective:** `/admin/orders` with a guarded page, heading and four filters.
- **Files:** `src/app/[locale]/(admin)/_services/admin.service.ts` (`getAdmin`); in `src/app/[locale]/(admin)/admin/orders/`: `page.tsx`, `_components/{orders-management,orders-filters,orders-date-filter,orders-driver-filter}.tsx`, `_types/orders-filters.types.ts`, `_utils/orders-filters.utils.ts` (`getToday`, `hasSameName`); optional `icon` prop on `SelectTrigger` in `src/components/ui/select.tsx`; `tests/orders-filters-ui.test.mjs`.
- **Tests:** 135/135, plus a Chrome run of the real app with an in-memory database.

### TASK 07: Orders table and data binding — complete

- **Objective:** show real orders in the DataTable, connected to the filters, sorting and paging.
- **Files in `admin/orders/`:** `_components/{orders-table,orders-columns,order-status-badge}.tsx`, `_types/orders-table.types.ts`, `_utils/orders-table.utils.ts` (`movePagination`).
- **Other files:** `src/features/admin-orders/_services/restaurant-settings.service.ts` (`getRestaurantSettings` returns `{ timeZone, currency }`, falling back to Africa/Cairo and EGP), `tests/orders-table.test.mjs`.
- **Columns:** number, customer, phone, total, payment, address, driver, status, created, actions. Number, total and created are sortable.
- **View button:** disabled on every row until `onViewOrder` is passed to `OrdersTable`. Order Details is TASK 09/10.
- **Tests:** 147/147, plus the checks in the table above.

### TASK 08: Page integration and toolbar — complete

- **Objective:** a toolbar between the filters and the table, with the title, the count of all matching orders and a newest/oldest dropdown.
- **Files in `admin/orders/`:** `_components/orders-toolbar.tsx`, `_types/orders-toolbar.types.ts`, `_utils/orders-toolbar.utils.ts` (`dateSortings`, `getDateSorting`). Also `Admin.Orders.Toolbar` messages and `tests/orders-toolbar.test.mjs`. `orders-management.tsx` renders the toolbar.
- **Count:** `orders.data?.pagination.total`, with no request of its own. A skeleton shows while loading, and no count shows when there is no data after an error.
- **Sorting:** uses `sorting` and `setSorting` from `useOrdersFilters`, the same as the table headers. When a header sorts by total or number, the dropdown has no selected option and its label names the real sorting, such as "Total: highest first".
- **Tests:** 156/156 (9 new), plus the checks in the table above.

---

## 3. Current architecture

### Better Auth

- Server: `src/lib/auth.ts`. Prisma adapter, email and password, plugins `username()`, `admin({ roles })`, `bearer({ requireSignature: true })`. Hooks refuse archived accounts.
- Client: `src/lib/auth-clinet.ts`. The file name really is spelled that way. Keep its plugins matching the server.
- Web cookies and the mobile `Authorization: Bearer` token both work.

### Roles

- `user` (customer), `driver`, `admin`, defined in `src/lib/permissions.ts`. An account can hold several, stored like `"user,admin"`, so match a role exactly and never by substring.
- `src/lib/api-auth.ts`: `requireUser`, `requireCustomer`, `requireAdmin`. Each re-reads the user on every request and rejects banned or archived accounts.
- `getAdmin` does the same job for admin pages. It sends guests to `/sign-in`, expired sessions to `/session-expired` and others to `/not-allowed`, and returns only the id.

**What is guarded today:** `/admin/orders` and both admin APIs. The `/admin` overview page and the admin layout are not guarded (see section 5).

### Admin API

Thin routes: `await connection()`, then `requireAdmin`, Zod validation, service, response. Without `connection()` the build logs false errors. Expected service failures throw `ServiceError`; `handleApiError` in `src/lib/api-error.ts` turns errors into responses.

### TanStack Query

- One provider, `src/shared/providers/query-provider.tsx`: global `staleTime` 60 s, new client per server request.
- Provider order: Direction > NextIntl > Query > Nuqs > Cart.
- Keys: `["admin", userId, "orders", "list", filters]` and `["admin", userId, "delivery-options"]`.
- Orders: stale after 10 s, kept 5 min, refetched on focus. Delivery options: 5 min and 10 min.
- Up to 2 retries, only for network and 5xx errors. A 401 or 403 clears everything under `["admin", userId]`.
- Old rows stay visible only when just the page number changes. `placeholderData` must stay an inline function.

### nuqs URL state

- Parsers come from the TASK 01 Zod schema, so the URL and API share one set of rules.
- Changing a filter, sort or limit resets the page to 1 in the same update.
- Search is local state with a 400 ms debounce. It is never put in the URL, `localStorage` or `sessionStorage`.

### DataTable

- Paging and sorting are done by the server (`manualSorting`). Sorting is opt-in per column with `enableSorting: true`.
- `onPageChange(page)` is 1-based. Pass `isError` as a flag, never the raw error.
- `data` and `columns` must keep stable references.

### Orders feature

`page.tsx` (guard and settings) renders `orders-management.tsx`, which calls `useOrdersFilters` once and passes state to `orders-filters.tsx`, `orders-toolbar.tsx` and `orders-table.tsx`. Reusable logic is in `src/features/admin-orders/`; how this page looks is in `admin/orders/`.

### Notifications (shared, already committed)

- `src/features/notifications/`, `src/shared/_services/notification.service.ts`, `/api/notifications` (customers only).
- Used by the customer and admin headers. Uses polling, not realtime. Key: `["notifications", audience, userId]`.
- There is no admin notifications API yet. The admin feed URL is `null` and its query is skipped.
- `variant` only changes the look. It never decides who may see data.

### i18n and direction

- Locales: `ar` (default, RTL, Cairo font) and `en` (LTR, Inter font). The root layout sets `dir`.
- Use logical CSS classes. Use `dir="ltr"` for phones, order numbers and times. Set `numberingSystem` explicitly.
- Status texts are in the top-level `OrderStatus` namespace. Page texts are in `Admin.Orders`, `Admin.Orders.Filters`, `Admin.Orders.Toolbar` and `Admin.Orders.Table`. Update `ar.json` and `en.json` together.

### Known limitations

- The Created column shows only the time; the full date is on hover and for screen readers.
- The table scrolls sideways slightly at 1280 px and more below that.
- Sign-out does not clear the query cache. Keys include the user id, so data does not mix between users. The admin area has no sign-out button.
- Search text can survive leaving and returning to the page until a reload.
- The native date input follows the browser's date format.
- Some sidebar links point to admin pages that do not exist yet.
- Not checked: real production data, Safari, Firefox, a physical phone, dark mode.

---

## 4. Remaining tasks (09–14)

**The original list is not available.** The repo's documents and all saved sessions were searched, and only the statements below were found. They come from the user's TASK 04, 06, 07 and 08 messages. Nothing here is guessed.

| Task | What the user stated | Dependencies known from the code | Status |
| --- | --- | --- | --- |
| 09 | Order Details, together with TASK 10 | `onViewOrder` on `OrdersTable` | Not started; split with 10 not recorded |
| 10 | Order Details, together with TASK 09 | TASK 09 | Not started; split with 09 not recorded |
| 11 | Not recorded | Unknown | Not started; get scope from the user |
| 12 | Not recorded | Unknown | Not started; get scope from the user |
| 13 | Not recorded | Unknown | Not started; get scope from the user |
| 14 | Not recorded | Unknown | Not started; get scope from the user |

**Named as out of scope so far, with no task number given:**

- New-order alert
- Operations Board, and switching between Table and Board views ("a later integration task")
- Order Details API and order preview dialog
- Accept and reject, driver assignment, order cancellation
- Live order updates ("implemented separately") and new-order sounds

TASK 08 confirmed that all of these belong to later tasks. The disabled View button stays as it is until the Order Preview task.

Do not assign these to task numbers without asking.

The design screenshot also shows a new-order preview button ("معاينة الطلب الجديد"), a yellow new-order alert, and view buttons ("عرض الجدول", "لوحة التشغيل"). It is a visual reference, not a scope. Ask the user to attach it again.

---

## 5. Deferred work: do not implement now

The user intentionally postponed these until **after TASK 14**:

1. **Complete Admin route protection.** `/admin` and the admin layout have no guard of their own; only `/admin/orders` does.
2. **Role-based login redirects.** Sign-in always goes to `/`, whatever the role.

Until then, new admin pages should call `getAdmin` and new admin APIs should call `requireAdmin`.

---

## 6. Decisions to keep

### Do not change (user's rules during TASKS 01–08)

- Prisma schema, authentication configuration, `src/proxy.ts`
- Existing Admin Header and Sidebar
- Existing filter logic and backend APIs
- Database roles

If a new task seems to need one of these, ask first.

### Do not duplicate

| Need | Use |
| --- | --- |
| Admin check | `requireAdmin` (API), `getAdmin` (page) |
| Any admin table | `DataTable` |
| Orders data, driver options | `useAdminOrders`, `useDeliveryOptions` |
| Filters, sorting, paging | `useOrdersFilters` |
| Query keys | `adminOrdersKeys` |
| Timezone and currency | `getRestaurantSettings` |
| Status texts | `OrderStatus` messages |
| Notifications | `src/features/notifications/` |

There are two status badges on purpose: `src/shared/components/order-status-badge.tsx` for customers and `admin/orders/_components/order-status-badge.tsx` for admins. Do not merge them.

### Security and data

- Never trust a `userId` or role from the client.
- Never use `$queryRawUnsafe` or build SQL from user input.
- Do not log customer search text. Do not put tokens in query keys.
- Do not weaken access checks, make the page public or hardcode an admin to preview it. Use isolated tests.
- Do not change production records, add fake production data or call production APIs from tests.
- Do not show customer-only notifications to admins, and do not add new realtime infrastructure.

### Working rules

- No commits, pushes or new dependencies unless the user asks.
- Report a test or browser check as passed only if it actually ran.
- Leave no demo routes or development-only UI in the app.

---

## 7. Git state

- Branch `feat/admin-orders`, no upstream. HEAD is `b086b7d` (merge of PR #34), the same commit as `main` and `origin/main`. No stashes.
- **Nothing from TASKS 01–08 is committed or pushed.** It exists only in this working folder, so do not run `git reset --hard`, `git checkout .`, `git clean` or similar.

**Modified (9)**

```
messages/ar.json                  src/lib/api-auth.ts
messages/en.json                  src/shared/providers/providers.tsx
package.json                      tests/helpers.mjs
package-lock.json                 tests/setup.mjs
src/components/ui/select.tsx
```

`package.json` and its lock file add `@tanstack/react-table` and `nuqs`. That change was already there before TASK 01.

**Untracked (41 files, plus this document)**

```
src/app/[locale]/(admin)/_services/admin.service.ts
src/app/[locale]/(admin)/admin/orders/       page.tsx, 8 _components, 3 _types, 3 _utils
src/app/api/admin/                           orders/route.ts, delivery-options/route.ts
src/features/admin-orders/                   3 _hooks, 1 _schemas, 4 _services, 1 _types, 2 _utils
src/shared/_types/data-table.types.ts
src/shared/components/data-table/            3 files
tests/                                       admin-delivery-options, admin-orders-client, admin-orders,
                                             data-table, orders-filters-ui, orders-filters, orders-table,
                                             orders-toolbar
PROJECT_STATUS.md
```

---

## 8. Next session instructions

1. Read `AGENTS.md` first. It requires reading the official docs for the installed version before any library work; Next.js docs are in `node_modules/next/dist/docs/`.
2. Read this file.
3. Run `git status` and compare it with section 7.
4. Read the actual code before changing anything, starting with `admin/orders/_components/orders-management.tsx` and `src/features/admin-orders/`. If this file and the code disagree, trust the code.
5. Verify TASK 08: run `npm test` (expect at least 156 passing), `npx tsc --noEmit` and `npx eslint src tests`. Check that `/admin/orders` still uses `OrdersToolbar` and `OrdersTable` with `useAdminOrders`.
6. If anything fails, stop and tell the user. Do not start TASK 09.
7. Once TASK 08 is confirmed, get the full TASK 09 text from the user, and the 10–14 list if they have it. Then start TASK 09 only.
8. Extend what exists. Never recreate completed functionality.
9. Stop after each task and report what was built and what was actually tested.
