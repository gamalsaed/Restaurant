# Project Status: Admin Orders Management

Handoff for a new Claude Code session. Written 2026-12-29, updated after TASK 14.

**Where things stand:** TASKS 01–08 are complete and merged. TASKS 09–14 are complete and validated but not committed. TASK 14 is waiting for the user's review. No later task has been given yet (see sections 4 and 5).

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

### Final validation (all fourteen tasks together)

| Check | Result | When |
| --- | --- | --- |
| `npm test` | 327/327 pass | End of TASK 14 |
| `npx tsc --noEmit` | No errors | End of TASK 14 |
| `npx eslint src tests` | 0 errors, 1 older warning (unused `buttonVariants` in the customer `checkout-form.tsx`) | End of TASK 14 |
| `npx next build` | Pass | End of TASK 14, after the last source change |
| Chrome, real app with a temporary in-memory database | 32/32 table checks (ar/en, 320–1920 px) | End of TASK 07 |
| Same setup, toolbar and paging | 37/37 checks (ar/en, 320–1920 px) | End of TASK 08 |
| Order details over HTTP, built server with a temporary database | 13/14 checks; the miss is a Next.js issue (see TASK 09) | End of TASK 09 |
| Order Details page in Chrome, built server with a temporary database | 47/47 checks (every status, ar/en, 320–1920 px) | End of TASK 10 |
| Order actions over HTTP, built server with a temporary database | 19/19 checks | End of TASK 11 |
| Order actions on a temporary PostgreSQL 18 server | 54/54 action tests, plus forced and free-running races | TASK 11, before the sign-in correction, which didn't touch the service |
| Order action buttons and dialogs in Chrome, built server with a temporary database | 68/68 checks (two admins at once, lost connections, ar/en, 320–1920 px) | End of TASK 12 |
| Driver assignment over HTTP, built server with a temporary database | 18/18 checks | End of TASK 13 |
| Driver assignment races on a temporary PostgreSQL 18 server | All pass (forced waits, free-running, deadlocks), plus both action test files, 62/62 and 34/34 | End of TASK 13 |
| Driver dialogs in Chrome, built server: flows and failures on a temporary PostgreSQL 18 server, sizes on a temporary in-memory database | 74/74 checks (two admins at once, lost connections, keyboard, ar/en, 320–1920 px) | End of TASK 14, after the last source change |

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
- **View button:** opens the order since TASK 10, through `onViewOrder` on `OrdersTable`.
- **Tests:** 147/147, plus the checks in the table above.

### TASK 08: Page integration and toolbar — complete

- **Objective:** a toolbar between the filters and the table, with the title, the count of all matching orders and a newest/oldest dropdown.
- **Files in `admin/orders/`:** `_components/orders-toolbar.tsx`, `_types/orders-toolbar.types.ts`, `_utils/orders-toolbar.utils.ts` (`dateSortings`, `getDateSorting`). Also `Admin.Orders.Toolbar` messages and `tests/orders-toolbar.test.mjs`. `orders-management.tsx` renders the toolbar.
- **Count:** `orders.data?.pagination.total`, with no request of its own. A skeleton shows while loading, and no count shows when there is no data after an error.
- **Sorting:** uses `sorting` and `setSorting` from `useOrdersFilters`, the same as the table headers. When a header sorts by total or number, the dropdown has no selected option and its label names the real sorting, such as "Total: highest first".
- **Tests:** 156/156 (9 new), plus the checks in the table above.

### TASK 09: Order Details API — complete

- **Objective:** one protected, read-only endpoint with everything the Order Details page needs in every status. No UI and no mutations.
- **Files:** `src/app/api/admin/orders/[orderId]/route.ts`; in `src/features/admin-orders/`: `_services/admin-order-details.service.ts` (`getAdminOrderDetails`), `_schemas/admin-order-details.schema.ts`, `_types/admin-order-details.types.ts`; `tests/admin-order-details.test.mjs`. `getShownAttempt` in `admin-orders.service.ts` is now shared, so the list and the details show the same driver. `tests/helpers.mjs` has `adminOrderDetails` and route params.
- **Contract:** `GET /api/admin/orders/[orderId]` returns `{ success: true, data: AdminOrderDetails }`. `orderId` is `Order.id`, not the number people see: letters, digits, `_` and `-`, up to 100 characters.
- **Errors:** `{ error }` with 400 (bad id), 401, 403 or 404. Access is checked before the id. Always `Cache-Control: private, no-store`.
- **Formats:** money is text like `"164.00"`, dates are ISO UTC, coordinates are numbers with up to 6 decimals. Missing data is `null` or `[]`, never made up.
- **Driver:** the latest attempt's, or `null` if there is none or it was cancelled. They have the order now only when `driver.attemptStatus` is `ASSIGNED`.
- **Failures:** on a `FAILED` attempt, `resolution` is `null` (open), `REASSIGNED` or `CLOSED`. A closed failure keeps the `FAILED_DELIVERY` status.
- **Order of rows:** attempts by `attemptNumber`; events by `createdAt`, then `id`.
- **Tests:** 171/171 (15 new), plus the server checks above.
- **Things the UI must know:**
  - `lineTotal` already includes the extras and the quantity. Never add extras to it. The design shows the item and its extra as separate amounts, so those need to be worked out from the unit prices.
  - `customerNotes` is per item. The design's single order note does not exist in the schema. `deliveryAddress.deliveryNotes` is for the driver.
  - Events have no link to an attempt or a driver, so "Karim was assigned" can't be read from the event. Do not match them by time.
  - Driver and actor names and the driver's phone are today's values, not saved copies.
  - Items have no saved position; they are sorted by `id`.
  - The assign dialog's driver availability and active order count are not in this API.
- **Next.js issue:** a URL with broken encoding, like `/api/anything/%ZZ`, gets a plain 500 from Next.js 16.5.3 on every path, before our code runs.

### TASK 10: Order Details page — complete

- **Objective:** one read-only page, `/[locale]/admin/orders/[orderId]`, that shows any order in any status. No action buttons.
- **Files in `admin/orders/[orderId]/`:** `page.tsx` (guard and settings); `_components/`: `order-details` (the only query), `order-details-header`, `order-details-skeleton`, `order-problem`, `order-status-banner`, `order-section`, `order-customer-info`, `order-items`, `order-payment-summary`, `order-delivery-location`, `order-location-map`, `order-activity-timeline`; `_hooks/use-order-format.ts`; `_types/order-details.types.ts`; `_utils/order-details.utils.ts`.
- **Files in `src/features/admin-orders/`:** `_hooks/use-admin-order-details.ts`; `fetchAdminOrderDetails`, `adminOrdersKeys.detail`, `getOrderHref` and `getOrdersHref` added to existing files.
- **Also changed:** `orders-management.tsx` (View button), `orders-columns.tsx` and `orders-table.utils.ts` (shared `getPriceFormat`), `admin-breadcrumbs.tsx`, `Admin.Orders.Details` messages, `tests/setup.mjs` stubs, `tests/order-details-ui.test.mjs`.
- **Going back:** the details URL carries the list's own filters, sorting and page, and the back button rebuilds the list URL from them. There is no return URL, and search text is never carried.
- **Status:** `getOrderState` adds two states to the seven statuses: `FAILURE_CLOSED` and `REASSIGNED`, both read from the attempts' `resolution`.
- **Prices:** `splitLineTotal` takes the extras out of the saved `lineTotal`. If the saved numbers don't add up, only the line total is shown.
- **Timeline:** says "a driver was assigned" without a name, because events don't store one.
- **Map:** loaded only when there is a location. If it fails, a note replaces it and the address stays.
- **Different from the design:** no action buttons (later tasks), the note is per item, an "item total" row appears when an item has extras, digits are 0–9, and the badge is the one from the orders table.
- **Tests:** 193/193 (22 new), plus the Chrome checks above.

### TASK 11: Order actions API — complete

- **Objective:** four protected endpoints that change an order. Backend only: no buttons, dialogs or client mutations.
- **Files:** `src/app/api/admin/orders/[orderId]/{accept,reject,cancel,close-failure}/route.ts`; in `src/features/admin-orders/`: `_services/admin-order-actions.service.ts`, `_schemas/admin-order-actions.schema.ts`, `_types/admin-order-actions.types.ts`; `src/lib/api-body.ts` (`readJsonBody`); `tests/admin-order-actions.test.mjs`.
- **Also changed:** `requireAdminMutation` in `src/lib/api-auth.ts`, `ConflictError` in `service-error.utils.ts`, its 409 answer in `api-error.ts`, `orderAction` in `tests/helpers.mjs`.

| `POST /api/admin/orders/[orderId]/…` | From | To | Body | Event | Customer notification |
| --- | --- | --- | --- | --- | --- |
| `accept` | `PENDING` | `IN_PROGRESS` | none or `{}` | `ACCEPTED` | `ORDER_ACCEPTED` |
| `reject` | `PENDING` | `REJECTED` | `{ reason }` | `REJECTED` | `ORDER_REJECTED` |
| `cancel` | `IN_PROGRESS` | `CANCELLED` | `{ reason }` | `CANCELLED` | `ORDER_CANCELLED` |
| `close-failure` | `FAILED_DELIVERY` | the same | `{ reason }` | `FAILURE_CLOSED` | none |

- **Answer:** `{ success: true, data: { id, number, status, action, eventId, updatedAt } }`. `close-failure` adds `deliveryAttempt: { id, attemptNumber, resolution, resolutionNote, resolvedAt }`.
- **Reason:** required, trimmed, 1–500 characters. Unknown fields are refused.
- **Errors:** `{ error }` with 400, 401, 403, 404, 415 or 500. A 409 also has a `code` for the UI to translate:
  - `INVALID_ORDER_TRANSITION`: the status doesn't allow this action.
  - `ORDER_STATE_CONFLICT`: another change got there first, or a driver still has the order.
  - `DELIVERY_FAILURE_NOT_FOUND`: the latest attempt isn't a failure.
  - `DELIVERY_FAILURE_ALREADY_RESOLVED`: it was closed or reassigned before.
- **Two admins at once:** the order's row is changed first, only if it still has the expected status. That locks it, so a second action waits and then gets a 409. **Assignment and reassignment must also change the order row before touching attempts**, or this protection doesn't cover them.
- **Sign-in:** `requireAdminMutation` uses one kind of sign-in per request. With an `Authorization: Bearer` header, only that token counts: the cookie is dropped, and a bad token gives a 401. Without one, the cookie counts and needs an `Origin` that Better Auth trusts.
- **Security correction after review:** the first version skipped the origin check for any Bearer header. Better Auth ignores a bad token and falls back to the cookie, so a bad token plus a valid cookie got in without the check. Regression tests cover it on all four endpoints.
- **Tests:** 255/255 (62 new, 8 of them from the correction). The suite's in-memory database runs one transaction at a time, so real parallel behaviour was checked separately on a temporary PostgreSQL 18 server. Those scripts are not in the repo.

### TASK 12: Order action buttons and dialogs — complete

- **Objective:** use the TASK 11 endpoints from the Order Details page. Frontend only.
- **Files:** in `src/features/admin-orders/`: `_hooks/use-admin-order-actions.ts`, `_utils/admin-order-actions.utils.ts`; in `admin/orders/[orderId]/`: `_components/{order-actions,order-action-dialog,order-action-success}.tsx`, `_types/order-actions.types.ts`, `_utils/order-actions.utils.ts`; `tests/order-actions-ui.test.mjs`.
- **Also changed:** `sendOrderAction` in `admin-orders-client.service.ts`, `adminOrdersKeys` in `admin-orders-query.utils.ts`, request types in `admin-order-actions.types.ts`, `order-details.tsx`, `order-details-header.tsx` (exports `ltr`), `Admin.Orders.Details.Actions` messages.

| Order | Buttons |
| --- | --- |
| `PENDING` | Accept (no dialog), Reject |
| `IN_PROGRESS` | Assign driver (TASK 14), Cancel |
| `OUT_FOR_DELIVERY` | none |
| `FAILED_DELIVERY`, latest attempt failed and still open | Reassign driver (TASK 14), Close failure |
| `DELIVERED`, `REJECTED`, `CANCELLED`, closed failure | View orders |

- **Saving:** no optimistic update, no automatic retry, nothing is queued while offline. A second click does nothing until the first one is done.
- **Afterwards:** only this order and this admin's order lists are marked old. The buttons stay off until the order has loaded again.
- **Unknown result** (the connection dropped): the order is loaded again before another try is possible. If that fails too, the dialog offers "Check the order".
- **409:** the dialog closes, the reason for it is shown, the order is refreshed. Never sent again by itself.
- **Different from the design:** each confirm button names its action, the dialog shows the order number, the result has a "Stay on this page" button.
- **Tests:** 272/272 (17 new), plus the Chrome checks above. Those scripts are not in the repo.

### TASK 13: Driver assignment and reassignment API — complete

- **Objective:** let an admin list drivers, give an order to one, and give it to another after a failed delivery. Backend only: no buttons, dialogs or hooks.
- **Files:** `src/app/api/admin/orders/[orderId]/{driver-options,assign,reassign}/route.ts`; in `src/features/admin-orders/`: `_services/admin-order-drivers.service.ts`, `_schemas/admin-order-drivers.schema.ts`, `_types/admin-order-drivers.types.ts`, `_utils/driver-availability.utils.ts`, `_utils/pagination.utils.ts`; `tests/admin-order-drivers.test.mjs`.
- **Also changed:** `admin-order-actions.service.ts` (two transitions; `moveOrder`, `saveEvent`, `runTransaction`, `getOpenFailure` and `resolveFailure` are shared now), `isActiveDriver` in `delivery-options.service.ts`, shared paging fields in `admin-orders.schema.ts`, `recordIdSchema` in `admin-order-details.schema.ts`, `DriverConflictCode` in `service-error.utils.ts`, `tests/helpers.mjs`.

| Endpoint | From | To | Body | Event | Notifications |
| --- | --- | --- | --- | --- | --- |
| `POST …/assign` | `IN_PROGRESS` | `OUT_FOR_DELIVERY` | `{ driverId }` | `ASSIGNED` | customer `ORDER_OUT_FOR_DELIVERY`, driver `DRIVER_ASSIGNED` |
| `POST …/reassign` | `FAILED_DELIVERY` | `OUT_FOR_DELIVERY` | `{ driverId, expectedAttemptId }` | `REASSIGNED` | the same two |

- **Answer:** the TASK 11 shape plus `deliveryAttempt: { id, attemptNumber, status, assignedAt, driver: { id, number, name, phone } }`.
- **`GET …/driver-options?search=&page=&limit=`:** `{ success, data, pagination }`. Each driver has `id, number, name, phone, isAvailable, activeOrders, availability, canAssign`, ordered by number. Search covers name, phone and number (`5`, `#5`, `DRV-005`). It works for an order in any status. `/api/admin/delivery-options` is still only for the orders filter.
- **Who can take an order:** has a profile and the exact `driver` role, not archived or banned, `isAvailable` is on, no `ASSIGNED` attempt on any order. A driver who is switched off and has an order shows as `UNAVAILABLE`. Assigning never changes `isAvailable`.
- **New 409 codes:** `DRIVER_NOT_ELIGIBLE`, `DRIVER_UNAVAILABLE`, `DRIVER_BUSY`, `DELIVERY_ATTEMPT_CHANGED`. They are in `DriverConflictCode`, apart from `ConflictCode`, so the TASK 12 messages didn't change. TASK 14 translates them. An unknown driver is a 404.
- **Two admins at once:** the order's row is locked first, then the driver's profile and account, then availability is read again. **Anything else that locks both must use the same order.** Only this lock stops a driver from getting two orders; no database constraint does.
- **Tests:** 306/306 (34 new), plus the HTTP and PostgreSQL checks above. Those scripts are not in the repo.

### TASK 14: Driver assignment and reassignment dialogs — complete

- **Objective:** use the TASK 13 endpoints from the Order Details page. Frontend only.
- **New files:** `src/features/admin-orders/_hooks/use-driver-options.ts`; in `admin/orders/[orderId]/`: `_components/{driver-dialog,driver-list,driver-row}.tsx`, `_hooks/use-driver-picker.ts`, `_types/driver-dialog.types.ts`, `_utils/driver-dialog.utils.ts`; `tests/driver-assignment-ui.test.mjs`.
- **Also changed:** `use-admin-order-actions.ts`, `admin-order-actions.utils.ts`, `admin-order-actions.types.ts`, `fetchDriverOptions` in `admin-orders-client.service.ts`, `adminOrdersKeys` in `admin-orders-query.utils.ts`, `searchDelay` export in `use-orders-filters.ts`, `order-actions.tsx`, `order-action-success.tsx`, `order-actions.{types,utils}.ts`, `Admin.Orders.Details.Actions` messages, button lists in `tests/order-actions-ui.test.mjs`.
- **One dialog for both.** Assign is for `IN_PROGRESS`; reassign is for `FAILED_DELIVERY` while the latest failure is open.
- **Drivers:** asked for again each time the dialog opens, 5 per page, search after 400 ms. The server's `canAssign` decides who can be chosen. Search text stays in the dialog.
- **The choice is cleared** when the search or page changes, the dialog closes, or fresh data says the driver can't take the order. Confirm needs a fresh list.
- **Reassigning** sends the id of the failed attempt the admin saw when the dialog opened. If a newer failure appears, nothing is sent for it until it is reviewed.
- **Saving** shares the TASK 12 mutation, so the same rules apply: one action at a time, no automatic retry, no optimistic update.
- **After an error:** a driver problem keeps the dialog open to choose another; an order problem closes it and explains. A 404 can mean the driver, so the order is loaded again instead of being hidden.
- **Different from the design:** the order number replaces the restaurant line, a driver code is shown, "Select" is on every driver who can be chosen, there is paging, buttons sit at the start as in the other dialogs, digits are 0–9 with proper plurals, and the result has a "Stay on this page" button.
- **Tests:** 327/327 (21 new), plus the Chrome checks above. Those scripts are not in the repo.

---

## 3. Current architecture

### Better Auth

- Server: `src/lib/auth.ts`. Prisma adapter, email and password, plugins `username()`, `admin({ roles })`, `bearer({ requireSignature: true })`. Hooks refuse archived accounts.
- Client: `src/lib/auth-clinet.ts`. The file name really is spelled that way. Keep its plugins matching the server.
- Web cookies and the mobile `Authorization: Bearer` token both work.

### Roles

- `user` (customer), `driver`, `admin`, defined in `src/lib/permissions.ts`. An account can hold several, stored like `"user,admin"`, so match a role exactly and never by substring.
- `src/lib/api-auth.ts`: `requireUser`, `requireCustomer`, `requireAdmin`, `requireAdminMutation`. Each re-reads the user on every request and rejects banned or archived accounts.
- `getAdmin` does the same job for admin pages. It sends guests to `/sign-in`, expired sessions to `/session-expired` and others to `/not-allowed`, and returns only the id.

**What is guarded today:** `/admin/orders`, `/admin/orders/[orderId]` and every admin API. The `/admin` overview page and the admin layout are not guarded (see section 5).

### Admin API

Thin routes: `await connection()`, then `requireAdmin`, Zod validation, service, response. Without `connection()` the build logs false errors. Expected service failures throw `ServiceError`; `handleApiError` in `src/lib/api-error.ts` turns errors into responses. When what is saved doesn't allow an action, services throw `ConflictError`, which becomes a 409 with a `code`. Admin routes that change data call `requireAdminMutation` instead of `requireAdmin`.

### TanStack Query

- One provider, `src/shared/providers/query-provider.tsx`: global `staleTime` 60 s, new client per server request.
- Provider order: Direction > NextIntl > Query > Nuqs > Cart.
- Keys: `["admin", userId, "orders", "list", filters]`, `["admin", userId, "orders", "detail", orderId]` `["admin", userId, "delivery-options"]`, and one per order, search, page and limit for the driver dialog (`adminOrdersKeys.driverOptions`).
- Orders and order details: stale after 10 s, kept 5 min, refetched on focus. Delivery options: 5 min and 10 min. Drivers in the dialog: always stale, kept 5 min.
- Up to 2 retries, only for network and 5xx errors. Order actions are never retried. A 401 or 403 clears everything under `["admin", userId]`.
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
- Status texts are in the top-level `OrderStatus` namespace. Page texts are in `Admin.Orders`, `Admin.Orders.Filters`, `Admin.Orders.Toolbar`, `Admin.Orders.Table` and `Admin.Orders.Details`. Update `ar.json` and `en.json` together.

### Known limitations

- The Created column shows only the time; the full date is on hover and for screen readers.
- The table scrolls sideways slightly at 1280 px and more below that.
- Sign-out does not clear the query cache. Keys include the user id, so data does not mix between users. The admin area has no sign-out button.
- Search text can survive leaving and returning to the page until a reload.
- The native date input follows the browser's date format.
- Some sidebar links point to admin pages that do not exist yet.
- Not checked: real production data, Safari, Firefox, a physical phone, dark mode.

---

## 4. Remaining work

TASKS 01–14 are done. No later task has a number or a scope yet, so get the next one from the user.

**Named as out of scope so far, with no task number given:**

- New-order alert
- Operations Board, and switching between Table and Board views ("a later integration task")
- Order preview dialog
- Delivery completion and failure simulations
- Driver dashboard, driver availability controls and live tracking
- Live order updates ("implemented separately") and new-order sounds

Do not assign these to task numbers without asking.

The design screenshot also shows a new-order preview button ("معاينة الطلب الجديد"), a yellow new-order alert, and view buttons ("عرض الجدول", "لوحة التشغيل"). It is a visual reference, not a scope. Ask the user to attach it again.

---

## 5. Deferred work: do not implement now

The user postponed these until **after TASK 14**. Start them only when the user asks:

1. **Complete Admin route protection.** `/admin` and the admin layout have no guard of their own; only the two orders pages do.
2. **Role-based login redirects.** Sign-in always goes to `/`, whatever the role.

Until they are done, new admin pages should call `getAdmin` and new admin APIs should call `requireAdmin`, or `requireAdminMutation` when they change data.

---

## 6. Decisions to keep

### Do not change (user's rules during TASKS 01–14)

- Prisma schema, authentication configuration, `src/proxy.ts`
- Existing Admin Header and Sidebar
- Existing filter logic and backend APIs
- Database roles

If a new task seems to need one of these, ask first.

### Do not duplicate

| Need | Use |
| --- | --- |
| Admin check | `requireAdmin` (API reads), `requireAdminMutation` (API changes), `getAdmin` (page) |
| Any admin table | `DataTable` |
| Orders data, driver options | `useAdminOrders`, `useDeliveryOptions` |
| Filters, sorting, paging | `useOrdersFilters` |
| One order's details | `getAdminOrderDetails` (server), `GET /api/admin/orders/[orderId]`, `useAdminOrderDetails` (client) |
| Links between the list and an order | `getOrderHref`, `getOrdersHref` |
| Closed or reassigned failure | `getOrderState` |
| Changing an order's status | `admin-order-actions.service.ts` |
| Drivers who can take an order | `useDriverOptions`; not `useDeliveryOptions`, which is for the orders filter |
| JSON body of an API request | `readJsonBody` |
| The driver to show for an order | `getShownAttempt` |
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

- Branch `feat/admin-order-details`, no upstream. HEAD is `81ba63d` (merge of PR #35, which holds TASKS 01–08). No stashes.
- **TASKS 09–14 are not committed or pushed.** They exist only in this working folder, so do not run `git reset --hard`, `git checkout .`, `git clean` or similar.

```
Modified:
PROJECT_STATUS.md
messages/ar.json
messages/en.json
src/app/[locale]/(admin)/_components/admin-breadcrumbs.tsx
src/app/[locale]/(admin)/admin/orders/_components/orders-columns.tsx
src/app/[locale]/(admin)/admin/orders/_components/orders-management.tsx
src/app/[locale]/(admin)/admin/orders/_utils/orders-table.utils.ts
src/features/admin-orders/_hooks/use-orders-filters.ts
src/features/admin-orders/_schemas/admin-orders.schema.ts
src/features/admin-orders/_services/admin-orders-client.service.ts
src/features/admin-orders/_services/admin-orders.service.ts
src/features/admin-orders/_services/delivery-options.service.ts
src/features/admin-orders/_utils/admin-orders-query.utils.ts
src/features/admin-orders/_utils/orders-filters.utils.ts
src/lib/api-auth.ts
src/lib/api-error.ts
src/shared/_utils/service-error.utils.ts
tests/helpers.mjs
tests/setup.mjs

Untracked:
src/app/[locale]/(admin)/admin/orders/[orderId]/
src/app/api/admin/orders/[orderId]/
src/features/admin-orders/_hooks/use-admin-order-actions.ts
src/features/admin-orders/_hooks/use-admin-order-details.ts
src/features/admin-orders/_hooks/use-driver-options.ts
src/features/admin-orders/_schemas/admin-order-actions.schema.ts
src/features/admin-orders/_schemas/admin-order-details.schema.ts
src/features/admin-orders/_schemas/admin-order-drivers.schema.ts
src/features/admin-orders/_services/admin-order-actions.service.ts
src/features/admin-orders/_services/admin-order-details.service.ts
src/features/admin-orders/_services/admin-order-drivers.service.ts
src/features/admin-orders/_types/admin-order-actions.types.ts
src/features/admin-orders/_types/admin-order-details.types.ts
src/features/admin-orders/_types/admin-order-drivers.types.ts
src/features/admin-orders/_utils/admin-order-actions.utils.ts
src/features/admin-orders/_utils/driver-availability.utils.ts
src/features/admin-orders/_utils/pagination.utils.ts
src/lib/api-body.ts
tests/admin-order-actions.test.mjs
tests/admin-order-details.test.mjs
tests/admin-order-drivers.test.mjs
tests/driver-assignment-ui.test.mjs
tests/order-actions-ui.test.mjs
tests/order-details-ui.test.mjs
```

---

## 8. Next session instructions

1. Read `AGENTS.md` first. It requires reading the official docs for the installed version before any library work; Next.js docs are in `node_modules/next/dist/docs/`.
2. Read this file.
3. Run `git status` and compare it with section 7.
4. Read the actual code before changing anything, starting with `admin/orders/_components/orders-management.tsx`, `admin/orders/[orderId]/` and `src/features/admin-orders/`. If this file and the code disagree, trust the code.
5. Verify TASKS 09–14: run `npm test` (expect at least 327 passing), `npx tsc --noEmit` and `npx eslint src tests`. After a fresh clone run `npx next typegen` before `tsc`, because route types are generated.
6. If anything fails, stop and tell the user. Do not start new work.
7. Once they are confirmed, get the next task from the user.
8. Extend what exists. Never recreate completed functionality.
9. Stop after each task and report what was built and what was actually tested.
