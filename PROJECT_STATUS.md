# Project Status: Admin Orders Management and Customer Following Up

Handoff for a new Claude Code session. Written 2026-12-29, updated after the review fixes of Customer Following Up TASK 03.

**Where things stand:** the Admin feature (its TASKS 01–14, sections 2–6) is complete and merged into main. A new 14-task feature, **Customer Following Up**, has started on `feat/customer-following-up`. Its TASKS 01, 02 and 03 are committed (`c55ec02`). TASKS 01 and 02 were reviewed. The review fixes of TASK 03 are not committed and are waiting for a second review (section 9). The two features number their tasks separately.

**Update:** Customer Following Up TASKS 04–07 are committed too (`898c57b`). The TASK 07 completion fix (last part of section 9) is committed too (`00cf4ff`). Its final corrections (driver phone, restaurant timezone) are not committed or tested. Sections 7 and 8 describe an older state.

**Current work:** Restaurant Settings Management on `feat/restaurant-settings`, from section 32.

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
src/app/[locale]/(admin)/admin/  operations board, overview/, orders/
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

- `user` (customer), `driver`, `admin`, defined in `src/lib/permissions.ts`. An account has exactly one, and the database checks it (section 29).
- `src/lib/api-auth.ts`: `requireUser`, `requireCustomer`, `requireAdmin`, `requireCustomerMutation`, `requireAdminMutation`. Each re-reads the user on every request and rejects banned or archived accounts.
- `getAdmin` does the same job for admin pages. It sends guests to `/sign-in`, expired sessions to `/session-expired` and others to `/not-allowed`, and returns only the id.
- `src/proxy.ts` sends a signed-in admin from every customer and sign-in page to `/admin`, and `useSignIn` opens `/admin` for them. This is only navigation: customer APIs refuse admins on their own (`requireCustomer`). Admins sign out from the button in the admin header.

**What is guarded today:** `/admin`, `/admin/orders`, `/admin/orders/[orderId]` and every admin API. The admin layout is not guarded (see section 5).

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
- Admin alerts use protected GET/PATCH `/api/admin/notifications`. Only NEW_ORDER from CREATED events addressed to that admin for another customer's order appears. The bell polls every 10 seconds, including background tabs, and shares its data with `/admin/notifications`. New arrivals trigger a toast and the existing sound when allowed. The first load stays silent.
- The visible admin orders table polls every 10 seconds with its current filters and refreshes on focus. Both polling timers stop on 401/403. See `tests/admin-notifications.test.mjs`.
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
- ~~Operations Board and switching between Table and Board~~ (built, see section 11)
- Order preview dialog
- Delivery completion and failure simulations
- Driver dashboard, driver availability controls and live tracking
- Live order updates ("implemented separately") and new-order sounds

Do not assign these to task numbers without asking.

The design screenshot also shows a new-order preview button ("معاينة الطلب الجديد"), a yellow new-order alert, and view buttons ("عرض الجدول", "لوحة التشغيل"). It is a visual reference, not a scope. Ask the user to attach it again.

---

## 5. Deferred work: do not implement now

The user postponed these until **after TASK 14**. Start them only when the user asks:

1. **Complete Admin route protection.** The admin layout has no guard of its own, so every admin page needs one (`/admin` and the two orders pages have it).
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
| Saving a customer's order | `placeOrder` in `src/shared/_services/place-order.service.ts` |
| Placing an order from the web | `usePlaceOrder` in `checkout/_hooks/use-place-order.ts` |
| Taking ordered items out of the cart | `removeItems` in `cart-provider.tsx` |
| Customer check for an API change | `requireCustomerMutation` |
| Active accounts with a role, in a query | `activeWithRole` in `src/lib/permissions.ts` |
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

- Branch `feat/customer-following-up`. HEAD is `ef9148e` (merge of PR #36, which holds Admin TASKS 09–14). No stashes.
- **Customer Following Up TASKS 01, 02 and 03 are not committed or pushed.** They exist only in this working folder, so do not run `git reset --hard`, `git checkout .`, `git clean` or similar.

```
Modified:
PROJECT_STATUS.md
messages/ar.json
messages/en.json
src/app/[locale]/(customer)/cart/_types/cart.types.ts
src/app/[locale]/(customer)/cart/_utils/cart.utils.ts
src/app/[locale]/(customer)/checkout/_components/checkout-content.tsx
src/app/[locale]/(customer)/checkout/_components/checkout-form.tsx
src/app/[locale]/(customer)/checkout/_hooks/use-checkout.ts
src/app/[locale]/(customer)/checkout/_schema/checkout.schema.ts
src/app/[locale]/(customer)/checkout/_types/checkout.types.ts
src/app/[locale]/(customer)/products/_components/product-choices.tsx
src/app/[locale]/(customer)/products/_utils/product.utils.ts
src/features/admin-orders/_services/delivery-options.service.ts
src/lib/api-auth.ts
src/lib/api-error.ts
src/lib/permissions.ts
src/shared/_services/address.service.ts
src/shared/_services/delivery-zone.service.ts
src/shared/_utils/service-error.utils.ts
src/shared/providers/cart-provider.tsx
tests/helpers.mjs

Untracked:
src/app/[locale]/(customer)/checkout/_components/missing-items-alert.tsx
src/app/[locale]/(customer)/checkout/_components/place-order-error.tsx
src/app/[locale]/(customer)/checkout/_components/unconfirmed-order-dialog.tsx
src/app/[locale]/(customer)/checkout/_hooks/use-place-order.ts
src/app/[locale]/(customer)/checkout/_schema/place-order.schema.ts
src/app/[locale]/(customer)/checkout/_services/
src/app/[locale]/(customer)/checkout/_utils/place-order.utils.ts
src/app/api/orders/
src/shared/_schemas/checkout.schema.ts
src/shared/_schemas/place-order.schema.ts
src/shared/_services/checkout-catalog.service.ts
src/shared/_services/checkout.service.ts
src/shared/_services/place-order.service.ts
src/shared/_types/checkout.types.ts
src/shared/_types/place-order.types.ts
src/shared/_utils/checkout-pricing.utils.ts
tests/checkout-ui.test.mjs
tests/checkout.test.mjs
tests/place-order.test.mjs
```

---

## 8. Next session instructions

1. Read `AGENTS.md` first. It requires reading the official docs for the installed version before any library work; Next.js docs are in `node_modules/next/dist/docs/`.
2. Read this file.
3. Run `git status` and compare it with section 7.
4. Read the actual code before changing anything, starting with `admin/orders/_components/orders-management.tsx`, `admin/orders/[orderId]/` and `src/features/admin-orders/`. If this file and the code disagree, trust the code.
5. Verify the uncommitted work: run `npm test` (expect at least 401 passing), `npx tsc --noEmit` and `npx eslint src tests`. After a fresh clone run `npx next typegen` before `tsc`, because route types are generated.
6. If anything fails, stop and tell the user. Do not start new work.
7. Once they are confirmed, get the next task from the user.
8. Extend what exists. Never recreate completed functionality.
9. Stop after each task and report what was built and what was actually tested.

---

## 9. Customer Following Up

Planned for the whole feature: placing real orders, confirmation, status tracking, notification updates, order history and reordering. Live driver tracking, WebSockets, SSE and extra polling are not part of it.

### Customer Following Up — TASK 01: Server-side checkout validation and pricing — complete

- **Objective:** one server service that checks a checkout and works out its prices from trusted data. It only reads. There is no endpoint, no saved order and no UI change.
- **Entry:** `validateAndPriceCheckout({ customerId, input }, db?)` in `src/shared/_services/checkout.service.ts`. `customerId` comes from `requireCustomer`. `input` is the raw request, the service checks it itself.

| New file in `src/shared/` | What it does |
| --- | --- |
| `_services/checkout.service.ts` | Input, contact, address, zone, then prices |
| `_services/checkout-catalog.service.ts` | The only place where checkout reads the menu |
| `_schemas/checkout.schema.ts` | Strict input schema, contact rules |
| `_utils/checkout-pricing.utils.ts` | `priceCheckout`: product rules and money, no database |
| `_types/checkout.types.ts` | `CheckoutProduct` (what the menu must give), `CheckoutResult` |

- **Also changed:** `supportedWeights` moved from `product-choices.tsx` to `product.utils.ts`; `requireDeliveryZone` in `delivery-zone.service.ts`, now used by addresses too; an optional `db` on `getCustomerAddress` and the zone functions; `CheckoutError` in `service-error.utils.ts` and its 422 answer in `api-error.ts`. New tests are in `tests/checkout.test.mjs`.
- **Input limits:** 1–50 items, quantity 1–100, up to 20 different extras per item, item notes up to 500 characters, address details as in `address.schema.ts`. Unknown fields are refused at every level.
- **Delivery:** the zone and fee are found again from the saved coordinates each time. The zone saved on the address is ignored.
- **Money:** whole piasters inside, text like `"164.00"` in the result.
  - Unit price = `applyDiscount(base or variant price)`, rounded to a whole pound, as the menu shows it.
  - Line = (unit price × grams / 1000 + extras) × quantity. Extras and delivery are never discounted or rounded.
  - The most allowed is `9999999999.99`, the limit of the columns.
- **`CheckoutError` codes:** `EMPTY_CART`, `CUSTOMER_INFO_INCOMPLETE`, `CATALOG_NOT_READY`, `PRODUCT_NOT_FOUND`, `PRODUCT_UNAVAILABLE`, `PRODUCT_PRICE_UNVERIFIED`, `INVALID_VARIANT`, `VARIANT_UNAVAILABLE`, `INVALID_WEIGHT`, `INVALID_EXTRA`, `INVALID_QUANTITY`, `INVALID_CHECKOUT_TOTAL`. `itemIndex` is the item's place in the request. Address and delivery problems use the existing `ServiceError`: `not-found`, `outside`, `ambiguous`, `unconfigured`. Other bad input is a `ZodError` (400).
- **Tests:** 358/358 (31 new). `tsc` and `next build` pass. ESLint has 0 errors and the same older warning.

**Not ready for production: products and prices are still sample data.**

- `getCheckoutProducts` throws `CATALOG_NOT_READY` when `NODE_ENV` is `production`. That includes `next start` on your own computer.
- Checked with the sample menu: the product exists, its category exists, prices are confirmed, variants exist and are available, extras are allowed.
- Can't be checked yet: product published, product available, category active, variant archived, extra available or its price confirmed. `isAvailable` is `null` for these, and all product, variant and extra ids are `null`.
- **When products come from the database**, replace only `getCheckoutProducts`: read through the `db` transaction, not through a cached function; set `isAvailable` from published and available; give a `null` category name when the category is off, a `null` price for an extra that isn't confirmed; leave archived variants out; remove the production stop. Never fall back to sample prices.
- `origin/feat/adminCategory` removes the `categories` list that `checkout-catalog.service.ts` imports, so merging it gives a type error there. It also edits `service-error.utils.ts` and `api-error.ts`.
- The checkout form has no length limits and the cart has no top quantity, so the UI needs messages for the limits above.

### Customer Following Up — TASK 02: Place Order API — complete

- **Objective:** `POST /api/orders`, protected, customers only. It saves a real order from the cart and a saved address. Backend only.
- **New files:** `src/app/api/orders/route.ts`; in `src/shared/`: `_services/place-order.service.ts`, `_schemas/place-order.schema.ts`, `_types/place-order.types.ts`; `tests/place-order.test.mjs`.
- **Also changed:** `requireCustomerMutation` in `api-auth.ts`, which shares its code with `requireAdminMutation`; `activeWithRole` in `permissions.ts`, moved there from the driver filter; new codes in `service-error.utils.ts`; `minimumOrderAmount` in the 422 answer of `api-error.ts`; `placeOrder` in `tests/helpers.mjs`.
- **Request:** the TASK 01 checkout input plus `submissionKey`, a UUID.
- **Answer:** `{ success: true, data: { id, number, status, paymentMethod, paymentStatus, subtotal, deliveryFee, total, createdAt, replayed } }`. 201 for a new order, 200 with `replayed: true` when the key already has one. Always `Cache-Control: private, no-store`.

| Status | When |
| --- | --- |
| 400 | `{ error }`: bad key, bad JSON, unknown field, bad details |
| 401, 403 | Not signed in; not an active customer, or a cookie from an origin we don't trust |
| 404 | `not-found`: the address is missing or someone else's |
| 409 | `ORDER_NOT_SAVED`: the database was busy, send the same key again |
| 415 | Not JSON |
| 422 | `RESTAURANT_NOT_CONFIGURED`, `RESTAURANT_CLOSED`, `MINIMUM_ORDER_NOT_REACHED` (with `minimumOrderAmount`), every TASK 01 code, and `outside`, `ambiguous`, `unconfigured` |

- **One key, one order:** the key is looked up first, before the settings and prices, so a retry works after the restaurant closed. The rest of the body is not read then. **A changed cart or address needs a new key**, the old one always gives the old order. The unique index in the database is what stops duplicates, and only that index counts as "already saved".
- **One transaction** (`ReadCommitted`, up to 15 s): key, settings, checkout, minimum, then order, address, items, extras, event and notifications. Any failure undoes all of it.
- **Minimum:** compared with the discounted food and extras, without delivery.
- **Notifications:** `NEW_ORDER` for every active admin when `notifyNewOrders` is on. **The person who placed the order is left out**, because the customer feed shows people the `NEW_ORDER` of their own orders. With no admins the order is still saved.
- **Tests:** 382/382 (24 new). `tsc` and `next build` pass, ESLint has 0 errors and the same older warning.
- **On a temporary PostgreSQL 18 server:** the new tests, the checkout tests and the admin action tests pass (24, 31, 62). So did 13 parallel checks: the same key 6 and 8 times at once, another request holding the key, closing while checking, two customers with one key, 60 orders at once, a real deadlock, and a 50-item cart. Those scripts are not in the repo.
- **On the built server over HTTP:** 10/10 checks of sign-in, bad requests and the production stop. No order can be placed there because of `CATALOG_NOT_READY`, so a successful order was only checked by calling the route from the tests.

### Customer Following Up — TASK 03: Checkout places real orders — complete

- **Objective:** the confirm button on `/checkout` calls `POST /api/orders`. No confirmation page yet, only a message with the order number.
- **New files in `checkout/`:** `_hooks/use-place-order.ts`, `_services/place-order-client.service.ts`, `_schema/place-order.schema.ts`, `_utils/place-order.utils.ts`, `_components/place-order-error.tsx`, `missing-items-alert.tsx`, `unconfirmed-order-dialog.tsx`. Also `tests/checkout-ui.test.mjs`.
- **Also changed:** the other checkout files, `removeItems` and `reloadCart` in the cart provider, `subtractFromCart` in `cart.utils.ts`, `CheckoutPage` in both message files.
- **One key per order:** the key, a hash of the request and the time are saved in `localStorage` as a list in `checkout-submission:<userId>` before sending. localStorage and not sessionStorage, so two tabs with the same cart send the same key. No address or notes are saved.
  - Same request within an hour: same key. A changed request, or an older one: the customer is warned first, then it gets a new key.
  - An answer ends only its own key. The others stay, so a lost order can still be tried again after a changed one was refused.
  - At most 5 are kept. When it's full, only ones older than an hour make room, otherwise the new order is stopped (`tooManyUnconfirmed`). Old ones also go once the customer reads the warning and an order is placed.
  - The key ends after a success or a clear refusal (404 and 422 with a known code; 400, 401, 403 and 415 only on the first try). It stays after 409, 500, no answer, or an answer that doesn't look right.
- **Cart:** only the ordered quantities are removed, from the latest saved cart and from `unSignedUserCart`. The saved key is removed at the same moment, so it happens once even with two tabs. If the cart can't be cleared, the key stays, so sending that cart again within the hour returns the same order.
- **Two tabs (review fix):** `lockCheckout` uses Web Locks, one tab at a time per customer. The cart is checked and the key saved inside it, after the hash is ready, and clearing the cart uses it too. It is not held while the order is sent.
  - It waits 50 ms before reading. In Chrome a tab can get the lock before it sees what the last tab saved: 610 of 8,000 fast handovers read old data without the wait, 0 of 4,800 with it. Don't remove it.
  - Each request holds a shared lock while sending. A local pendingAttempt value records whether requests overlapped, even after one tab has finished. A delayed refusal cannot remove the key after another tab lost a successful response. An isolated retry can settle it. This marker is never sent to the API.
  - Without Web Locks nothing is sent and the customer is told (`unsupported`).
- **Items the menu doesn't know** block the order and can be removed from checkout. Before, they were left out without a word.
- **Tests:** 401/401 (19 new, against the real route). `tsc`, ESLint (no warnings left) and `next build` pass.
- **In Chrome, with `next dev` on a copy of the project and a temporary PostgreSQL 18:** placing an order, fast clicks and Enter, the saved row, the admin API and page, a closed restaurant, a 500, a lost answer with a reload, a changed order, a cart changed in another tab, leaving the page while sending, a deleted session. Arabic and English, 320 to 1440 px. Those scripts are not in the repo.
- **Review fixes:** 11 new tests in `tests/checkout-ui.test.mjs`; both duplicate cases failed before the fix with 2 orders and now make 1. 412/412 tests at that point. In Chrome, with two real tabs on a temporary PostgreSQL 18: a delayed tab, 12 rounds of pressing in both tabs at once, pieces added while sending, a lost order followed by a refused one and a reload (Arabic and English), no settings, no Web Locks.
- **Limits:**
  - After a lost answer, ordering the very same cart and address within the hour returns the lost order, and doesn't make a new one.
  - The built site can't take orders while `CATALOG_NOT_READY` is there.
  - The browser gives `crypto.randomUUID` only on https and localhost, so checkout can't be tested from a phone through a local network address.
  - After an unknown answer, changing the order can still make two orders if the customer confirms the warning.
  - Older problems, not changed: `next dev` reports `new Date()` while prerendering at the session check in `checkout/page.tsx`; the site header is wider than a 320 px screen.

**For TASK 04 and later:**

1. `onPlaced` in `use-place-order.ts` is the place to open the confirmation page. The order id is in the answer. It also runs when the customer has already left checkout.
2. Test with `next dev`, with a `RestaurantSettings` row that has `isOpen` on. There is no screen for it yet.
3. **Reordering:** orders have no slugs, and their product, variant and extra ids are `null` until the menu comes from the database. An order made from the sample menu can't be turned back into a cart.
4. An admin feed must not reuse the customer feed's query. An admin who orders gets no `NEW_ORDER` for their own order.

### Customer Following Up — TASK 04: Customer Order Details API — written, not tested

- **Objective:** `GET /api/orders/[orderId]`, protected, customers only. Read only, for the coming confirmation and tracking screens. No UI changes.
- **The id is `Order.id`**, never the number. Web pages and notifications still use `/account/orders/[number]`.
- **New files:** `src/app/api/orders/[orderId]/route.ts`; in `src/shared/`: `_services/customer-order.service.ts`, `_schemas/customer-order.schema.ts`, `_types/customer-order.types.ts`.
- **Also changed:** `getCustomerOrderByNumber` in the account `order.service.ts` now uses the shared read (`findCustomerOrder`) and returns the same shape as before. The list query is unchanged.
- **Answer:** `{ success: true, data }` with `id`, `number`, `status`, `paymentMethod`, `paymentStatus`, `subtotal`, `deliveryFee`, `total`, `createdAt`, `updatedAt`, `deliveredAt`, `deliveryAddress` (or `null`), `items` with their `extras`, and `statusHistory` (`status`, `createdAt`). Money is text with two decimals, dates are UTC ISO.
- **`statusHistory`:** the `CREATED` event and real status changes only, oldest first. It can be incomplete, `status` is the current one.
- **Errors:** 400 bad id (up to 100 letters, digits, `_` or `-`), 401, 403, 404 (missing or someone else's), 500. Always `Cache-Control: private, no-store`.
- **Testing:** left to the project owner. No tests, type check, lint or build were run, and no tests were written for this task.

### Customer Following Up — TASK 05: Order confirmation screen — written, not tested

- **Objective:** `/checkout/confirmation/[orderId]` (`Order.id`), built from the owner's Figma screenshot. Protected, customers only.
- **New files** in `checkout/confirmation/[orderId]/`: `page.tsx`, `_components/order-confirmation.tsx`. It calls `getCustomerOrderDetails` directly, so every value comes from the saved order.
- **Also changed:** `use-place-order.ts`, `checkout-content.tsx`, `isUnsuccessful` in `place-order.utils.ts`, `PlaceOrderResult` in `checkout.types.ts`, both message files.
- **Status (review fix):** only `PENDING` shows the success title and waiting text. Other statuses are the title themselves, with their own icon and color.
- **Shown:** date and time (Cairo), payment method and status, subtotal, delivery fee and total, all as saved. `UNPAID` reads “Not collected”, so a cancelled order doesn't ask for money.
- **Cart and screen are separate (review fix):** the cart is cleared inside the mutation, which now returns `{ order, isCartCleared }`. `onPlaced` is optional and its errors are only logged.
- **Only the order this visit sent (review fix):** the hook remembers the submission's `variables` object and the customer, in memory only. The shared mutation key only stops double sends. Leaving or hiding checkout, a new `userId` or a confirmed sign-out or other account forgets it, also before the answer. Coming back doesn't revive it: the cart is still cleared, but there is no move, link or message, not even the cart warning.
- **Verified owner:** the page move, link and messages need the sending customer, the page's `userId` and a loaded, error-free session to match. While the session is loading or has failed, checkout shows “Checking your account” (with a session-only retry), no order details and no confirm button.
- **If the page doesn't open:** checkout shows “Your order is saved” with a link, and no confirm button.
- **Replay of a cancelled, rejected or failed order:** no success message. The cart warning still shows.
- **View order details** opens `/account/orders/[number]` until the tracking screen (TASK 06) exists.
- **Errors** go to `[locale]/error.tsx`. The page is not indexed by search engines.
- **No sample-data warnings** on this page. The checkout summary and its production catalog guard are unchanged.
- **Testing:** left to the project owner. Nothing was run, and no tests were written for this task.

### Customer Following Up — TASK 06: Order tracking, foundation and PENDING — written, not tested

- **Route:** `/orders/[orderId]/tracking`, one page for all seven statuses. Protected, customers only. The URL and the read use `Order.id`; the screen shows only `#B-{number}`, and the details link uses the number (`/account/orders/[number]`).
- **New files:** `orders/[orderId]/tracking/page.tsx` with `_components/order-tracking.tsx` and `tracking-timeline.tsx`; `src/shared/components/saved-order-cards.tsx`.
- **Also changed:** the confirmation page has a primary “Track your order” link (details and menu stay). Its summary and address cards moved unchanged into `saved-order-cards.tsx`, so both screens share them. `OrderTrackingPage` and `OrderConfirmationPage.track` in both message files.
- **Read and errors:** the Server Component calls `getUser`, `customerOrderParamsSchema` and `getCustomerOrderDetails`, nothing is cached. A bad, missing or foreign id is the same not-found. Other errors go to `[locale]/error.tsx`, whose retry only reads again. Not indexed.
- **PENDING:** “Waiting for the restaurant to confirm”, the sent time from `createdAt` (Cairo), and the other three steps inactive with no time.
- **Timeline:** `status` decides the current step. Times come only from `createdAt` and `statusHistory`. An earlier step with no saved event is not ticked and has no time. Cancelled, rejected and failed orders show their state and badge, with no timeline.
- **Deferred (TASKS 07–08):** state-specific designs and actions, such as back to menu on finished orders.
- **Design:** from Figma frame `2:45` (mobile) and the owner’s desktop screenshots, not checked in a browser. Left out on purpose: sample notes, preview buttons, contact button, driver name, ETA and reasons.
- **Limits:** no automatic updates, the customer reloads or opens the page again. Going back with the browser may show the status as it was.
- **Testing:** left to the project owner. Nothing was run, and no tests were written for this task.
- **404 on `/ar/orders/3/tracking` (investigated, no code change):** `3` is an order number, not an `Order.id`, so the read finds nothing and the page calls `notFound()`. That is the intended answer. Static review plus the existing `next dev` log and trace; nothing was run.
  - The route works: the log shows the page running and `getCustomerOrderDetails` answering “Order not found”.
  - No link in the code makes that URL. The confirmation page is the only one that links to tracking, and it uses `order.id`. The trace has no visit to the confirmation page after that link was added; the requests go from `/account/orders/3` to `/account/orders/3/tracking` and then `/orders/3/tracking`, which looks like a URL edited by hand.
  - To test, open `/checkout/confirmation/{Order.id}` and press “Track your order”. The admin order page has the same id in its URL.
  - **Gap, not changed:** `/account/orders/[number]` has no link to tracking, so after leaving the confirmation page a customer has no way back to it. Closed later, see “TASK 07-B: Track My Order button” below.

> **Three parts are called TASK 07.** They are separate pieces of work, in this order:
> - **07-A:** Tracking UI correction (the owner's visual addendum)
> - **07-B:** Track My Order button on the order details page
> - **07-C:** Completion fix: driver, reorder, timezone and tests
>
> 07-A and 07-B say "not tested" because that was true when they were written. The tracking screen of 07-A was tested in 07-C.

### Customer Following Up — TASK 07-A: Tracking UI correction — written, not tested

- **Scope:** the owner's visual addendum, from all seven desktop frames. No TASK 07 functional brief, notes or code were in the repo, so this is applied on top of TASK 06. It replaces the TASK 06 lines about finished orders having no timeline and no actions.
- **Layout:** content up to 1296px, tracking and summary columns about 68:31 with a 24px gap, stacked with tracking first under `lg`. The status pill sits at the end side of the tracking card, with the screen's own wording. Account and admin badges are unchanged.
- **Timeline:** all seven statuses show the four rows. Cancelled, rejected and failed orders get a grey outline with numbers and dashes, and a note that the order isn't moving through these steps now.
- **Under the steps:** out for delivery has a line that only the status is shown; delivered shows `deliveredAt` (Cairo) in green.
- **Actions:** active orders have “View order details”. Delivered and the three exceptional states have “Back to menu”, with the details link second.
- **Summary:** `SavedOrderCards` takes an optional `moreLabel`. With it, subtotal, date and payment are in a closed “More details” section. The confirmation page passes nothing and looks as before.
- **Left out from the frames:** “Contact restaurant”, preview buttons and status switches, driver name, ETA, reasons, the sample-data line and the “final status, contact us” note.
- **Contact restaurant needs:** a real public number. `contact.service.ts` is sample data, and nothing public reads `RestaurantSettings.phoneNumber` yet.
- **Deferred (TASK 08):** exceptional-state logic and reasons.
- **Testing:** left to the project owner. Nothing was run or viewed in a browser, and no tests were written.

### Customer Following Up — TASK 07-B: Track My Order button — written, not tested

- **Numbering:** the owner's brief for this is also called Task 07. It is separate from the tracking UI correction above.
- **Objective:** `/account/orders/[number]` has a primary “Track My Order” / “تابع طلبك” link under the order number and status, for all seven statuses. Full width on phones, its own width from `sm`.
- **`order.id` and `order.number`:** the details page still opens by `order.number`. The link goes to `/orders/{order.id}/tracking`, because tracking only finds orders by `Order.id`. The id is only in the URL, never shown as text.
- **Modified files:** in `account/orders/`: `[number]/page.tsx` and `_services/order.service.ts`; `AccountPage.orders.track` in both message files.
- **Data:** `findCustomerOrder` already read the id, `getCustomerOrderByNumber` just didn't return it. It now does. No new query, and the shared service and API are unchanged.
- **Security:** both pages still check the customer and put `customerId` in the `where`, each on its own.
- **Limits:** the orders list has no tracking link, the customer opens the details first. No automatic updates.
- **Testing:** left to the project owner. Nothing was run or viewed in a browser, and no tests were written.

### Customer Following Up — TASK 07-C: Completion fix — implemented, final corrections not tested

**Still pending:** full production verification of Reorder, which needs the menu to come from the database. Details below.

**Driver**
- While an order is `OUT_FOR_DELIVERY`, the tracking screen shows the name and phone number of the driver with the `ASSIGNED` attempt. Earlier or withdrawn drivers and other statuses show nothing.
- The phone is `User.phoneNumber`. The owner decided customers may see it, so no schema change is needed. A driver without one shows the name only.
- It is plain text, always left to right. There is no call button or `tel:` link.
- `getCustomerOrderDetails` and `GET /api/orders/[orderId]` have an optional `driver: { name, phone }`, `phone` can be `null`. The key is missing when there is no driver to show.
- Ids, username, email and failure notes are never selected for customers. The order is still read by `customerId`.

**Reorder**
- **Status:** the implementation is present, but it is **not verified for production**. It must be checked again when the database-backed catalog is available.
- Delivered orders have a “Reorder” / “اطلب تاني” button. It adds the items to the cart and opens `/cart`. Items already in the cart stay. No order is created, the customer goes through the normal checkout.
- `getReorder` reads only the customer's own delivered order. `getReorderItems` matches products, choices and extras by saved database id only, never by name, and then runs checkout's own `priceCheckout`.
- No prices go to the cart, it always shows today's.
- An item that can't be made exactly as it was is left out, and the customer sees its name. Nothing is swapped or dropped from inside an item.
- **Limitation today:** the menu is sample data without database ids, so orders placed from it have null ids. The button then says the items can't be reordered and points to the menu. On the real site the catalog guard gives the same message. It starts working for orders placed after the menu comes from the database and `getCheckoutProducts` returns ids. Older orders can't be repaired without guessing.
- The old `OrderAgainButton` and `toCartItems` are still unused. They expect menu slugs that saved orders don't have.

**Timezone**
- The tracking and confirmation pages read `RestaurantSettings.timezone` with `getRestaurantSettings` (one query per page, after the customer check) and pass `timeZone` down to the timeline and the saved order cards. These are Server Components, so the browser never formats the dates again. Saved UTC dates are unchanged.
- `getRestaurantSettings` now also uses `Africa/Cairo` when the saved name isn't a real timezone, not only when there is none. The admin pages get the same fallback.
- **Not changed:** `/account/orders` and `/account/orders/[number]`, and other dates outside these two screens, still use `src/i18n/request.ts` (`Africa/Cairo`). If the setting is ever changed, they will not follow it.
- **Not changed:** the admin date filter reads the setting in its own SQL, so a wrong name there would still fail.

**Files**
- New: `src/shared/_services/reorder.service.ts`, `_utils/reorder.utils.ts`, `_types/reorder.types.ts`; in `orders/[orderId]/tracking/`: `_actions/reorder.actions.ts`, `_hooks/use-reorder.ts`, `_types/reorder.types.ts`, `_components/reorder-button.tsx`; `tests/customer-order-tracking.test.mjs`.
- Changed: `order-tracking.tsx`, `tracking-timeline.tsx`, `saved-order-cards.tsx`, `customer-order.service.ts`, `customer-order.types.ts`, both message files.
- No database, dependency or configuration changes. No existing test was changed.
- Final corrections changed: `customer-order.service.ts`, `customer-order.types.ts`, `restaurant-settings.service.ts`, the tracking and confirmation pages, `order-confirmation.tsx`, `order-tracking.tsx`, `tracking-timeline.tsx`, `saved-order-cards.tsx` and `tests/customer-order-tracking.test.mjs` (its old checks expected no phone and the app's timezone).

**Testing of the final corrections:** left to the project owner. Nothing was run, including the updated tests.

**Results before the final corrections (2026-12-29)**
- Full suite: 442 of 442 passed, 13 of them new. `npx tsc --noEmit`, `npx eslint src tests` and `npm run build` passed.
- Layout: all seven statuses in both languages, drawn with made-up data and the built CSS in headless Chrome at 320, 375, 768 and 1280 px. Nothing overflowed. This was a one-time check, not part of the suite, and it used a fallback font.
- **Not checked:** clicking Reorder in a real signed-in browser. The tests cover the server action, the item matching and the button's place on the screen, but not the click, the messages or the move to the cart.

### Customer Following Up — TASK 08: Exceptional order states — implemented, waiting for review

**How each state is decided**

| State | Rule | What the customer sees | Time shown |
|---|---|---|---|
| `REJECTED` | order status | `reason` of the latest `REJECTED` event | that event's `createdAt` |
| `CANCELLED` | order status | `reason` of the latest `CANCELLED` event | that event's `createdAt` |
| `FAILED_DELIVERY` | order status | `failureReason` of the latest `FAILED` attempt, translated | that attempt's `completedAt` |
| `REASSIGNED` (derived) | `OUT_FOR_DELIVERY` and any attempt resolved `REASSIGNED` | sent out again, with the current driver | `resolvedAt` of the latest reassigned attempt |
| `FAILURE_CLOSED` (derived) | `FAILED_DELIVERY` and the latest attempt resolved `CLOSED` | the failure, then that the case is closed | failure time and `resolvedAt` |

- A missing reason or time is left out, nothing is made up.
- The two derived rules are the admin's own. They moved to `shared/_utils/order-state.utils.ts`, and the admin's `order-details.utils.ts` re-exports them, so its behaviour is the same.
- No new `OrderStatus`, migration, dependency or endpoint.

**Data and privacy**
- `getCustomerOrderDetails` and `GET /api/orders/[orderId]` have an optional `stateDetails`. The key is missing for every other state.
- Every private query keeps `customerId` in its `where`.
- `failureNote` and `resolutionNote` are not read for customers. No app code writes `failureNote` yet, and the admin screen treats it as internal. `resolutionNote` belongs to closing a case, which sends the customer nothing.
- No admin, actor or driver ids, and nothing about earlier drivers.

**Screen**
- The reason and times are under the status description. The four timeline rows stay grey and numbered, and the actions and Reorder are unchanged.
- Figma has no frames for Reassigned or Failure Closed. Its “Contact restaurant” button and “status is final” note were left out: there is no real restaurant number to call.

**Limits**
- **For the owner to decide:** the admin reject and cancel dialogs only say the reason is saved in the activity log. Customers now read it, including reasons typed before this task.
- Nothing in the app records a failed delivery yet (there is no driver flow), so the failed, reassigned and closed states only appear for data written another way.
- A typed reason is shown as written, it is not translated.
- No automatic updates, the page is reloaded to see a change.

**Files**
- New: `shared/_utils/order-state.utils.ts`, `orders/[orderId]/tracking/_components/tracking-state-details.tsx`.
- Changed: `customer-order.service.ts`, `customer-order.types.ts`, `order-tracking.tsx`, the admin `order-details.utils.ts`, both message files, `tests/customer-order-tracking.test.mjs` (9 tests added, no old test changed).

**Results (2026-12-30)**
- Full suite: 451 of 451 passed. `npx tsc --noEmit`, `npx eslint src tests` and `npm run build` passed.
- Layout: rejected, cancelled, failed, reassigned and closed in both languages, drawn with made-up data and the built CSS in headless Chrome at 320, 375, 768 and 1280 px. Nothing overflowed, long reasons wrap. A one-time check with a fallback font.
- **Not checked:** the screen in a real signed-in browser with database orders.

### Customer Following Up — TASK 09: Current driver and fresh order state for tracking — written, not tested

- **Objective:** get the existing order read ready for the tracking page's polling (TASK 10). Backend only: no UI, hooks, polling or notification changes.
- **Reused:** `GET /api/orders/[orderId]` → `requireCustomer` → `getCustomerOrderDetails`. No new endpoint. The tracking and confirmation pages call the same service.
- **Changed:** `shared/_services/customer-order.service.ts` (returns `currentDriver`), `shared/_types/customer-order.types.ts` (its type), and this section. The route did not need a change.
- **Ownership:** `customerId` comes from the verified session. The order is found by `Order.id` and `customerId` together, and the driver query repeats `customerId`. A missing or foreign order is the same 404.

**`currentDriver`**
- Shape: `currentDriver?: { name: string, phoneNumber: string | null }`, optional. `name` can't be null, `User.name` is required in the schema.
- Rule: the order is `OUT_FOR_DELIVERY` and has a `DeliveryAttempt` with status `ASSIGNED`, read through `DriverProfile` to `User`. The index `DeliveryAttempt_one_active_per_order` allows only one per order.
- With no active assigned driver, including every other status, the key is left out, and so is `driver`. It is never `null`.
- After a reassignment only the new `ASSIGNED` attempt matches, so the earlier driver is never returned.
- Reading changes nothing, including the driver's availability.
- The older `driver: { name, phone }` is still there, from the same row, because the tracking screen reads it.

**State and cache**
- Every request reads the database, nothing is cached. `status` is the saved status, never worked out from `statusHistory`, and `updatedAt` is the order's own.
- Assignment, reassignment and closing a failure all update the order row, so `updatedAt` moves with them. A closed failure stays `FAILED_DELIVERY`, with `stateDetails.state` `FAILURE_CLOSED` (TASK 08).
- The route already sends `Cache-Control: private, no-store` on success and on errors.
- **Never returned:** driver, user, attempt and admin ids, driver number, email, username, earlier drivers, `failureNote`, `resolutionNote`.

**TASK 10 handoff (not implemented)**
- Poll `GET /api/orders/[orderId]` every 10 seconds while the tracking page is visible.
- Pause while the tab is hidden, and refetch when it is visible again.
- Stop after `DELIVERED`, `REJECTED` and `CANCELLED`. Don't stop on `FAILED_DELIVERY` alone, the admin can still close or reassign it.
- No second timer for notifications, and no dependency on a notification arriving.
- Update the timeline and the driver from the latest response. Replace the old data, don't merge into it, so a missing `currentDriver` removes the driver.
- No overlapping requests. Cancel or ignore old ones when the page unmounts or the order changes.
- Keep the loading and error screens, and keep the shown data when a refresh fails.
- Don't skip an update just because `updatedAt` is the same: a change to the driver's name or phone doesn't move it.

**Limits and decisions for the owner**
- The response has the driver twice (`currentDriver` and `driver`). TASK 10 can move the screen to `currentDriver` and then remove `driver`.
- The order and driver are read one after the other, not in one snapshot. A change that lands in between can give one response that says out for delivery with no driver; the next read corrects it.
- A closed case (`FAILURE_CLOSED`) can't be reassigned by the admin code, so TASK 10 could also stop there. It follows the rule above unless the owner says otherwise.
- The plan at the top of this part says “no extra polling”. The TASK 10 polling replaces that for the tracking page only.

**Testing:** left to the project owner/Codex. Nothing was run and no tests were written.

### Customer Following Up — TASK 10: Automatic order tracking updates — written, not tested

- **Objective:** `/orders/[orderId]/tracking` updates by itself while it's open. No API, service query, schema, dependency or translation changes.
- **Endpoint:** `GET /api/orders/{order.id}`, the internal id, URL encoded, fetched with `cache: "no-store"` and TanStack Query's `AbortSignal`.
- **First view:** the server renders the order as before, and it is the query's initial data. One refresh runs right after the page opens.
- **Query key:** `["order-tracking", orderId]`. No customer id is passed to the client or put in the key: the page uses it only for its own protected read, and the API takes identity from the session on every request. `gcTime: 0` drops the data when the page is left.

**When it asks again** (TanStack Query 5.108.9 options, no own timers or listeners)
- Every 10 seconds, only while the tab is visible. A request still running is reused, so they don't overlap.
- Right away when the tab is visible again (`refetchOnWindowFocus`) or the network is back (`refetchOnReconnect`). Offline, requests wait.
- Leaving the page unsubscribes and aborts the request, also when Next keeps the page hidden.

**When it stops**
- Latest answer is `DELIVERED`, `REJECTED` or `CANCELLED`, or has `stateDetails.state` `FAILURE_CLOSED`.
- `FAILED_DELIVERY` alone keeps polling, the case can still be closed or reassigned.
- A 401, 403 or 404.

**What is shown**
- Each answer replaces the whole saved order, so fields it no longer has are gone too. It is applied even when `updatedAt` didn't change.
- The whole screen follows it: title, description, badge, timeline, state details, driver, delivery time and actions.
- The driver comes from `currentDriver` only. When an answer has none, the name and phone go away. After a reassignment only the new ones show.
- **`driver` is still in the response.** No screen reads it now, but `tests/customer-order-tracking.test.mjs` does, so it was kept. Removing it means changing those checks to `currentDriver`.

**Errors**
- Network or 5xx: one retry, the last good data stays, and polling goes on. No message is shown.
- 401, 403, 404: not retried. The order is taken off the screen and `router.refresh()` lets the server page answer as it always does: session expired or sign in, not allowed, or not found. Another customer's order looks the same as a missing one.

**Files**
- New in `orders/[orderId]/tracking/`: `_hooks/use-tracked-order.ts`, `_components/live-order-tracking.tsx`.
- Changed: its `page.tsx` and `_components/tracking-timeline.tsx`, one comment in `customer-order.types.ts`, and this section. Notifications and their polling are not touched.

**Limits**
- A failing refresh is silent, so the page can show an old status while offline or during an outage.
- Coming back with the browser's back button can show the first loaded data until the refresh answers.
- A request that never answers holds back the next ones until the browser gives up on it.
- Dates are now also formatted in the browser. One with other date data than the server could log a hydration warning.
- The restaurant's timezone is read when the page opens, not by the polling.

**Testing:** left to the project owner/Codex. Nothing was run and no tests were written.

### Customer Following Up — TASK 13: One reorder for tracking and order details — written, not tested

TASKS 11 and 12 were skipped by the owner: the account's order history and details already cover them.

**What was already there**
- A protected reorder used by the tracking screen: `requireCustomer`, only the customer's own `DELIVERED` order, matching by saved database ids, checked with checkout's `priceCheckout`. It reads only.
- An unused `OrderAgainButton` and `toCartItems` in the account folder, which put old items in the cart without any check.

**What changed**
- The reorder UI moved to `src/features/reorder/`: `_actions/reorder.actions.ts`, `_hooks/use-reorder.ts`, `_components/reorder-button.tsx` and `reorder-dialog.tsx`, `_types/reorder.types.ts`, `_utils/reorder-cart.utils.ts`. The server logic stays in `src/shared` (`reorder.service.ts`, `reorder.utils.ts`, `reorder.types.ts`).
- The tracking screen and `/account/orders/[number]` use the same `ReorderButton` with `order.id`, for `DELIVERED` only.
- `tracking/_actions/reorder.actions.ts` is now a one-line re-export, kept because the tests import it.
- Removed: `OrderAgainButton`, `toCartItems`, the account types only they used, `AccountPage.orders.orderAgain`, and the `partial` message.
- `checkout.schema.ts` now exports the item schema and names the limits (100 pieces a line, 50 lines). Checkout behaves the same.

**Price changes**
- For each item that can be ordered, the saved `lineTotal` is compared with today's `lineTotal` from `priceCheckout`, for the same choices and quantity. Extras, weight and today's discount are in it, delivery is not.
- Both are two-decimal text, so there is no floating-point comparison. Higher and lower totals are both shown.
- The result gets an optional `priceChanges`, missing when nothing changed. Old totals are only shown, the cart still takes today's prices.

**Unavailable items**
- Left out whole, never altered: a missing or unavailable product, category, variant or extra, an extra no longer offered, a weight not sold, an unverified price, or anything the checkout item schema refuses.

**What the customer sees**
- Everything available at the same prices: added, then `/cart`.
- Something unavailable, a changed price, or an item over the cart's limits: one dialog with all of it. Cancel leaves the cart as it is.
- Nothing to add: a message, the cart is untouched and there is no redirect.
- A failed request: a message, the cart is untouched and the button works again.

**Cart**
- Never cleared. Items go through the same `addItem` as the rest of the site, so equal choices merge.
- An item that would take a line over 100 or the cart over 50 lines is not added, and is never cut down.
- If another tab changes the cart while the dialog is open and the result differs, the customer is asked again.
- Nothing is added after the customer leaves the page, and leaving closes the dialog. Refs stop a double click from adding twice.

**Catalog limitation: reorder does not work with the current menu**
- The sample menu has `null` product, variant and extra ids, so every item is unavailable and the customer gets the “can’t be reordered” message.
- In production `getCheckoutProducts` throws `CATALOG_NOT_READY`, with the same message. That guard is unchanged.
- So adding to the cart, the dialog and the price changes cannot be reached in the running app today.

**Still needed**
- A database catalog behind `getCheckoutProducts` with real product, variant and extra ids, availability and verified prices, using the same slugs as the `Product` table.
- Orders placed from the sample menu have no ids and stay impossible to reorder.

**Manual verification**
Possible now:
- [ ] A delivered order shows “Reorder” on tracking and on its details page, other statuses don't.
- [ ] Pressing it shows the “can’t be reordered” message, and the cart and page stay as they were.
- [ ] Offline, it shows the failure message, and works again once back online.
- [ ] Arabic and English, phone and desktop.

Needs the real catalog:
- [ ] Same prices: items are added to what is already in the cart, then `/cart` opens.
- [ ] A raised and a lowered price (also by a discount, an extra and a weight) show the old and new totals.
- [ ] Unavailable items and changed prices show in one dialog. Cancel and Escape change nothing.
- [ ] A line already near 100, or a cart near 50 lines.
- [ ] Double clicks on “Reorder” and “Add to cart” add once.
- [ ] Leaving while the request runs, or with the dialog open, adds nothing.
- [ ] The dialog with keyboard only, right to left, and a long list on a small phone.

**Testing:** left to the project owner/Codex. Nothing was run, and no tests were written or changed.

### Customer Following Up — TASK 13.1: Database menu for the cart, checkout and reorder — written, not tested

**Root cause of “every product is unavailable” on reorder**
The menu was a list of sample products in `product.service.ts`, and `getCheckoutProducts` gave all of them `null` database ids. Reorder matches old items to today's menu by those ids, so nothing could match. No code read the `Product` table.

**What changed**
- `src/shared/_services/menu.service.ts` (new) is the only place that reads the menu tables: category, variants without the archived ones, allowed extras with their own product, discount, availability and prices. One `findMany` with a `select`, no query per product.
- The customer pages (home, menu, product, cart, cart sheet, checkout) get it through `getMenu` / `getProducts`, cached for up to 5 minutes. Only confirmed prices and extras that can be ordered reach the browser.
- Checkout and reorder get it through `getCheckoutProducts`, never cached. Checkout reads it in the order's transaction.
- Empty “combos”, “featured” and “rest” headings are now left out, because a real menu may have nothing for them.
- The pricing engine, the reorder rules, the schema and the order writing are unchanged.

**Which menu is used**
| Database | Development and tests | Production |
| --- | --- | --- |
| At least one `Product` row, any status | database | database |
| No products | sample menu | empty menu, checkout answers `CATALOG_NOT_READY` |

A failed query is an error, and a product missing from the database is “not found”. Neither falls back to the sample menu.

**Identifiers**
| Used by | Product | Choice (bread, size) | Extra |
| --- | --- | --- | --- |
| Cart and menu | `Product.slug` | `ProductVariant.id` | `Product.slug` |
| Order rows | `OrderItem.productId` | `OrderItem.variantId` | `OrderItemExtra.extraProductId` |

**Availability rules**
- Product: `PUBLISHED`, `isAvailable` and an active category. Otherwise it is not on the menu, and checkout answers `PRODUCT_UNAVAILABLE`.
- Choices: only for `VARIANT` products. An unavailable one shows as disabled, an archived one is gone.
- Extra: linked in `ProductExtra`, and the extra product is `isAddon`, `FIXED`, `PUBLISHED`, available, price confirmed, in an active category.
- Prices: only confirmed ones are used. Discounts, weights and quantity limits work as before.

**Checkout and reorder**
- New orders from database products save the product, variant and extra ids next to the same name and price snapshots as before.
- A delivered order with those ids can be reordered. Price confirmation, partial availability, the cart limits, notes, duplicate-click protection and the ownership check are unchanged.

**Old orders**
Orders placed from the sample menu keep their `null` ids and still can't be reordered. Nothing matches them by name, and no order was changed.

**Production safeguards**
- Sample prices are never shown or charged in production. Before this task, production showed the sample menu with a note, now it shows an empty menu until real products exist.
- The “sample data” note on home, cart and checkout shows only with sample products. The footer note about contact details is unchanged.

**Remaining limitations**
- No products were added, and there is no admin screen or seed for them. Until then nothing changes in development.
- The first `Product` row, even a draft, replaces the whole sample menu.
- `next build` now needs a reachable database, because the menu pages are built from it.
- The menu can be up to 5 minutes old. In that time the cart and checkout can show an old price while the order is charged today's price, and a brand new product can be missing from the cart view. There is no price confirmation at checkout.
- A published product that is unavailable is hidden, there is no “sold out” look. A cart item of it disappears from the cart, and checkout offers to remove it. The same happens to sample items saved in a browser before the switch.
- Product slugs can only use English letters, numbers, `-` and `_`, checkout refuses others.
- Only image paths on this site (`/images/...`) are shown. Other addresses need `images.remotePatterns` in `next.config.ts` and a change in `getLocalImage`.
- The home combos section looks for the category slug `combos`. `ComboItem` is not read, a combo sells at its own price.
- Choices have no photo of their own in the database.
- Existing tests expect the sample menu, so they need an empty `Product` table. No test covers the database menu yet.

**Manual verification** (needs real products in a development database)
- [ ] No products: the sample menu works as before, with its note.
- [ ] One published, available, price-confirmed product: it shows on home, menu and its own page, and the sample products are gone.
- [ ] Draft, unavailable, unconfirmed price, inactive category: not orderable.
- [ ] Sizes, weights, extras and an active and an upcoming discount show the same totals in the cart and on the saved order.
- [ ] Archived choice: gone. Unavailable choice: disabled.
- [ ] A new order has `productId`, `variantId` and `extraProductId` filled.
- [ ] Deliver it, then reorder: items land in the cart next to what was there.
- [ ] Change a price, then reorder: the old and new totals show. Turn one item off: partial reorder.
- [ ] An old order with no ids still says it can't be reordered.
- [ ] Production build: with products the menu shows them, without products it is empty and no sample price appears.

**Testing:** left to the project owner/Codex. No tests, type check, lint, build, server or database command was run.

Docs used (the copies shipped with the installed Next.js, in `node_modules/next/dist/docs/`): [use cache](https://nextjs.org/docs/app/api-reference/directives/use-cache), [cacheLife](https://nextjs.org/docs/app/api-reference/functions/cacheLife), [empty generateStaticParams](https://nextjs.org/docs/messages/empty-generate-static-params).

### Customer Following Up — TASK 13.2: The menu comes only from the database — written, not tested

This replaces the “Which menu is used” and sample menu parts of TASK 13.1.

**Removed**
- The sample products, categories, extras, choices and prices in `product.service.ts`, `sampleMenu`, and `hasDatabaseMenu`.
- The `isSample` and `SampleProduct` types, the “sample data” notes on home, cart and checkout, and their translation keys, including an unused one under the account orders.
- The `CATALOG_NOT_READY` code and its messages. It only stopped sample prices being charged.
- Reorder's `unavailable` error answer, which only that code could raise. An order with nothing to add still shows the same message.

Product images in `public/images/products` and the sample contact details are unchanged.

**How the catalog works now**
- `menu.service.ts` is the only place that reads the menu tables.
- Pages: `getMenu` / `getProducts` in `product.service.ts`. Home, menu, product page and customization, cart, cart sheet, checkout page, customer layout and discount times all use these.
- Checkout, placing an order and reorder: `getCheckoutProducts`, never cached, inside the order's transaction.
- Availability rules, identifiers and price checks are the ones listed in TASK 13.1. A discount of 0% now shows no badge.

**Empty database**
- Home shows the hero and “the menu is empty”, the menu page shows the same message without search and filters.
- A product address shows “not found”. Saved cart items are reported as not orderable, with a button to remove them.
- Checkout answers `PRODUCT_NOT_FOUND` for any item.
- Home leaves out the “combos” and “featured” headings when there is nothing for them.

**Errors**
A failed query is not replaced with anything. Pages show the existing `[locale]/error.tsx` screen, which has no database details. A build without a reachable database fails.

**Cache**
- The customer menu uses `"use cache"` with `stale: 300, revalidate: 60, expire: 300`. A database change shows without restarting the dev server: after about a minute, one request still gets the old menu while it is refreshed, and the next gets the new one. Moving between pages in the browser can keep the old one for up to 5 minutes.
- There is no `cacheTag`, because nothing in the app changes products yet. An admin product screen should add a tag and `updateTag`.
- Checkout and reorder always read the database.

**Old carts**
- A saved item is priced only if it fits today's menu exactly: the product, an available choice, a weight that is sold, and every extra. Otherwise it is left out, and the cart, cart sheet and checkout offer to remove it. Other items stay.
- Old sample choice ids (`fino`, `spicy`, `small`…) don't match database ids, so those items can't be ordered.
- An old item with no choice and no extras still counts if the database has a product with the same slug.
- The cart button's number still includes items that can't be ordered until they are removed.
- While the menu cache is behind, something just added or switched back on in the database can show as not orderable for up to 5 minutes.
- Orders were not changed. Old orders without ids still can't be reordered.

**Still a limitation:** the cart and checkout can show a price up to 5 minutes old, while the order is charged today's price without asking.

**Tests that need database fixtures**
They expect the sample menu and were not changed or run.

| Test file | What breaks | What it needs |
| --- | --- | --- |
| `checkout.test.mjs` | the two tests under “The sample menu”, and the whole-checkout tests from “a full checkout…” on | fixtures. “Server and cart agree” needs a seeded menu (it expects over 100 comparisons). Delete “can't be used in production” |
| `place-order.test.mjs` | every test that places an order | fixtures. “A retry finds its order…” must update the variant row instead of the sample object. Delete “the made-up menu can't take orders in production” |
| `checkout-ui.test.mjs` | tests that send to the real route | fixtures. Remove `CATALOG_NOT_READY` from the list of codes |
| `customer-order-details.test.mjs` | “real checkout and admin acceptance…” | fixtures |
| `customer-order-notification.test.mjs` | the placed order | fixtures |
| `admin-notifications.test.mjs` | the test that places an order | fixtures |
| `customer-order-tracking.test.mjs` | “reorder is refused while the made-up menu is on the real site” | delete it |

One shared fixture (for example in `tests/helpers.mjs`) with these rows would cover the sample values those tests use. Each needs a `sku`, `status: PUBLISHED`, `isAvailable` and `priceVerified` true. Choice ids must be set to the ids shown, because they are the cart ids.

| Product (category slug) | Price | Choices: id = price | Extras (`ProductExtra`) |
| --- | --- | --- | --- |
| `hawawshi` (`hawawshi`) | `VARIANT` | `regular` = 60, `spicy` = 60 | tahini, pickles, cheese, salad |
| `kebda` (`kebda`) | `VARIANT` | `fino` = 55, `kaiser` = 60, `baladi` = 50 | tahini, pickles, hot-sauce, fries |
| `lamb-chops-kilo` (`by-kilo`) | `WEIGHT`, 620 per kg | — | tahini, pickles, bread, salad |
| `hummus` (`sides`) | `FIXED`, 40 | — | bread, hot-sauce, pickles |
| `burger` (`sandwiches`), 10% off | `VARIANT` | `single` = 95, `double` = 140 | cheese, pickles, bbq-sauce, fries |

The extras are `FIXED` products with `isAddon` true, slugs `extra-<name>`: tahini 5, pickles 5, hot-sauce 5, bbq-sauce 10, cheese 15, fries 20, salad 10, bread 5. Names are in the old `product.service.ts`, in git history at commit `6e88323`.

**Manual verification** (development database)
- [ ] No products: home and menu show the empty message in both languages, nothing sample appears, the other pages don't crash.
- [ ] Add a product: it appears within a couple of minutes without a restart, on home, menu, category links and its own page.
- [ ] `FIXED`, `VARIANT` and `WEIGHT` products with extras and discounts: cart, checkout and the saved order agree.
- [ ] Order and category display order follow the database.
- [ ] A cart saved before this task: old items are reported and can be removed, valid ones stay.
- [ ] Change a product from `VARIANT` to `FIXED`, or remove an extra, with it in the cart: it is reported, not repriced.
- [ ] Place, deliver and reorder an order, including a price change and one item turned off.
- [ ] Stop the database: the error screen shows, with no database details.

**Testing:** left to the project owner/Codex. No tests, type check, lint, build, server or database command was run.

### Customer Following Up — FINAL TASK: Tests use database products — complete

The project owner tested the customer order lifecycle by hand. This task moved the automated tests off the removed sample menu. No application code changed.

**Results**
- Before: 451 tests, 401 passed, 50 failed, all because the sample menu was gone.
- After: 476 tests, 476 passed, 0 failed. `tsc --noEmit` passes.
- Tests run only against the in-memory PGlite database from `tests/setup.mjs`. Nothing connected to Supabase or the database in `.env`.

**Fixtures (`tests/fixtures.mjs`)**
- `seedMenu`: categories, fixed, choice and weight products, a 10% discount, and extras that only some products allow. It has the old sample values, so the existing price assertions are unchanged.
- `addProductsThatCantBeOrdered`: draft, archived and sold-out products, a hidden category, unconfirmed prices, unavailable, unconfirmed and archived choices, and extras that can't be offered.
- Ids are the ones the database makes. Tests read them from the fixtures.

**Replaced assertions**
| Old | New |
| --- | --- |
| The sample menu can't be used in production (checkout and orders API) | Production prices and orders from the database menu |
| Reorder is refused while the made-up menu is on the real site | Reorder works from the database in production too |
| Server and cart agree on every sample product (over 100 comparisons) | The same for the fixture menu: exactly 42 comparisons, and what the cart can't price the server refuses |
| `null` product, choice and extra ids on saved orders | The real ids |
| A retry finds its order after the sample object changed | The same after the database row changed, and a new order with that choice is refused |
| `CATALOG_NOT_READY` in the list of messages | `PRODUCT_UNAVAILABLE` |

**New coverage**
- `tests/catalog.test.mjs` (15): empty database (menu, orders API, home and menu pages in both languages, product page, build, saved cart items), a failing database, what the menu shows and hides, ids and private prices, discount dates, images, changes showing on the next read, old cart items.
- `tests/reorder.test.mjs` (8): real ids saved at checkout, reordering a delivered order and ordering it again, renamed products, changed prices, unavailable and deleted products, choices and extras, old orders without ids.
- Also: later menu changes leave saved orders as they were, and checkout reads the menu through the order's transaction.

**Test setup:** `tests/setup.mjs` now replaces `next/image` with a plain `img` and resolves `next/navigation`, so whole pages can be rendered.

**Not covered**
- The `"use cache"` menu cache: tests run without Next's caching.
- Clicking in a browser: the remove button, the reorder button and dialog, and the cart sheet.
- Fitting reordered items into a nearly full cart (`findFittingItems`).
- Real parallel requests: PGlite runs one transaction at a time.

**Seen, not changed:** tests print a `pg` warning about concurrent queries on one connection, from Prisma loading relations inside a transaction. It was there before this task. Check it before moving to `pg` 9.

No application bug was found.

---

## 10. Admin Products Management

Committed on `feat/adminMenuEdit` up to `51d37d3`. The OPT part below is **uncommitted** and waits for an independent review. "Verified" means checked by the author, not approved.

### Corrections from the scope audit (01A)

- The database already had everything this phase needs, so there is no migration and no new library.
- The customer menu reads the database only (TASK 13.2). A product shows there when it is published and available, in an active category. Its price shows only after it is confirmed.
- Figma's sandwich and plate screens have editable choices. That is OPT work, so those screens are not finished here.

### Decisions (approved by Osama)

1. Any admin can confirm a price and publish. They are two buttons: confirm first, then publish.
2. DRAFT → PUBLISHED, and DRAFT or PUBLISHED → ARCHIVED. No restore. Hiding for a while is "unavailable".
3. Changing a price clears its confirmation. Typing a price never confirms it.
4. A price of zero is refused. Empty means unknown and is never shown as zero.
5. A product by the kilo has a price per kilo.
6. A sandwich or plate can be saved as a draft without choices. It can't be published from here until OPT.
7. A picture is a path inside this site. An outside address needs a separate approval.
8. An inactive category is refused for a new product, a move or publishing. A product already in one stays.
9. Fixed add-ons also show as normal products.
10. Archiving an extra warns with the number of linked products. A product in a live combo can't be archived.
11. The SKU (`PRD-XXXXXXXX`) and the slug are made once by the server and never change. An Arabic-only name gets `product-xxxxxxxx`.

### Contracts

`GET/POST /api/admin/products`, `GET/PATCH /api/admin/products/[productId]`, `POST …/[productId]/{verify-price,publish,archive}`. Types are in `src/shared/_types/admin-products.types.ts`, input rules in `src/shared/_schemas/admin-products.schema.ts`. Every change sends the `updatedAt` it started from; an old one gets 409 `PRODUCT_CHANGED`.

- **Missing price:** `kind: "FIXED", basePrice: null, priceVerified: false, status: "DRAFT"`. The admin sees that the price is unknown, and confirming and publishing are both refused.
- **Choices:** `kind: "SANDWICH", pricingType: "VARIANT", variantType: "BREAD", basePrice: null`, with `variants: [{ price: "40.00", priceVerified: true }, { price: null, priceVerified: false }]`. Each price is the full price of that choice. The admin sees 40 and "needs checking".

### Checklist

| ID | State | Evidence | Next |
| --- | --- | --- | --- |
| 01A | verified | Audit, corrections above | 01B |
| 01B | verified | Decisions and contracts above | 02A, 03A |
| 02A–02B | verified | API tests: stable SKU and slug, Arabic-only and repeated names, extra fields ignored | 03A |
| 03A–03B | verified | API tests: search, filters, ties, totals, missing session, forbidden accounts | 04A |
| 04A–04B | verified | UI tests and browser: pages, filters, back and forward, no matches | 05A |
| 05A–05B | verified | API and UI tests: no categories, inactive or missing category | 06A |
| 06A–06B | verified | API tests and browser: draft created, errors keep the input, saved screen | 07A |
| 07A–07B | verified | API and UI tests: decimals, zero, per kilo, choices kept as they are | 08A |
| 08A–08B | verified | API tests and browser: stale copy refused, latest version loaded, filters kept | 09A |
| 09A–09B | verified | API tests and browser: cancel, archive, publish, unavailable, price change | 10A |
| 10A | verified | Browser journey on a temporary database, 360 to 1440 px, Arabic and English | 10B |
| 10B | verified, two older test files fail | See below | Independent review |

### Checks

- `npm test`: 589 of 591 pass. `catalog.test.mjs` and `customer-menu.test.mjs` crash while loading `next/navigation`. The same happens on a clean copy of `a5523d7`, with Node 22.15.0. With `node --require next/navigation` all 28 of their tests pass.
- Products: 35 API tests and 18 UI tests pass. `npx next typegen`, `npx tsc --noEmit` and `npx eslint src tests` are clean.
- `npm run build` passes in a separate copy, on an in-memory database and without any `.env` file.
- On that production build the customer menu showed each change on the next read: publish, new price, confirm, unavailable, move and archive. A product archived while in a cart shows as no longer on the menu and leaves the total.
- Browser: `/admin/menu`, the new page and the edit page at 360, 390, 414, 768 and 1024 px in both languages, no sideways scroll of the page and no overlaps. 1440 px was checked by eye.

### Follow-up: old prices, test loading, build and speed (2026-12-30)

| ID | State | Evidence |
| --- | --- | --- |
| 01 Baseline | verified | The form refused a new name on a 91.75 product. Both test files failed alone and together. The old version was built and timed first |
| 02 Old prices | verified | API and UI tests, and a browser save and reload: 91.75 and its confirmation stay |
| 03 Test loading | verified | `catalog` 15 and `customer-menu` 13 pass, alone and in the full run |
| 04 Checks and build | verified | See below |
| 05 Speed audit | measured, nothing optimized | See below |

- **Old prices:** the form accepts the saved price as it is, and the client leaves out a price that didn't change. The API is as strict as before: it refuses any sent fraction.
- **Test loading:** Node 22.15 breaks when an import reaches a CommonJS file that requires an ES module, which `next/navigation` does with `@swc/helpers`. `tests/setup.mjs` now loads it with a plain `require` first.
- **Checks:** `npm test` 621 of 621, none skipped or cancelled. Products: 37 API and 19 UI tests. Typegen, `tsc --noEmit`, ESLint on `src tests` and `git diff --check` are clean. `npm run build` and `next start` work in a separate copy with an in-memory database and no `.env`.
- **Speed** (that build, 120 products, 15 warm requests per page, median of the full response): customer pages 4 to 9 ms, admin pages 26 to 30 ms, products API 7 to 14 ms. The same before and after the fix. The database was in the same machine, so this says nothing about a remote one.
- **Database round trips per request:** customer pages 0 when cached, `/admin/menu` 7, products list API 10, categories 4, notifications 7. Each one costs a full trip to a remote database.

### Known limits

- The tests use PGlite with one connection, so two admins saving at the same instant were not tested on a real PostgreSQL.
- If the answer to "save" is lost, the draft may exist already. The form says to check the list before trying again.
- The list doesn't update by itself when another admin changes something, and an open customer tab changes on its next load.
- Prices are whole pounds only, so the admin form and API refuse 91.75. The menu, cart and checkout all round with `applyDiscount`, so their totals match. A price with piasters saved before this rule still shows rounded until someone changes it, and editing the other fields keeps it as it is.
- On a tablet the table scrolls sideways, like Orders. Below 768 px it becomes cards.

### OPT: choices, extras, pictures and publishing

Started from a clean `feat/adminMenuEdit` at `51d37d3` with 621 of 621 tests. Osama approved the inline flow on 2026-12-30. It replaces decisions 1, 6 and 7 above.

**Decisions**

1. All prices are typed in the form. There is no publish window. Save as Draft, Save and Publish, Cancel.
2. One click on Save and Publish saves, confirms the prices on sale that the admin sees, and publishes. All or nothing.
3. A published product has one button, Save Changes. It confirms only the prices changed in that save, and never unpublishes. Hiding is still "unavailable".
4. Pictures: a path inside this site, or our own public Supabase bucket `images`. No other host.
5. The last choice on sale of an available published product can't be turned off or archived. A choice in a live combo can't either.
6. Adding a choice with an archived choice's name brings that row back, its price needs a new confirmation. Renaming another choice to that name is refused.
7. Only a published fixed add-on with a confirmed price can be linked. An old link stays, with a warning, when its extra isn't ready.
8. An extra can be added, renamed or repriced from the product form, in a window (`product-extra-dialog.tsx`). It uses the same products API and is saved right away, for every product that offers it. A new one is published with its price confirmed, in the category of the other extras unless the admin picks another, and is ticked for the open product, which still has to be saved.
9. A sandwich has one-click breads: Fino, Kaiser and Baladi. Each adds a normal choice that only needs its price.
10. The same window can add an extra to every product: `POST …/[productId]/link-all` with an optional `exceptId`. All that aren't archived or add-ons themselves, last in each list, once each, and their `updatedAt` moves. Products added later pick their own. The product whose form is open is left out, its form ticks the extra instead.
11. The chosen extras are ordered by dragging a handle, with a mouse, a finger or the keyboard (`product-extras-order.tsx`), on `@dnd-kit/core` like the Operations Board. The choices still use arrows.
12. `displayOrder` in the products API is the real place in the category, from 1. Saving one puts the product there and renumbers the others, without moving their `updatedAt` (`product-order.service.ts`). A new product starts at 1, a new extra from the window goes last. Drafts and unavailable products have places too. The form sends it only when the admin changed it. Every change to products takes one advisory lock, so two admins can't block each other.
13. In the list a draft is a faded row, and "Draft" shows next to its name on hover, focus, or always on a touch screen. A published product has no label, only "Unavailable" when it is.
14. A category can be added from the product form, in the same window as the categories page (`CreateCategoryDialog`). It's saved right away and picked for the product, and nothing typed is lost.
15. A new product starts as available in the form. The API still needs `isAvailable: true` to be sent.

| State | What the customer sees | Buttons |
| --- | --- | --- |
| Draft | Nothing | Save as Draft, Save and Publish, Archive |
| Published, available, active category | The product. A choice without a confirmed price shows no price and can't be ordered | Save Changes, Archive |
| Published but unavailable, or inactive category | Nothing | The same |
| Archived | Nothing, old orders stay | None |

**Contracts**

- `variants` and `extraIds` are optional. Not sent means untouched, `extraIds: []` unlinks all. A sent `variants` names every choice that stays, in order, and `archivedVariantIds` names the rest. Without `price` a saved choice keeps its price, piasters too.
- `POST /api/admin/products/publish` creates and publishes. `POST …/[productId]/publish` takes `{ updatedAt, product? }`; without `product` it works as before. Only these two read `confirmedPrice`, and it has to equal the saved price. A normal POST or PATCH never confirms or publishes.
- `GET …/extras` lists what can be linked. Only a single product's answer has `extras`, the list doesn't.
- `POST …/images` takes the raw JPEG or PNG, up to 4 MB. It needs `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SECRET_KEY`, and answers 503 without them.
- The server opens the whole picture with `sharp` and stores a new WebP made from its pixels, so EXIF and anything after the picture are gone. See the images follow-up below. A damaged file answers 415. Over 4000 pixels on a side, or over 4 MB before or after, answers 413. A PNG that lost only its end mark still opens, and is stored whole.
- Every change moves `updatedAt`, even when only a choice or an extra changed.

Examples: a sandwich draft can have `{ nameAr: "فينو", price: null }`. A plate is publishable when every size on sale has a price, and a size without one is unavailable. A published fixed product whose price goes from 45 to 50 stays published, and Save Changes confirms the 50.

| ID | State | Evidence | Next |
| --- | --- | --- | --- |
| 01A–01B | verified | Audit, decisions and contracts above | 02A |
| 02A–02B | verified | API tests: ids of another product, denied accounts, cookie and bearer | 03A |
| 03A–03B | verified | API tests: swap names, reorder, archive, combo, last choice, old orders | 04A |
| 04A–04B | verified | API tests: links, stale copies, rollback of a late failure, old callers | 05A |
| 05A–05B | corrected after review | The first version only read the first bytes, and its tests used 7 and 9 byte samples. Now the tests use real, cut, damaged and huge pictures, and nothing bad reaches the storage. Also the whole path in a browser with a fake local storage: resize, upload, retry, failure, broken picture | See the images follow-up below |
| 06A–06B | verified | API tests: every kind, forged fields, piasters, inactive category | 07A |
| 07A–07B | verified | UI tests and a browser: draft, publish, three quick clicks send one request, reorder, archive, stale copy, lost response, cancel | 08A |
| 08A–08B | verified | List, filters kept on add, open and cancel, the customer page shows the new price right after saving | 09A |
| 09A–09B | verified | 655 of 655 tests. Arabic and English in a browser, widths 360, 390, 414, 768 and 1440 between them, no sideways scroll where measured | 10A |
| 10A–10B | verified | `git diff --check`, tsc, ESLint, and an isolated production build without `.env`, with 120 products and with none | Independent review |

**Not covered**

- Two admins saving at the same moment on a real PostgreSQL. The tests use PGlite, which has one connection.
- Saving a new product twice after a lost response. The form says to check the list first. A real fix needs a key in the database, so a schema change.
- An uploaded picture stays in the storage when the save after it fails for good, or when it's replaced later. Nothing deletes it.

### Follow-up: the `images` bucket and WebP (2026-12-30)

| ID | State | Evidence |
| --- | --- | --- |
| IMG-01–02 Bucket and URLs | verified | One constant, `imageBucket`. API tests: other buckets, other hosts and old addresses are refused, local paths work |
| IMG-03 WebP | verified | Tests: wide, tall, turned, small, clear background, noise. 38 menu photos measured |
| IMG-04 Upload and saving | verified with a fake storage | API tests, and a browser: choose, save, reopen, product page and menu card through `/_next/image` |
| IMG-04B Deleting replaced photos | deferred | See below |
| IMG-05 Checks | verified | `npm test` 656 of 656, typegen, tsc, ESLint, `git diff --check`, isolated build without `.env` |
| IMG-06 One real upload | verified, test photo deleted | A drawn photo went through the product form to the real bucket, with a temporary database: 82 KB JPEG to 11 KB WebP, 1200 × 800. It opened without signing in, and showed on the admin page, the product page and the menu card. Then only that file was deleted, and the storage answers `not_found` |

**What is stored:** `images/products/<uuid>.webp`, at most 1200 × 1600, never made bigger. Quality starts at 80. Over 300 KB it tries 72, then 65, then 65 at 1000 × 1333, and keeps that last one whatever its size. JPEG and PNG are still the only files an admin can send. The browser shrinks to the same size first, so the picture is resized once.

**Measured:** 38 photos in `public/images/products`, 7,419 KB to 4,204 KB, 43% less. Average 111 KB, from 55 to 238 KB, all at quality 80. At that size 1,000 photos need about 110 MB.

**Setup**

- `NEXT_PUBLIC_SUPABASE_URL` is read by `next build` and by the browser code, so changing it needs a new build, or a restart of `npm run dev`.
- `SUPABASE_SECRET_KEY` is read by the server only, when it runs. It's sent in the `apikey` header, not as a Bearer token.
- The bucket has to be public and allow `image/webp`. Without it Supabase refuses the upload and nothing is saved. It was read with the key: public, 4 MiB, JPEG, PNG and WebP.
- On 2026-12-30 the local `.env` had the key but not `NEXT_PUBLIC_SUPABASE_URL`, so the upload button stays off until it's added.
- A deleted photo can still open from Supabase's CDN for a while.

**Why replaced photos aren't deleted:** nothing in the database says which files this form uploaded, others may use the bucket, and another product can start using a photo between the check and the delete. A safe way needs a schema change.

### Follow-up: repeated English names, and main merged in (2026-12-30)

- **Report:** publishing a second product with the same English name sometimes answered 409 `CATEGORY_UNAVAILABLE`, with the category active.
- **Cause:** the test database, not our code. PGlite is one connection, and with several open at once it mixes up their answers; sign-in got a wrong 401 the same way. The same build and requests work on PostgreSQL 17 (34 products, 8 of them saved at the same moment, each with its own slug and SKU), and on PGlite one connection at a time. No product code changed.
- **Tests added** in `admin-product-options.test.mjs`: sharing a name when publishing directly, from a draft, after the first is archived and at the same moment, and a category that is off or missing still refuses.
- To run the built app on PGlite, let one connection through at a time, or use a real PostgreSQL.
- `main` at `f041432` (Operations Board and drag and drop, sections 11 to 14) is merged into this work as a **pending merge, not committed**.
- **Checks on the merged files:** `npm ci` with the merged lockfile, typegen, `tsc`, ESLint and a production build are clean. `npm test`: the first run had 683 of 684, the next two had 684 of 684. The one that failed, "a refusal in one tab keeps the key" in `checkout-ui.test.mjs`, expects the first of two requests to arrive first. Neither side changed that file.
- **In a browser, on a temporary PostgreSQL:** on the board, a drag accepted an order and another gave it to a driver. Page numbers, a WebP upload to a fake storage, a new price, extras, a stale copy, archiving and a customer order work too. Sections 11 to 14 still have their own manual checks open: touch, keyboard, reassigning and two admins.

---

## 11. Admin Operations Board

Branch `feat/admin-operations-board`. **Uncommitted and not tested:** no tests, type check, lint, build or browser check ran (the task said not to).

- **Pages:** `/admin` is the board and the admin landing page. `/admin/orders` is the table. Each has a button to the other. `/admin/analysis` is reserved, not built.
- **UI:** `admin/page.tsx` (guard with `getAdmin`), `admin/_components/` (`operations-board`, `orders-column`, `order-card`, `board-skeleton`), `admin/_utils/operations-board.utils.ts` (columns and sorting), `admin/_types/`.
- **API:** no new endpoint. `GET /api/admin/orders` takes an optional `createdWithin=24h`, counted from the database's current time on `createdAt`. Without it nothing changes. The response is the same.
- **Data:** `useBoardOrders` reads every page (100 each) and joins them by id. Key `["admin", userId, "orders", "list", "board"]`, so order actions refresh it. The table and the board share the polling settings in `use-admin-orders.ts`.
- **Columns:** pending, in progress and out for delivery show the oldest first; delivered and failed the newest first. Cancelled and rejected are left out in the browser.
- **Also changed:** `className` on the shared `OrderStatusBadge`; the breadcrumb of `/admin` says "Operations board"; `Admin.Board` messages.

### Known limits

- An order older than 24 hours is not on the board, even if it is still pending. The table has it.
- "Newest first" for delivered and failed means newest **created**. The list response has no delivery time.
- Each refresh makes one request per 100 orders, cancelled and rejected ones included.
- "Back to orders" on an order opened from the board goes to the table. The browser's Back returns to the board.
- The sidebar's "Demo environment" box still says the figures are samples, but the board shows real orders.

---

## 12. Operations Board Drag & Drop — TASK 01

Branch `feat/operations-board-dnd`. **Uncommitted and not verified:** no tests, type check, lint, build, dev server or browser check ran (the task said not to). Section 11 is merged (PR #40).

**What it does:** cards can be picked up and dropped on an allowed column, with visual feedback. A drop changes nothing: no request, no cache write, and the card goes back.

### Files (in `src/app/[locale]/(admin)/admin/` unless noted)

- New: `_components/board-dnd.tsx` (DndContext, columns, announcements), `_components/draggable-order-card.tsx`, `_components/order-drag-overlay.tsx`, `_hooks/use-board-dnd.ts` (sensors, snapshot, click guard, sideways scroll), `_utils/board-transitions.utils.ts`.
- Changed: `_components/operations-board.tsx` (loading and error only now), `orders-column.tsx` (droppable, holds the `li`), `order-card.tsx` (`memo`, takes link props, `draggable={false}`), `_types/operations-board.types.ts`, `messages/{ar,en}.json` (`Admin.Board.dnd`), `package.json`, `package-lock.json`.

### Dependency

`@dnd-kit/core` 6.3.1 (installed with `--ignore-scripts`). No sortable preset. `@dnd-kit/utilities` comes with it and isn't used directly. Docs: https://dndkit.com/legacy/api-documentation/context-provider/dnd-context, /legacy/api-documentation/draggable/use-draggable, /api-documentation/draggable/drag-overlay, /api-documentation/sensors.

### Allowed moves

| From | To | Action |
| --- | --- | --- |
| `PENDING` | `IN_PROGRESS` | `accept` |
| `IN_PROGRESS` | `OUT_FOR_DELIVERY` | `assign` |
| `FAILED_DELIVERY` (open failure only) | `OUT_FOR_DELIVERY` | `reassign` |

**Failed cards can't be dragged yet.** The list response has no latest attempt `status` or `resolution`, so an open failure looks the same as a closed one. `getBoardTransition(status, isFailureOpen)` allows it once that is known.

### Click, touch and keyboard

- Mouse: a drag starts after 8 px. Less than that is a click and opens the order.
- Touch: hold for 250 ms (up to 8 px of movement). A swipe scrolls. No drag handle.
- Keyboard: Space picks up, left and right arrows move between allowed columns, Space or Enter drops, Escape or Tab cancels. Enter on a card still opens the order.
- dnd-kit hides the click that can follow a drag from React only, so `use-board-dnd.ts` also stops the browser from following the link.

### Polling

Polling keeps running. While a card is held, the board draws the orders and the error banner as they were at pick up. The copy is dropped on drop or cancel, and React Query's cache is never written. After a 401 or 403 the data is cleared, which removes the whole drag board and its copy. A window resize or a hidden tab cancels the drag.

### Known limits

- dnd-kit reads scroll positions left to right. The board's sideways scroll is done by hand for pointer and touch. With a keyboard, in Arabic, on a screen narrow enough to scroll, a column can stay off screen.
- The card lists don't auto-scroll during a drag, the drop target is the whole column.
- The board's notice still says the columns are for viewing only.

### For TASK 02

- Pass `onOrderDrop` to `BoardDnd`. It gets `{ orderId, from, to, action }` (`BoardDrop`).
- Open the existing accept, assign and reassign flows with their confirmation. Don't move cards before the server answers.
- Check the fresh order still has status `from`; it can change while the card is held.
- Reassign needs the latest attempt id (`expectedAttemptId`) and whether it is still open, from the order details or a new list field.
- Update the board's notice text and the "status has not changed" announcement.

### Manual checks

- [ ] Click opens the order; a drag, and Escape in the middle of a drag, don't.
- [ ] Only the two allowed targets light up; delivered, out for delivery and failed cards don't drag.
- [ ] A drop returns the card and sends no request (Network tab).
- [ ] Phone: swipe scrolls the list and the board; hold picks up; no link preview menu.
- [ ] Narrow screen in Arabic and English: the board scrolls at both edges during a drag.
- [ ] Keyboard and screen reader: instructions and messages, focus stays on the card, Enter opens.
- [ ] Hold a card for over 10 seconds while another admin changes orders: nothing moves until release.
- [ ] Reduced motion: no tilt and no slide back.

---

## 13. Operations Board Drag & Drop — TASK 02

Same branch, on top of TASK 01. **Uncommitted and not verified:** no tests, type check, lint, build, dev server or browser check ran (the task said not to). This replaces section 12 where it says a drop changes nothing, failed cards can't be dragged, and the notice is view only.

**What it does:** a drop opens a dialog. The card moves only after the server saved the change and the board loaded again.

| Drop | Dialog | Sends |
| --- | --- | --- |
| Pending → In progress | `accept-order-dialog` (new) | `accept` |
| In progress → Out for delivery | the existing `DriverDialog` | `assign` |
| Failed delivery → Out for delivery | the existing `DriverDialog` | `reassign` with `expectedAttemptId` |

- **The details page had no accept confirmation**, it accepts with one click and still does. The board's confirmation is new.
- **Check first:** each drop loads the order details again. The action must be in `getOrderActions`, the same rule as the page's buttons. All failed cards can be picked up, a closed failure is refused after the drop with the existing message.
- **Reused:** `useAdminOrderActions` (no double sending, refresh of details and lists), `adminOrderDetailsOptions`, `DriverDialog` and its picker, `getOrderActions`, `getOrderActionProblem` and the existing `Actions` messages. No API, service or schema change.
- **Moved:** the choice of the error message is now `getProblemMessage` in `orders/[orderId]/_utils/order-actions.utils.ts`, used by `order-actions.tsx` and the board. The page should behave as before.
- **Cancel** (button or Escape) sends nothing. It's blocked while a request is on its way.
- **Success:** the dialog closes and a toast says what happened.
- **Refused driver:** the dialog stays, to choose another. **Changed by someone else:** the dialog closes with a toast and the board reloads. **No answer or server error:** the dialog stays with the message; if the order couldn't be reloaded, only "Check the order" is offered.
- **Lost access (401/403):** the board is cleared and a toast says why.

### Files (in `src/app/[locale]/(admin)/admin/` unless noted)

- New: `_components/board-action-dialog.tsx`, `_components/accept-order-dialog.tsx`, `_hooks/use-board-action.ts`.
- Changed: `_components/operations-board.tsx` (holds the dropped card), `order-card.tsx` (`data-order-id`, for focus), `_hooks/use-board-dnd.ts` (the click guard only blocks links), `_utils/board-transitions.utils.ts` (`getDropRefusal`), `_types/operations-board.types.ts`, `orders/[orderId]/_components/order-actions.tsx`, `orders/[orderId]/_utils/order-actions.utils.ts`, `messages/{ar,en}.json`.

### Known limits

- A closed failed delivery still looks draggable. Fixing it needs the latest attempt in the list response.
- A failure closed by another admin while the dialog is open is found when you confirm, not before.
- Rejecting, cancelling and closing a failure stay on the order's page.
- The board shows the last 24 hours only, so an older order can't be dragged.

### Manual checks

- [ ] Accept: confirm moves the card right away; Back and Escape change nothing.
- [ ] Assign: choose a driver, the card moves; a busy driver is refused and the dialog stays.
- [ ] Reassign an open failure; a closed one shows the message and doesn't move.
- [ ] Change the order in a second tab while the dialog is open.
- [ ] Offline before confirming: a message, no move, "Check the order" works when back.
- [ ] The details page still accepts, assigns, rejects and cancels as before.
- [ ] Both languages, keyboard only and on a phone.
- [ ] `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.

---

## 14. Operations Board Drag & Drop — TASK 03

Same branch, on top of TASK 02. **Tests written but not run.** No type check, lint, build, dev server or browser check ran either (the task said not to).

### Fixed

- **Order left the board:** an open dialog treated a missing order as unchanged. It now closes with a message. No data at all (loading, lost access) still means "unknown", and a failed refresh keeps the last data.
- **Changed while held:** the drop is checked against the latest board before a dialog opens.
- **Second send:** the confirm button could be pressed again while the dialog faded out after a success.
- **Closing dialog:** it flashed "Checking the order…".
- **Stuck drop:** an old cached "not found" could keep the dialog from ever opening.
- **Offline check:** an endless spinner, now "couldn't check".
- **Saved but board not refreshed:** the success message now says so.

### Other admins

The server decides (`409`, `401`, `403`), nothing is retried. On the screen, `getDropEnd` closes the dialog when the board or the details show another status, a closed failure, a newer attempt, a missing order or lost access. A refused driver keeps the dialog open.

### Polling

No change to polling. Data keeps loading during a drag, the board draws the copy from pick up, and shows the latest data right after. A saved action cancels an older poll and loads again.

### Files (in `src/app/[locale]/(admin)/admin/` unless noted)

- Changed: `_utils/board-transitions.utils.ts` (`getBoardDrop`, `getBoardChange`, `getDropEnd`), `_hooks/use-board-action.ts`, `_hooks/use-board-dnd.ts`, `_components/operations-board.tsx`, `_components/board-dnd.tsx`, `_types/operations-board.types.ts`, `messages/{ar,en}.json` (`Admin.Board.actions.left`).
- New: `tests/operations-board.test.mjs`.

### Known limits

- A failure closed or repeated by another admin doesn't change the card, so an open dialog learns it on confirm or when the window gets focus again.
- The driver list doesn't poll. A driver who became busy is refused on confirm.
- There is no browser DOM in the tests: mouse, touch and keyboard sensing, toasts, focus and the fade-out guard need a manual check.

### Manual checks

- [ ] Two browsers: drag a pending order, accept or reject it in the other, then drop.
- [ ] Open the assign dialog, assign in the other browser, wait for the next refresh.
- [ ] Reassign dialog open, close the failure in the other browser, confirm.
- [ ] Choose a driver, give them another order in the other browser, confirm.
- [ ] Sign out or remove the admin role in another tab, then confirm.
- [ ] Double-click confirm, also while the dialog is closing: one request in the Network tab.
- [ ] Offline before the drop, and between confirm and the answer.
- [ ] Start a keyboard drag, click a sidebar link, come back: no card left floating.
- [ ] `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.

---

## 15. Admin Customers Management — TASK 01: Listing API

**Written, not tested.** No tests, type check, lint, build, server or database command ran (the task said not to). Backend only.

### Endpoint

`GET /api/admin/customers`, admins only (`requireAdmin`). `Cache-Control: private, no-store` on every answer. `401`, `403`, `400` with `fields`, `500`.

| Parameter | Rules |
| --- | --- |
| `page` | default 1 |
| `limit` | default 10, at most 100 |
| `search` | name, email or phone, part of the text, any case, trimmed, at most 100 |
| `status` | `ACTIVE` or `SUSPENDED`, omitted for all |

```json
{
  "success": true,
  "data": [
    {
      "id": "…", "number": 1, "name": "…", "email": "…", "phoneNumber": null,
      "accountStatus": "ACTIVE", "ordersCount": 0, "lastOrderAt": null,
      "createdAt": "2026-12-30T10:00:00.000Z"
    }
  ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false },
  "statistics": { "totalCustomers": 1, "activeCustomers": 1, "suspendedCustomers": 0 }
}
```

### Rules

- **Customer:** has the role `user` (also inside `"user,admin"`) and isn't archived.
- **Suspended:** `banned` with no end date, or one that hasn't passed. Everyone else is active, ended bans included.
- **Statistics:** all customers, whatever the parameters. `activeCustomers` is the total minus the suspended.
- **Order:** newest account first, then the higher number.
- **Queries:** one `RepeatableRead` transaction. `select` only, a relation count for `ordersCount`, one `groupBy` for the page's `lastOrderAt`, and counts in the database.

### Files

- New: `src/app/api/admin/customers/route.ts`, `src/features/admin-customers/` (`_schemas`, `_services`, `_types`).
- Changed: `src/lib/permissions.ts`. The role and ban conditions of `activeWithRole` are now `withRole`, `withoutActiveBan` and `withActiveBan`, and `isAccountBlocked` takes an optional time. Existing callers get the same results.
- Reused: `pageFields`, `getPagination` and `Pagination` from `admin-orders`.

### Known limits

- Search doesn't match Arabic spelling variants (`أ` and `ا`), Arabic digits or `+20` phone numbers, and `CUS-001` isn't searchable.
- No index helps the search or the newest-first order. Fine for a small customer list.
- An account that is both admin and customer is listed.

### To test

- Guest, customer, driver and banned admin are refused.
- Drivers, admins and archived accounts are left out; `"user,admin"` is in.
- Ended, running and endless bans, in rows, filter and statistics.
- A customer without orders; counts and last date with several.
- Search with `%` and `_`, search plus status, pages and ties.

## 16. Admin Customers Management — TASK 02: Table UI & API Integration

**Checked by the user**, who reported the listing page working before Task 03. Claude ran no tests, type check, lint, build or browser check.

### Page

`/admin/customers`: statistics cards, search and account status filter, table, pagination and the order records notice. There is no "Add customer" button, customers register themselves. The sidebar entry was already there.

### Behavior

- **URL:** `page` and `status` are in it, and Back and Forward follow them. The search text is **not**, so names, emails and phones stay out of the browser history (same rule as orders). A refresh clears the search.
- **Search:** waits 400 ms, at most 100 characters. A new search or filter goes back to page 1.
- **Query:** key `["admin", userId, "customers", "list", filters]`. The request is canceled when the key changes. No polling.
- **While loading:** another page of the same list keeps the old rows, faded. Another search or filter shows skeleton rows, and the statistics stay.
- **Errors:** a message with a retry button, and "—" in the cards without data. A `401` or `403` removes this admin's cached data.
- **Empty:** separate messages for no customers, no matches and a page past the end ("previous" goes to the last page).
- **Columns:** the id is `CUS-001` made from `number`. Missing phone or last order is "—". Dates use the restaurant's time zone, with the year only for older ones. Long names and emails are cut, the full text is in the title.
- **View button:** opens the details page (Task 03).
- **Phones:** the table scrolls sideways inside its own box.
- **Card captions:** the design's sample captions were replaced with real text (today's date, "can sign in and order"). "Can be reactivated" is kept from the design, but reactivating isn't built yet.

### Files

- New page: `src/app/[locale]/(admin)/admin/customers/` (`page.tsx`, `_components`, `_types`).
- New in `src/features/admin-customers/`: `_hooks` (query and URL filters), `_services/admin-customers-client.service.ts`, `_utils` (query keys, URL parsers, customer code).
- Changed: `messages/ar.json` and `messages/en.json` (`Admin.Customers`).
- Reused: `DataTable` and its pagination, `movePagination`, `hideDataOnAccessError`, `shouldRetry`, `searchDelay`, `pageFields`, `getAdmin`, `getRestaurantSettings`.
- The API, its service, permissions and the database schema were not changed by this task.

### To check

- Arabic and English, phone, tablet and desktop, no sideways scroll on the whole page.
- Search, filter, pages, Back and Forward, clear filters.
- A customer without a phone or orders, long names and emails, ids past 999.
- Offline, a failed request, and an admin who loses access while the page is open.

## 17. Admin Customers Management — TASK 03: Customer Details

**Reviewed by the user.** Claude ran no tests, type check, lint, build or browser check. Read-only.

### Endpoints

Both are admins only (`requireAdmin`), with `Cache-Control: private, no-store` on every answer. `[customerId]` is `User.id`. `401`, `403`, `400` for a bad id or page, `404`, `500`.

`GET /api/admin/customers/[customerId]`

```json
{
  "success": true,
  "data": {
    "id": "…", "number": 24, "name": "…", "email": "…", "phoneNumber": null,
    "accountStatus": "ACTIVE", "createdAt": "2026-12-30T10:00:00.000Z",
    "addresses": [
      { "id": "…", "label": "…", "formattedAddress": "…", "buildingNumber": null, "floor": null,
        "apartment": null, "landmark": null, "deliveryNotes": null }
    ]
  }
}
```

`GET /api/admin/customers/[customerId]/orders?page=1&limit=5` (`limit` 5 by default, at most 100)

```json
{
  "success": true,
  "data": [{ "id": "…", "number": 1042, "status": "PENDING", "createdAt": "2026-12-30T10:00:00.000Z" }],
  "pagination": { "page": 1, "limit": 5, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false }
}
```

### Rules

- **Eligibility:** the listing's own rule, role `user` (also inside `"user,admin"`) and not archived. Suspended customers open too. Anyone else is a `404`, on both endpoints.
- **Addresses:** the customer's current `Address` rows through `getCustomerAddresses`, oldest first like their account page. No map position or delivery fee in the answer.
- **Orders:** by `Order.customerId` only, every status, newest first then the higher number, one `RepeatableRead` transaction.

### Page

`/admin/customers/[customerId]`: header, then personal information, order history and saved addresses in one card, with the account card beside it (below it under `xl`).

- Profile and orders are separate queries, so changing the order page doesn't load the profile again. A failed order request leaves the profile on screen.
- "Back to list" keeps the list's page and status, which travel in the URL. The search text never does.
- An order row opens the existing order page. The order history page is local state, not in the URL.
- **Disabled, for later tasks:** edit details, reset password, temporary password, suspend, reactivate, archive. They can be focused, and say they aren't available yet.
- The breadcrumb reads Admin › Customers › Customer details, like an order's page. The design shows the name there.

### Files

- New: `src/app/[locale]/(admin)/admin/customers/[customerId]/`, `src/app/api/admin/customers/[customerId]/`, `src/features/admin-customers/_hooks/use-admin-customer.ts`, `customers/_components/account-badge.tsx`.
- Changed: `admin-customers` schema, types, service, client service, query keys and URL utils; the customers table (the View button is a link now); the breadcrumbs; both message files; a comment in `address.service.ts`.
- Reused: `requireAdmin`, `handleApiError`, `recordIdSchema`, `getPagination`, `getCustomerAddresses`, `getCustomerCode`, `OrderSection`, `DetailRow`, `useOrderFormat`, `getOrderHref`, `DataTablePagination`, `movePagination`, `hideDataOnAccessError`, `shouldRetry`.

### Known limits

- The order page's own back button goes to the orders list, not to the customer. The browser's Back returns to the customer.
- A search isn't in the URL. If it is lost, "Back to list" opens the same page number of the list without the search.
- A status is shown as text, as in the design, not as a badge.

### To test

- Guest, customer, driver and banned admin are refused on both endpoints.
- A driver's, an admin's, an archived and a missing id give `404`; a bad id gives `400`.
- Orders of another customer with the same name or phone don't show.
- No orders, more than 5, a page past the end; no addresses, only some address fields; no phone.
- Arabic and English, phone, tablet and desktop.

## 18. Admin Customers Management — TASK 04: Edit Customer Information

**Reviewed by the user. Not tested.** No tests, type check, lint, build, dev server, browser or database command ran (the task said not to). This changes a protected operation, so AGENTS.md section 5 still needs its tests.

### Endpoint

`PATCH /api/admin/customers/[customerId]`, `requireAdminMutation`, `Cache-Control: private, no-store`. `GET` is unchanged.

```json
{ "name": "…", "phoneNumber": "01012345678", "expected": { "name": "…", "phoneNumber": null } }
```

`name` and `phoneNumber` are only sent when changed, at least one of them. `expected` is what the admin saw, and is required.

`200`: `{ "success": true, "data": { "id": "…", "name": "…", "phoneNumber": "…" } }`

| Status | When |
| --- | --- |
| `400` | bad id, bad JSON, unknown field, wrong type, bad value, nothing to change |
| `401`, `403` | not signed in, not an active admin, untrusted origin |
| `404` | missing, archived, or not a customer |
| `409` `CUSTOMER_CHANGED` | name or phone differ from `expected` |
| `409` `CUSTOMER_NOT_EDITABLE` | the account has another role besides `user` |
| `415` | not `application/json` |

### Rules

- **Validation:** the sign-up, profile and checkout rules (`customerContactSchema`): name trimmed, at least 3; Egyptian mobile `01[0125]` and 8 digits. Names also refuse control characters. A phone can be added or changed, never removed. The form only checks the field that changed, so an old value doesn't block the other one.
- **Eligibility and concurrency:** one `updateManyAndReturn` whose `where` has the id, role exactly `user`, not archived, not the admin's own id, and the expected name and phone. So all of it holds at the moment of writing. Suspended customers can be edited.
- **Why not Better Auth:** `auth.api.adminUpdateUser` can't add these conditions to the write. `auth.ts` is unchanged; its name and phone hook doesn't run here, and the same rules are checked by the schema.
- **Orders:** only `User.name` and `User.phoneNumber` are written. `Order.customerName`, `Order.customerPhone`, `OrderAddress`, items, totals, events and saved addresses are not touched. New orders take the new values through checkout.
- **Cache:** the answer is put into the profile query, then the profile and all of this admin's customer lists are refreshed. Order history isn't. No optimistic update, no automatic retry.

### Dialog

- The form keeps the values it opened with. If the customer changes meanwhile, saving is blocked until "Load latest details", which replaces what was typed.
- It can't be closed while saving. Save is off until something changes.
- Only "Edit details" is enabled. The other five actions are still disabled.

### Files

- New: `use-update-customer.ts`, `edit-customer-dialog.tsx`, `edit-customer-form.tsx`.
- Changed: `admin-customers` schema, types, service, client service, query keys and `customer.utils.ts`; the `[customerId]` route; the account card, details component and its types; both message files; `service-error.utils.ts` (two conflict codes).

### Known limits

- The customer's own profile form has no conflict check. One they already had open can replace the admin's change.
- No history of who changed a profile.
- Accounts like `"user,admin"` still show an enabled button, since `GET` doesn't send the role. Saving explains why it's refused.
- Names have no maximum length, the same as sign-up.

### To test

- Guest, customer, driver, banned admin and an untrusted origin are refused.
- `role`, `email` and other fields give `400`; admin, driver, `"user,admin"` and archived accounts are not changed.
- Name only on a customer without a phone; removing a phone; two admins editing the same customer.
- Past orders keep the old name and phone, a new order gets the new ones.
- The list and its search show the new name; offline save; Arabic and English, phone and desktop.

## 19. Admin Customers Management — TASK 05: Account Lifecycle

**Written, not tested.** No tests, type check, lint, build, dev server, browser or database command ran (the task said not to). This changes protected operations, sign-in and checkout; its tests are in section 20. No schema change, migration or new package.

### States

| Status | Stored as |
| --- | --- |
| `ARCHIVED` (wins) | `archivedAt` set |
| `SUSPENDED` | `banned`, with no `banExpires` or one still ahead |
| `ACTIVE` | neither |

| Action | From | To | Writes |
| --- | --- | --- | --- |
| suspend | active | suspended | `banned: true`, `banReason`, `banExpires: null` |
| reactivate | suspended | active | all three cleared |
| archive | active, suspended | archived | `archivedAt: now`, the ban is kept |
| restore | archived | what the ban says | `archivedAt: null` |

### Endpoints

`POST /api/admin/customers/[customerId]/suspend`, `/reactivate`, `/archive`, `/restore`. `requireAdminMutation`, `Cache-Control: private, no-store`, strict body: `{ "expected": { "version", "status", "isSuspended" } }`, and suspend also takes `reason` (trimmed, 1 to 500).

`200`: `{ "success": true, "data": { "id": "…", "accountStatus": "SUSPENDED", "version": "2026-12-30T10:00:00.000Z" } }`

| Status | When |
| --- | --- |
| `400` | bad id or JSON, unknown field, missing or bad reason |
| `401`, `403` | not signed in, not an active admin, untrusted origin |
| `404` | missing, or not a customer |
| `409` `CUSTOMER_NOT_EDITABLE` | another role besides `user`, or the admin's own account |
| `409` `CUSTOMER_CHANGED` | the account differs from `expected` |
| `409` `CUSTOMER_INVALID_TRANSITION` | the status no longer allows the action |
| `409` `CUSTOMER_HAS_ACTIVE_ORDERS` | archive with orders still open |
| `415` | not `application/json` |

Changed `GET` answers: the list takes `status=ARCHIVED` (without a status, archived ones are left out, and the statistics never count them). One customer and their orders now open when archived too, and the customer has `suspension`, `archivedAt` and `canManage`. The role itself isn't sent. `PATCH` still gives `404` for an archived customer.

### Sessions

- Every action deletes all of the customer's sessions in the same transaction as the change, so cookies and Bearer tokens on every device stop together. Reactivate and restore do it too.
- Sessions are only in the database (no cookie cache or secondary storage), and every protected request checks ban and archive again.
- New in `auth.ts`: `session.create.after` reads the account again and removes a session saved while it was being closed. No change to providers, plugins, trusted origins or tokens.

### Active orders

`PENDING`, `IN_PROGRESS`, `OUT_FOR_DELIVERY`, and `FAILED_DELIVERY` without a `CLOSED` attempt block archiving. `DELIVERED`, `REJECTED`, `CANCELLED` and closed failures don't. No order is changed.

### Concurrency

- Each action locks the customer's row (`FOR UPDATE`), then reads and checks it. Two admins, or archive against reactivate, run one after the other and the second gets a `409`. Role changes and profile edits wait too.
- `placeOrder` now takes a shared lock on the customer and checks the account inside its transaction. Either the order is saved first and archive sees it, or the order is refused (`ACCOUNT_NOT_ACTIVE`, `422`).

### Outdated confirmations

Added after review: a dialog opened on a suspended customer could still archive them after they were reactivated in another tab.

- **Version:** `User.updatedAt` as an ISO date with milliseconds, sent by the details `GET` as `version`. No schema change.
- **Server:** after the row lock, `expected` is compared with the saved version, the status now, and whether a ban is running now. Any difference gives `409 CUSTOMER_CHANGED` before anything is written or any session is removed. The last two catch a temporary ban that ended without the row changing, also on an archived account.
- **Dialog:** keeps a copy of the account from the moment it opened, and shows that copy, including its status. A background refresh never replaces it.
- **Conflict:** when the server refuses, or a refresh already shows a change, the confirm button goes away and the profile and lists are refreshed. "Review latest details" takes the new copy and empties the form, so it has to be confirmed again.
- **Edit details:** `PATCH` now also answers with `version`, `accountStatus` and `suspension`, so the cache doesn't keep an old version, or a new one next to an old status.
- Any change to the user row refuses the action, also one that has nothing to do with the status, such as a new name.

### Page and cache

- Archive asks for a checkbox. Restore shows the status it will come back with. No dialog closes while saving.
- After a lost or failed answer, "Check the account" reloads it before anything can be sent again.
- Archive and restore drop this admin's cached lists, so nobody shows in the wrong one. Suspend and reactivate refresh them. The profile is updated from the answer, order history isn't loaded again. No automatic retry or polling.
- Archive goes back to the list with its page and status.

### Files

- New: the four routes; `use-account-action.ts`; `account-action-dialog.tsx`, `account-action-form.tsx`, `customer-account-notice.tsx`.
- Changed: `admin-customers` schema, types, service, client service and `customer.utils.ts`; the `[customerId]` route; account badge, account card, details, edit dialog and types; `auth.ts`; `place-order.service.ts`; checkout's `place-order.utils.ts`; `service-error.utils.ts`; both message files.

### Known limits

- The version only moves when the row is saved through Prisma, which sets `updatedAt`. A change made by hand in SQL is only noticed if it changes the status or the ban.
- Better Auth's admin endpoints and its ended-ban clearing were dealt with in section 20.
- A request that passed the sign-in check just before a suspension or archive can still finish, for example saving an address. Only placing an order is checked again.
- Only the last suspension reason is kept, and there is no history of who did what.
- Restoring keeps a temporary ban's end date, so one that ended meanwhile comes back active.
- Reset password and temporary password were removed in section 20.

### To test

- Guest, customer, driver, banned admin and an untrusted origin are refused on all four endpoints.
- Admin, driver, `"user,admin"` and own account are not changed; wrong transitions give `409`.
- Old cookies and Bearer tokens fail after each action, and still after reactivate and restore; a suspended or archived account can't sign in.
- Archive with each order status, including a failed delivery before and after closing it.
- A dialog left open while another tab reactivates, suspends or renames the customer, and while a temporary ban ends; a missing or old `expected` gives `400` or `409` and keeps the sessions.
- Together: two admins; checkout against archive; sign-in against suspend. PGlite runs one connection, so the locks need a real PostgreSQL to be tried.
- Sign-up with an archived account's email is refused.
- Filter, statistics, dialogs, a lost answer, last row of a page archived; Arabic and English, keyboard, phone and desktop.

## 20. Admin Customers Management — TASK 06: Final corrections and tests

**The owner ran the tests afterwards: see section 21.** While writing this, no test, type check, lint, build, dev server, browser or database command ran (the task said not to). Only `node --check` (a syntax parse) on the new test files and `git diff --check`. No schema change, migration or new package.

### Fixed

- **Better Auth's admin endpoints** could ban, unban and edit customers around the customer rules.
- **Ended temporary ban:** the admin plugin clears it at sign-in without checking again as it writes, so it could undo a suspension saved in the same moment.
- **Password placeholders:** "Reset password" and "Set temporary password" are gone, with their three message keys. Forgot, reset and change password are unchanged.
- The "account changed" message now says another administrator changed it. The check itself is the one from section 19.
- The loading placeholder now shows four account buttons, not six.

### Auth changes (`src/lib/auth.ts`)

| Change | Why |
| --- | --- |
| `disabledPaths`: `/admin/remove-user`, `/admin/set-user-password`, `/admin/impersonate-user` | Nothing calls them. Customers are never deleted, admins don't manage passwords, and impersonation skips every account rule |
| `databaseHooks.user.update.before` refuses `/admin/ban-user`, `/admin/unban-user` and `/admin/update-user` when the target's role is `user` | Customers have their own endpoints. Drivers and admins have none, so these still work for them |
| An ended ban is cleared by our own conditional write before the plugin looks at it (moved in section 21) | The plugin then has nothing to write |

**Left on for your review:** `/admin/set-role` and `/admin/create-user` (the only way to make drivers and admins, the app has no page for it), and the list, get, permission and session endpoints. `set-role` can change a customer's role, and `create-user` can create any account.

Docs used: [options](https://www.better-auth.com/docs/reference/options#disabledpaths), [hooks](https://www.better-auth.com/docs/concepts/hooks), [database hooks](https://www.better-auth.com/docs/concepts/database#database-hooks), [admin plugin](https://www.better-auth.com/docs/plugins/admin). They don't cover the order of plugin hooks against ours, or ended bans; that part was read from the installed 1.7 code.

### Tests (110 new)

| File in `tests/` | Tests | Covers |
| --- | --- | --- |
| `admin-customers-list.test.mjs` | 11 | access, filters, search, pages, order, statistics |
| `admin-customer-details.test.mjs` | 10 | fields, 404 and 400, addresses, order history |
| `admin-customer-edit.test.mjs` | 11 | validation, who can be edited, stale form, snapshots |
| `admin-customer-accounts.test.mjs` | 23 | lifecycle, active orders, stale confirmations |
| `admin-customer-sessions.test.mjs` | 15 | sessions, sign-in, passwords, built-in endpoints, ended ban |
| `admin-customers-client.test.mjs` | 21 | URLs, cache, cancel, both mutations |
| `admin-customers-ui.test.mjs` | 11 | pages drawn in Arabic and English |
| `admin-customers-dialog.test.mjs` | 8 | double clicks, stale and lost answers, messages |

- Shared calls are in `admin-customers.helpers.mjs`.
- `helpers.mjs`: `send` is now exported.
- `auth.test.mjs`: "admin endpoints are for admins only" now bans a driver, because banning a customer there is refused on purpose.

### Known limits

- PGlite has one connection. These still need several connections on a real PostgreSQL: two admins at once, checkout against archive, sign-in against suspend, and sign-in's ended-ban clearing against suspend.
- The ended-ban tests replace internal Better Auth methods. An upgrade can break them, and they say so when it does.
- A request that passed the sign-in check just before a suspension or archive can still finish, for example saving an address. Only placing an order is checked again.
- The version is `updatedAt`, which Prisma sets. A change made by hand in SQL is only noticed if it changes the status or the ban.
- Only the last suspension reason is kept, and there is no history of who did what.
- Without a browser, the UI tests can't cover focus, keyboard, layout or a real click.

### Manual checks

- [ ] `npm test`, `npx next typegen`, `npx tsc --noEmit`, `npx eslint src tests`, `npm run build`.
- [ ] The account card has no password buttons, in Arabic and English, on a phone and a desktop.
- [ ] Open "Archive" on a suspended customer, reactivate them in another tab, confirm: nothing changes, the message shows, and "Review latest details" asks again.
- [ ] Suspend a customer who is signed in on another browser: they are signed out and can't sign in. Reactivate: a new sign-in works.
- [ ] Archiving is refused with an open order, and allowed once it is delivered, cancelled or closed. Restore brings back the earlier status.
- [ ] A customer can still use "forgot password" and change their password, and the email arrives.
- [ ] A driver can still sign in with a username.

---

## 21. Admin Customers Management — Final correction: ended-ban cleanup timing

**Written, not run.** The owner's last run was before this correction: **756 of 756 tests passed**, and TypeScript and ESLint passed. Since then only `node --check` on the changed test file and `git diff --check`. No schema change, migration or new package.

### Problem

The ban clearing added in section 20 ran in `hooks.before`, before the password was checked. A wrong password (`401`) still cleared an ended ban and moved `updatedAt`, also on archived accounts. The owner reproduced it with an integration check.

### Fix (`src/lib/auth.ts`)

- `hooks.before` is gone. The clearing now runs in `session.create.before`, which Better Auth only reaches after the password is verified.
- It sits in a small server-only plugin, `account-rules`, placed before `admin()`. Plugin database hooks run in `plugins` order and before ours, so this is the only place ahead of the admin plugin's own unconditional clearing. It has no endpoints, so `auth-clinet.ts` needs nothing.
- It is still one conditional write (`banned`, `banExpires` in the past, not archived), so a newer suspension is never overwritten.
- The archived check moved there too. Before, the admin plugin could clear an archived account's ended ban and only then was the sign-in refused.
- Every new session goes through it, so the change-password case listed in section 20 is covered as well.
- Sessions, cookies, Bearer tokens, revocation and `dropBlockedSession` are unchanged.

Docs: [plugins](https://www.better-auth.com/docs/concepts/plugins) (`id`, `init` returning options) and [database hooks](https://www.better-auth.com/docs/concepts/database#database-hooks). **Neither says in which order hooks run.** That was read from the installed 1.7.31 code (`context/helpers.mjs`, `db/with-hooks.mjs`). An upgrade could change it; the archived and newer-suspension tests are there to catch that.

### Tests added (`tests/admin-customer-sessions.test.mjs`)

- A wrong password on an ended ban, and on an archived account with one: `401`, every column and the sessions unchanged.
- The right password on an archived account (ended, permanent, running or no ban): `403`, nothing changed.
- A running ban: nothing changed, with the right and the wrong password.
- An ended ban: signs in, is cleared, and the new cookie and Bearer token work.
- Drivers still sign in by username.
- A suspension saved right after the password check stays. The older test, where it lands inside the admin plugin's read, is kept.

All of them run with email and username sign-in. Two older tests in that file now check more than before; none checks less.

### To check

- [ ] `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.
- [ ] A customer whose temporary suspension has ended can sign in.

---

## 22. Admin Delivery Drivers Management — TASK 01: Listing API and statistics

**Written, not tested.** No tests, type check, lint, build, server, browser or database command ran, and no tests were written (the task said not to). Backend only. No schema change, migration or new package.

### Endpoint

`GET /api/admin/drivers`, admins only (`requireAdmin`). `Cache-Control: private, no-store` on every answer. `401`, `403`, `400` with `fields`, `500`. For the management table only: driver options and delivery options are unchanged.

| Parameter | Rules |
| --- | --- |
| `page` | default 1 |
| `limit` | default 10, at most 100 |
| `search` | name, username, email, phone or driver number (`5`, `#5`, `DRV-005`). Part of the text, any case, trimmed, at most 100 |
| `status` | `ACTIVE`, `SUSPENDED` or `ARCHIVED`. Omitted: active and suspended |

```json
{
  "success": true,
  "data": [
    {
      "id": "…", "number": 1, "name": "…", "username": null, "email": "…", "phoneNumber": null,
      "accountStatus": "ACTIVE", "availability": "AVAILABLE",
      "activeCount": 0, "deliveredCount": 0, "failedCount": 0,
      "createdAt": "2026-12-30T10:00:00.000Z"
    }
  ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false },
  "statistics": { "totalDrivers": 1, "availableDrivers": 1, "suspendedDrivers": 0 }
}
```

### Rules

- **Driver:** has a `DriverProfile` and the role `driver` (also inside `"user,driver"`). `id` is the user id.
- **Status:** as for customers. Archived wins over suspended, and an ended temporary ban counts as active.
- **Availability:** `getDriverAvailability` with the number of `ASSIGNED` attempts. A suspended or archived driver is always `UNAVAILABLE`, their counts stay real.
- **Counts:** `DeliveryAttempt` rows by `driverId` and status, over all time. The order's status is never used, and `CANCELLED` attempts are not counted.
- **Statistics:** never archived drivers, and not changed by search, filter or page. `availableDrivers` needs an active account, `isAvailable` on and no `ASSIGNED` attempt.
- **Order:** newest `DriverProfile.createdAt` first, then the higher number. `createdAt` in the answer is that same date.
- **Queries:** one `RepeatableRead` transaction. `select` only, one `groupBy` for the counts of the page's drivers, and counts in the database.

### Files

- New: `src/app/api/admin/drivers/route.ts`, `src/features/admin-drivers/` (`_schemas`, `_services`, `_types`), `src/features/admin-orders/_utils/driver-number.utils.ts`.
- Changed: `admin-order-drivers.service.ts` uses `parseDriverNumber`, moved out of its search with the same behaviour. `getAccountStatus` in `admin-customers.service.ts` is now exported.
- Reused: `pageFields`, `isPageInRange`, `getPagination`, `accountStatuses`, `withRole`, `withActiveBan`, `withoutActiveBan`, `isActiveDriver`, `getDriverAvailability`, `requireAdmin`, `handleApiError`.

### Known limits

- No app code creates a `DriverProfile` yet, so only profiles added another way are listed.
- Nothing records a delivery as done or failed yet, so `deliveredCount` and `failedCount` stay 0 on real data.
- `availableDrivers` writes the availability rule as a database query. If the rule changes, change both.
- Search doesn't match Arabic spelling variants, Arabic digits or `+20` phone numbers. A plain number also matches phones that contain it.
- No index helps the search or the newest-first order. Fine for a small driver list.

### To test

- Guest, customer, driver and banned admin are refused.
- Left out: a driver role without a profile, a profile without the driver role. In: `"user,driver"`, a driver with no attempts.
- Ended, running and endless bans, and archived with a ban, in rows, filter and statistics.
- Off, busy, off and busy, and suspended with an order.
- A failed attempt that another driver delivered afterwards; withdrawn attempts.
- Each way to search, `%` and `_`, search plus status, pages, ties and bad parameters.
- `npm test` (the driver options search uses the moved parser), `npx tsc --noEmit`, `npx eslint src tests`.

## 23. Admin Delivery Drivers Management — TASK 02: Table UI and integration

**Written, not tested.** No tests, type check, lint, build, dev server or browser check ran, and no tests were written (the task said not to). TASK 01 was reviewed and verified by the owner before this. The API, its service, the schema and authentication are unchanged.

### Page

`/admin/delivery` (the existing sidebar link and breadcrumbs): three statistics cards, search and account status filter, a ten-column table, pagination and the registration notice.

- **Same rules as the customers list:** `page` and `status` are in the URL and follow Back and Forward, the search text is not. Search waits 400 ms and clears at once. A new search or filter goes back to page 1. No polling.
- **Query:** key `["admin", userId, "drivers", "list", filters]`, canceled when it changes, refreshed on window focus when stale (60 s). A `401` or `403` removes this admin's cached data.
- **While loading:** another page of the same list keeps the old rows, faded. Another search or filter shows skeleton rows, and the statistics stay.
- **Empty:** separate messages for no drivers, no matches, no archived drivers and a page past the end.
- **Table:** `DRV-001` from `number`, username or else email, "—" without a phone. Account and availability are the server's values. Digits are 0–9.
- **Disabled, for later tasks:** "Add driver" and every "View" button. They can be focused, and say they aren't available yet.
- **Different from the design:** real texts replace the sample captions and date. "Can be reactivated" is kept from the design, but reactivating drivers isn't built. Every row has "View".

### Files

- New page: `src/app/[locale]/(admin)/admin/delivery/` (`page.tsx`, `_components`, `_types`).
- New in `src/features/admin-drivers/`: `_hooks` (query and URL filters), `_services/admin-drivers-client.service.ts`, `_utils` (query keys, URL parsers).
- New, shared by the customers and drivers pages: `(admin)/_components/statistic-cards.tsx` and `account-filters.tsx`, with their `(admin)/_types`.
- Changed on the customers page, to use them with the same markup: `customer-statistics.tsx`, `customers-management.tsx`, `customers.types.ts`. `customers-filters.tsx` was removed.
- Changed: `messages/ar.json` and `messages/en.json` (`Admin.Drivers`).
- Reused: `DataTable` and its pagination, `AccountBadge`, `getDriverCode`, `movePagination`, `hideDataOnAccessError`, `shouldRetry`, `searchDelay`, `maxSearchLength`, `isPageInRange`, `getAdmin`, `getRestaurantSettings`.

### Known limits

- `use-drivers-filters.ts` follows `use-customers-filters.ts` closely. A change to the search or URL rules has to be made in both.
- The list doesn't update by itself, so an availability badge can be out of date until the page is focused or reloaded.
- The reason a button is off is in its tooltip and for screen readers, so a touch screen only shows it greyed out.

### To check

- `npm test` (the customers UI tests cover the moved cards), `npx tsc --noEmit`, `npx eslint src tests`.
- The customers page looks and filters as before.
- Arabic and English, phone, tablet and desktop: only the table scrolls sideways.
- Search, each status, pages, Back and Forward, clear filters.
- A driver without a username or phone, long names and emails, a suspended and an archived driver.
- Offline, a failed request, and an admin who loses access while the page is open.

## 24. Admin Delivery Drivers Management — TASK 03: Create driver accounts and keep drivers out of customers

**Written, not tested.** No tests, type check, lint, build, dev server or browser check ran. TASK 02 was reviewed by the owner before this. No schema change, migration or new dependency.

### Drivers are no longer customers

One condition (`isCustomer` in `admin-customers.service.ts`) now covers the lists, search, pagination, statistics, details, order history, editing and every account action: the role has `user`, doesn't have `driver` (whole role names), and there is no `DriverProfile`. Excluded accounts get `404`, also by direct URL.

- Other multi-role accounts, such as `"admin,user"`, behave as before. Checkout, Better Auth and driver assignment are unchanged, and no stored data changes.
- Editing a customer now locks the user row in a transaction first, so a driver profile added at the same moment can't slip past the check.
- **Legacy accounts** with a `DriverProfile` but no `driver` role are now in neither list. Nothing grants them a role. The built-in admin ban and update refuse them while their role is exactly `user`, so they need a manual data fix.
- **Tests updated on purpose:** `admin-customers-list` (one fewer account in lists, counts and pages), `-details`, `-edit` and `-accounts` (`"user,driver"` is now `404`). New: `admin-customer-eligibility.test.mjs`.

### `POST /api/admin/drivers`

Admins only (cookie or Bearer), trusted origin, JSON. `Cache-Control: private, no-store`.

- **Body:** `name`, `username`, `email`, `phoneNumber`, `password`. Any other field is refused. `confirmPassword` stays in the form.
- **`201`:** `{ success, data: { id, number, name, username, email, phoneNumber, createdAt } }`.
- **Errors:** `400` (with `fields` when a field is wrong), `401`, `403`, `409` `EMAIL_TAKEN` or `USERNAME_TAKEN`, `415`, `500`.

### How the account is made

- One nested Prisma write saves the `User` (role `driver`), its `credential` `Account` and the `DriverProfile`. It is one transaction, so there is no half account and nothing to clean up. Existing accounts are never changed.
- The password is hashed with Better Auth's own `password.hash`, and ids come from its `generateId`.
- No Better Auth endpoint is called, so no session or cookie is made and the admin stays signed in.
- Better Auth's `createUser` wasn't used: here the Prisma adapter saves the user and the password separately, and it can't make the profile.
- **The trade-off:** Better Auth's user hooks don't run for this write. The schema applies the same rules, and repeats the username plugin defaults (3–30, letters, digits, `.`, `_`, saved in lower case). If `username()` or the password limits in `auth.ts` change, change `createDriverSchema` too.
- Taken emails and usernames are checked first. The database unique constraints decide when two requests race.
- Docs used: https://www.better-auth.com/docs/concepts/database, https://www.better-auth.com/docs/plugins/username, https://www.better-auth.com/docs/concepts/hooks

### Dialog

"Add driver" on `/admin/delivery` opens it. Errors show under their fields, both password fields have a show button (the project had none), and it can't be closed while saving. The password is dropped from the form and the query cache on close.

After success, and after a failure that may have saved, the driver lists with their statistics, the delivery options and the driver picker options reload. Search and filters stay. Nothing retries by itself. After a lost answer, sending the same details again gets `409` if the first try worked.

### Files

- New: `_hooks/use-create-driver.ts` and `_utils/create-driver-errors.utils.ts` in `src/features/admin-drivers/`; `create-driver-dialog.tsx` and `create-driver-form.tsx` in `delivery/_components`.
- Changed: the drivers schema, types, both services and route; `delivery/page.tsx` and `_types`; `service-error.utils.ts` (conflict codes); `admin-customers.schema.ts` (`customerNameSchema` exported); `messages/ar.json` and `en.json` (`Admin.Drivers.Create` added, `addUnavailable` removed).

### Known limits

- The web sign-in form takes an email only. A driver can use email and password there; username sign-in works through `POST /api/auth/sign-in/username`.
- There is no driver dashboard yet, and "View" stays disabled.
- Better Auth's `/admin/create-user` and `/admin/set-role` can still make a driver role without a profile. Such an account is in neither list.
- Emails are compared in lower case, as Better Auth does. An email saved with capitals by other means wouldn't be caught.
- The new account may be hidden by the current search, filter or page.

### To check

- `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.
- Create a driver, then sign in with the email and with the username. The role is `driver`, admin APIs are refused, and the admin is still signed in.
- Guest, customer, driver, banned admin, a wrong origin and extra fields are refused.
- Taken email and username (also with capitals), two requests at once, and that a failure leaves no user, account or profile.
- Arabic and English, phone and desktop, keyboard only, closing while saving, offline.

## 25. Admin Delivery Drivers Management — TASK 04: Driver details and delivery history

**Written, not tested.** No tests, type check, lint, build, dev server or browser check ran, and no tests were written or changed (the task said not to). TASK 03 was reviewed by the owner before this. No schema, migration, dependency, authentication or assignment rule change, and no existing API response changed.

The TypeScript correction to Task 03 (`aria-invalid` on `InputGroupInput` in `create-driver-form.tsx`) was already in the file.

### Endpoints

Admins only, `Cache-Control: private, no-store`. `driverId` is `DriverProfile.userId`, never the DRV number.

- `GET /api/admin/drivers/[driverId]` → `{ success, data }`: `id`, `number`, `name`, `username`, `email`, `phoneNumber`, `accountStatus`, `availability`, `isAvailable`, `createdAt`, `archivedAt`, `suspension`, `activeCount`, `deliveredCount`, `failedCount`, `withdrawnCount`, `activeAssignments` (`attemptId`, `attemptNumber`, `orderId`, `orderNumber`, `assignedAt`).
- `GET /api/admin/drivers/[driverId]/history?page&limit` → `{ success, data, pagination }`. Each row has the assignment fields plus `attemptStatus`, `completedAt`, `failureReason`, `resolution`.
- **Errors:** `400` bad id or query, `401`, `403`, `404` no `DriverProfile` or no `driver` role. Active, suspended and archived drivers are all found.

### Rules

- **Counts:** the list and the details page share one function (`countAttempts`). An attempt counts for its own `driverId` and status, never the order's status. All time. Withdrawn (`CANCELLED`) attempts are never failures; see the correction below.
- **Availability:** the list and the details page share `toDriver`, so they can't disagree.
- **History:** one row per attempt, all four statuses, newest assignment first (then id), 5 per page, limit and page rules of the customer order history.
- **Active assignments:** every `ASSIGNED` attempt, read in the same transaction as the counts, apart from the history page.
- No customer name, phone or address is returned, and no failure or resolution notes.

### Page

`/admin/delivery/[driverId]`, opened by "View" in the list, which now works. "Back to list" keeps the page and status filter; the search text stays out of the URL. Profile and history load, fail and retry on their own. History rows and active orders open `/admin/orders/[orderId]`.

- **Account card:** edit, suspend, reactivate, archive (and restore when archived) are off, with the reason written under the heading. Reset and temporary password are left out on purpose.
- **Different from the design:** email added to personal information, a delivery history section, and "All time" instead of the sample period captions.

### Files

- New: `delivery/[driverId]/` (page, components, types), `api/admin/drivers/[driverId]/` (two routes), `admin-drivers/_hooks/use-admin-driver.ts`.
- Moved, now shared by the customer and driver pages: `customer-account-notice.tsx` → `(admin)/_components/account-notice.tsx`, `customer-problem.tsx` → `account-problem.tsx`, with `_types/account-details.types.ts`. `customer-details.tsx` and its types use them.
- Changed: the drivers service, client service, schema, types, query keys and URL helpers; `drivers-table.tsx`; `admin-breadcrumbs.tsx`; `statistic-cards.tsx` (a blue tone); `admin-customers.service.ts` (`getAccountState` and `accountStateSelect` exported); `messages/ar.json` and `en.json` (`Admin.Drivers.Details` added, `viewUnavailable` removed).

### Known limits

- Nothing in the app records an attempt as delivered, failed or withdrawn yet, so on real data only assigned (and then resolved) attempts can show.
- No polling. After an order action elsewhere, the page can be up to 60 s old until it is focused or reloaded.
- "Back" on an order opened from here goes to the orders list, not the driver.
- The history page isn't in the URL, so returning starts at page 1.
- The details don't carry the account `version` yet; account management will need it.

### To check

- `npx next typegen` (the new routes need their route types), then `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.
- The customer details page looks and behaves as before.
- Guest, customer, driver and banned admin are refused; a bad id, a customer's id and a missing id.
- One order failed by one driver and delivered by another; two attempts on one order by the same driver.
- Active, suspended and archived drivers; no username or phone; no attempts; more than five attempts.
- Arabic and English, phone, tablet and desktop, keyboard only.

### Correction: withdrawn assignments card

**Written, not tested.**

The details page showed three counts while the history also lists withdrawn assignments. It now has a fourth card, "Withdrawn" (all time).

- `withdrawnCount` is in the details response only. It comes from the same `countAttempts` query, so there is no extra one.
- `activeCount + deliveredCount + failedCount + withdrawnCount` is every attempt of the driver, the same as the history's `total`.
- Cards: four in a row from `lg`, two from `sm`, one on phones. Pages with three cards are unchanged. The loading skeleton matches.
- The drivers list, its API, delivery rules, stored data and the schema are unchanged.
- **To check:** the sum against the history total, with two attempts on one order, and the layout in both languages.

## 26. Admin Delivery Drivers Management — TASK 04.5: Replace the driver of an order on the way

**Written, not run.** No tests, type check, lint or build. New regression tests are in the repo but have never run.

For a breakdown, an accident or a driver who can't go on. Trying again after a failed delivery (`/reassign`) is unchanged.

### `POST /api/admin/orders/[orderId]/replace-driver`

Protected, admins only (`requireAdminMutation`). `private, no-store`.

- **Body (strict):** `{ driverId, expectedAttemptId, reason? }`. The reason is trimmed, at most 500 characters, with the same rules as other reasons. Empty is saved as `null`.
- **Answer:** the assignment shape, plus `previousDriverId`. `action` is `REASSIGNED`, `status` stays `OUT_FOR_DELIVERY`.
- **Errors:** 400, 401, 403, 404 (order or driver), 415, 500, and 409 with a code:
  - `INVALID_ORDER_TRANSITION`: the order isn't on the way.
  - `ORDER_STATE_CONFLICT`: not exactly one active attempt, or another change got there first.
  - `DELIVERY_ATTEMPT_CHANGED`: the active attempt isn't `expectedAttemptId`.
  - `DRIVER_ALREADY_ASSIGNED` (new): the chosen driver already has this order.
  - `DRIVER_NOT_ELIGIBLE`, `DRIVER_UNAVAILABLE`, `DRIVER_BUSY`: the same rules as assigning.

The driver who is leaving doesn't have to be available or allowed to take new orders.

### Transaction

`replaceDriver` in `admin-order-drivers.service.ts`, one `runTransaction` (`ReadCommitted`):

1. Writes the order without changing its status, which locks the row and moves `updatedAt`.
2. Reads the active attempt and checks it.
3. Locks the new driver with `lockFreeDriver`, the same order of locks as assigning.
4. Old attempt: `CANCELLED` with `completedAt`. Driver, `assignedAt`, `assignedById` and number stay.
5. New `ASSIGNED` attempt, highest number + 1.
6. One `REASSIGNED` event, `OUT_FOR_DELIVERY` → `OUT_FOR_DELIVERY`, with the admin and the reason, then three notifications.

`moveOrder` still refuses an order with an active attempt. No schema change. `isAvailable` is never written.

### Notifications

| Who | Type | Seen in the app |
| --- | --- | --- |
| Customer | `ASSIGNMENT_UPDATED` | Yes, added to the customer feed with Arabic and English text |
| Old driver | `ASSIGNMENT_CANCELLED` | No, drivers have no notification feed yet |
| New driver | `DRIVER_ASSIGNED` | No, same |

No second `ORDER_OUT_FOR_DELIVERY`.

### Admin UI

- Order details shows "Change driver" / "تغيير المندوب" for an order on the way with one active attempt. The board and drag-and-drop are unchanged.
- The assign dialog is reused: current driver and code, the current one disabled in the list, optional reason, and its own note.
- The activity log says "Driver changed" for this event (the status before it is `OUT_FOR_DELIVERY`), and "Driver reassigned" for a retry.
- After saving: order details, orders list and board, driver options, drivers list, and both drivers' page and history get old. Filters and pages stay. Notification queries aren't touched: the admin's feed only has new orders.
- The reason field is now `order-reason-field.tsx`, shared with the reject, cancel and close dialogs.

### Customer tracking

No change to the service or its answer. The current driver is read from the `ASSIGNED` attempt, so the next poll (10 s) shows the new name and phone. The history skips events that don't change the status, and the reason is never read.

### Tests (not run)

- New `tests/admin-order-replace-driver.test.mjs`.
- New cases in `driver-assignment-ui.test.mjs`.
- Changed on purpose: `order-actions-ui` and `driver-assignment-ui` now expect the new button on an order on the way; `notification.test.mjs` moves `ASSIGNMENT_UPDATED` to the shown types; `helpers.mjs` loads the new route.

### Known limits

- The test database runs one transaction at a time, so the "two at once" tests don't prove real parallel behaviour. That needs a real PostgreSQL.
- Nothing is pushed to other open admin tabs or other admins.
- Assign and reassign still don't refresh the drivers pages (as before).

### To check

- `npx next typegen` (the new route needs its route type), then `npm test`, `npx tsc --noEmit`, `npx eslint src tests`.
- Change a driver, then look at the order, the board, both drivers' pages and the customer's tracking page and notifications.
- A busy, switched off, suspended and archived driver in the dialog; two admins changing the same order.
- Reject, cancel and close failure dialogs, because their reason field moved.
- Arabic and English, phone and desktop, keyboard only.

## 27. Admin Delivery Drivers Management — TASK 05: Edit driver information

**Written, not run.** No tests, type check, lint or build. TASK 04.5 was verified separately before this (833/833 tests, type check, lint, build, PostgreSQL concurrency).

The Edit button on `/admin/delivery/[driverId]` now changes a driver's name and phone number.

### `PATCH /api/admin/drivers/[driverId]`

Protected, admins only (`requireAdminMutation`, cookie with a trusted origin or Bearer). `private, no-store`.

- **Body (strict):** `{ name?, phoneNumber?, expected: { version } }`, with at least one of the two.
- **Answer:** `{ success, data: { id, name, phoneNumber, version, accountStatus, suspension } }`.
- **Errors:** 400, 401, 403, 404 (no driver profile or no driver role), 415, 500, and 409:
  - `DRIVER_CHANGED`: the account changed since `version`.
  - `DRIVER_ARCHIVED`: the account is archived.
- `GET` on the same route now also returns `version` (the account's `updatedAt`, as for customers).

### Rules

- Name and phone follow the customer and driver creation rules. The phone can't be removed.
- Active and suspended drivers can be edited, with or without an active delivery.
- One `ReadCommitted` transaction: lock the account row, check the driver, archive date and version, then write the two fields. Only `user.name`, `user.phoneNumber` and `updatedAt` change.
- Any write to the account (a suspension too) makes the version old, so the admin looks again.

### Dialog

- Same design and flow as editing a customer: nothing to save until a value changes, one request at a time, "Load latest details" when the driver changed, closed with a message when they are archived or gone. No retries, no optimistic update.
- After saving: driver details, drivers lists, every order query (lists, board, details, driver options) and the orders filter's driver names get old. Filters, pages and search stay.
- Suspend, reactivate, archive and restore are still off (TASK 06). Edit is off for an archived driver, with the reason written.

### Files

- New: `edit-driver-dialog.tsx`, `edit-driver-form.tsx` (in `delivery/[driverId]/_components`), `admin-drivers/_hooks/use-update-driver.ts`.
- Changed: the drivers route, service, schema, types and client service; `driver-account-card.tsx`, `driver-details.tsx` and its types; `service-error.utils.ts` (two codes); `admin-customers.schema.ts` (`accountVersionSchema` exported, same rule); `messages/ar.json` and `en.json`.
- The form reuses `buildCustomerFormSchema` and `getProfileChanges`. No customer screen or API changed.

### Tests (not run)

- `tests/admin-driver-edit.test.mjs`: saves, sign-in and origin, bad input and extra fields, non-drivers, suspended and archived, stale and simultaneous saves, active delivery and where the new details show, and that nothing else is written.
- `tests/admin-driver-edit-ui.test.mjs`: request, cache, refused and offline saves, the buttons and the form.

### Known limits

- An account that has a driver profile and the driver role can be edited even if it has another role too, `admin` included.
- Deliveries store only the driver's id, so old orders and history show the current name and phone.
- A name has no maximum length. That is the existing shared rule.
- The "two at once" test runs on a database that takes one transaction at a time.
- The dialog's clicks, focus and the reload button have no automated test.

### To check

- `npm test`, `npx tsc --noEmit`, `npx eslint src tests`, `npm run build`.
- On real PostgreSQL: two saves with one version, and a save while that driver is being assigned.
- Edit an active, a suspended and a busy driver; open two tabs and save in both; an archived driver.
- The new name and phone on the order page, board, driver choices and the customer's tracking page.
- Arabic and English, phone and desktop, keyboard only (focus into the dialog and back to the button).

## 28. Admin Delivery Drivers Management — TASK 06: Account lifecycle and manual availability

**Written, not run.** No tests, type check, lint or build. TASK 05 was verified separately before this (850/850 tests, type check, lint, build, PostgreSQL concurrency).

On `/admin/delivery/[driverId]` an admin can now suspend, reactivate, archive and restore a driver, and turn their availability on or off.

### API

All are protected, admins only (`requireAdminMutation`, cookie with a trusted origin or Bearer), `private, no-store`, strict bodies.

| Request | Body | `data` in the answer |
| --- | --- | --- |
| `POST /api/admin/drivers/[driverId]/suspend` | `{ reason, expected }` | `{ id, accountStatus, version }` |
| `POST …/reactivate`, `…/archive`, `…/restore` | `{ expected }` | `{ id, accountStatus, version }` |
| `PATCH …/availability` | `{ isAvailable, expected: { availabilityVersion } }` | `{ id, isAvailable, availability, availabilityVersion }` |

- `expected` is `{ version, status, isSuspended }`, the customers' schema and reason rules.
- `GET …/[driverId]` also returns `availabilityVersion` (the profile's `updatedAt`) and `canManage`.
- Errors: 400, 401, 403, 404 (no profile or no driver role), 415, 500, and 409:
  - `DRIVER_CHANGED`: the account or the switch changed since it was read.
  - `DRIVER_INVALID_TRANSITION`: the status doesn't allow the action.
  - `DRIVER_HAS_ACTIVE_DELIVERY`: suspend or archive with an `ASSIGNED` attempt.
  - `DRIVER_NOT_MANAGEABLE`: the account is also an admin (account actions only).
  - `DRIVER_NOT_ACTIVE`: availability of a suspended or archived driver.

### State transitions

| Action | From | To | Writes |
| --- | --- | --- | --- |
| suspend | ACTIVE | SUSPENDED | `banned`, `banReason`, no end date |
| reactivate | SUSPENDED | ACTIVE | clears the three ban fields |
| archive | ACTIVE, SUSPENDED | ARCHIVED | `archivedAt` |
| restore | ARCHIVED | what it was: ACTIVE or SUSPENDED | clears `archivedAt` |

Every action deletes the driver's sessions. Nothing else is deleted. The profile, its number, the switch, orders and attempts are never written by these actions. The switch never cancels a delivery, and assigning, replacing or finishing one never turns it. BUSY is still worked out, not saved.

### Locking

- Every change to a driver (edit, the four actions, availability) locks `DriverProfile` and then `user`, both `FOR UPDATE`, in a `ReadCommitted` transaction, and reads after the locks.
- Assignment, reassignment and replacement already lock in that order (`lockFreeDriver`), so they wait for each other. Editing used to lock only the account.
- Active deliveries are counted after the locks. A replacement that isn't saved yet still counts for the old driver, so the suspension is refused.

### Security correction

`POST /api/auth/admin/ban-user` could suspend a driver with a delivery in hand. In `lib/auth.ts`:

- A **managed driver** (has a driver profile, not an admin) is refused (403) on `ban-user`, `unban-user`, `update-user` and `set-role`.
- The driver role and a driver profile stay together: `set-role`, `update-user` and `create-user` can't add the role to an account without a profile, or take it from one with a profile.
- Customers, admins and old driver accounts without a profile keep what they had.
- Sessions: `requireUser` already reads the ban and archive date on every request, for cookies and Bearer tokens, and the sign-in hooks already refuse blocked accounts. Nothing changed there.

Docs used: <https://better-auth.com/docs/concepts/database>, <https://better-auth.com/docs/plugins/admin>. `ctx.path` and `ctx.body` in database hooks were already used here, the database page doesn't list them.

### Screen

- Account card: the four actions with the customers' confirmation window (now `ReviewedAccountDialog`, shared), the drivers' texts, and a written reason when a button is off.
- "Availability and assignments": the manual switch with its state, a hint, and "Check the current state" after an answer that may have been lost.
- No optimistic updates or retries. Success makes old: details, drivers lists and statistics, every order query and the orders filter. Archive goes back to the same list.

### Files

- New: the five routes, `availability-control.tsx`, `driver-account-action-dialog.tsx`, `use-driver-account-action.ts`, `use-driver-availability.ts`.
- Changed: drivers service, client service, schema, types, query utils and update hook; the driver card, details, assignments and types; the customers' `account-action-dialog.tsx`, `account-action-form.tsx` and types (made shared, customers behave the same); `getAccountData` exported; `lib/auth.ts`, `lib/permissions.ts` (`hasRole`), `service-error.utils.ts`; `messages/ar.json` and `en.json`.

### Tests (not run)

- `tests/admin-driver-accounts.test.mjs`: transitions, deliveries in hand, sessions and sign-in, permissions, bad bodies, availability, assignment and replacement, pairs at once, the admin plugin.
- `tests/admin-driver-accounts-ui.test.mjs`: cache, refused and offline changes, buttons, switch texts, same texts as customers.
- `tests/admin-driver-accounts-dialog.test.mjs`: the window's messages and requests, double presses, the check after a lost answer.
- `tests/admin-driver-edit-ui.test.mjs`: the "only Edit is on" test now checks Edit only, the other buttons work.

### Known limits

- An account that is **both admin and driver** can't be managed from the driver page, and the admin plugin still bans it, also with a delivery in hand. (Closed in section 29.)
- A driver account without a profile isn't on any page, so the admin plugin is still its only control.
- A signed-in active driver can still change their own name and phone through Better Auth's `/update-user`, as before.
- The "at once" tests run on a database that takes one transaction at a time.
- Focus, keyboard and layout have no automated test.

### To check

- `npm test`.
- `npx next typegen` (the new routes need their types), then `npx tsc --noEmit`, `npx eslint src tests`, `npm run build`.
- On real PostgreSQL, each pair at once: suspend or archive with assign; the switch with assign; replace with suspending the old and the new driver; edit with suspend.
- Sign in as a driver on two devices, suspend, and try both. Repeat with archive and restore.
- Customer suspend and archive still work from the customers page.
- Arabic and English, phone and desktop, keyboard only: the four windows and the switch.

## 29. TASK 06.1: Single-role architecture

**Written, not run.** No tests, type check, lint, build, server, migration or database command ran (the task said not to). Only a syntax parse (`node --check`) of new test files, an import path check and reading the diff.

Every account has exactly one role: `admin`, `user` (customer) or `driver`. This replaces what earlier sections say about `"user,admin"` accounts.

### Database

- `User.role` is now `String @default("user")`, not optional.
- New migration `prisma/migrations/20261231000000_single_role`: locks `user`, stops with a list of accounts whose role is missing, combined or unknown, and otherwise adds `NOT NULL` and the `user_role_check` constraint. It is one `DO` block, so it saves everything or nothing. It changes and deletes no rows.
- The `CHECK` is only in the migration, `schema.prisma` can't express it.

### Before applying it (order matters)

1. On a copy first, then on production, run the preflight. It must return nothing:

   ```sql
   SELECT "id", "email", "role" FROM "user" WHERE "role" IS NULL OR "role" NOT IN ('admin', 'user', 'driver');
   ```

2. A person picks one role for each row it returns. Nothing picks for you.
3. Apply the migration (`npx prisma migrate deploy`), **then** deploy the code. The new code answers 403 to an account without one valid role.
4. If the migration stopped: fix the rows, run `npx prisma migrate resolve --rolled-back "20261231000000_single_role"`, then `npx prisma migrate deploy`.

Report only, nothing repairs these:

```sql
-- Driver accounts without a profile: on no page, can't be assigned
SELECT u."id", u."email" FROM "user" u LEFT JOIN "DriverProfile" d ON d."userId" = u."id"
WHERE u."role" = 'driver' AND d."userId" IS NULL;

-- Profiles on accounts that aren't drivers, with deliveries still in hand
SELECT u."id", u."email", u."role", d."number",
  (SELECT count(*) FROM "DeliveryAttempt" a WHERE a."driverId" = d."userId" AND a."status" = 'ASSIGNED') AS active
FROM "DriverProfile" d JOIN "user" u ON u."id" = d."userId" WHERE u."role" <> 'driver';
```

If the second finds a delivery in hand, move the order to another driver from the order page.

### Authentication and authorization

- `lib/permissions.ts`: `isRole` and the `Role` type. `hasRole` and `withRole` are gone, roles are matched exactly.
- `lib/api-auth.ts`: an account without one valid role gets 403 everywhere, cookie or Bearer.
- `lib/auth.ts`: sign-up always makes a customer. `create-user`, `set-role` and `update-user` answer 400 to any other role value. `create-user` still can't make a driver.
- Customers are exactly the role `user` without a driver profile. Drivers are exactly `driver` with a profile.
- The restaurant's new order notification goes to every active admin. The rule for "an admin who orders" is gone.

### Security issues corrected

- **The verified bypass:** an account that was also an admin, or an admin with a driver profile, could be banned with a delivery in hand through `ban-user` or `update-user` with `banned: true`. Combined roles can't exist now, and a ban is refused (403) for any profile with an `ASSIGNED` attempt. A managed driver is refused on these endpoints with or without a delivery.
- The admin plugin accepted several roles (an array is saved as `"a,b"`), and names such as `toString` passed its own role check. All are refused now.

### Files

- New: the migration, `tests/single-role.test.mjs`, `tests/single-role-migration.test.mjs`.
- Changed: `prisma/schema.prisma`; `lib/permissions.ts`, `lib/api-auth.ts`, `lib/auth.ts`; the drivers, customers, place order and notification services; `messages/ar.json` and `en.json` ("not a driver account" texts).

### Tests (not run)

- New: the three roles, database refusals, sign-up and admin plugin with bad values, fail-closed access, the migration on good and bad data.
- Updated to one role: the other test files under `tests/` that built combined or missing roles. Cases that only made sense with two roles were removed or replaced.

Docs used: <https://better-auth.com/docs/concepts/database>, <https://better-auth.com/docs/plugins/admin>, <https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations>, <https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing>, <https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production>, <https://www.postgresql.org/docs/current/plpgsql-errors-and-messages.html>.

### Known limits

- "Driver role and profile go together" is kept by the application, not the database. Direct SQL can still mismatch them; such an account can't take a delivery.
- For an admin with an old profile, the ban guard reads before it writes, without a lock. Such an account can't get a new delivery while it is an admin.
- `DRIVER_NOT_MANAGEABLE`, `CUSTOMER_NOT_EDITABLE` and both `canManage` flags can't be reached through the services now. They are left as a second check.
- The docs don't say whether `prisma migrate dev` ever sees the `CHECK` as drift. On a development database, confirm it offers no new migration.

## 30. TASK 07: Integration testing and final review

**Written, not run.** Same as section 29. The review was by reading code; no browser was used.

### Integration issues corrected

- After assign, try again or close a failure, the drivers list, driver details and history could stay old. Only replacement refreshed them.
- After a lost answer on a delivery action, every driver page of that admin is now marked old, since the change may have been saved.

No other code change came out of the review of listing and statistics, creation, details and history, editing, lifecycle, locking, the driver and order admin routes (admin only, body checks, `private, no-store`) and the translation keys.

### Files

- Changed: `use-admin-order-actions.ts`, `admin-drivers-query.utils.ts`, `tests/setup.mjs`.
- New: `tests/admin-drivers.test.mjs`, `tests/admin-drivers-ui.test.mjs`, `tests/delivery-concurrency.test.mjs`.

### Tests (not run)

- `admin-drivers`: listing, statistics, search, pages, creation and rollback, details, history.
- `admin-drivers-ui`: rows, empty and error states, statistics, old rows while loading, the new driver form.
- `delivery-concurrency`: the pairs from the task, each repeated with both starting orders.
- `driver-assignment-ui`: which driver pages become old.

### Commands to verify

In PowerShell, with `TEST_DATABASE_URL` not set:

```powershell
npx prisma generate
npm test
npx next typegen
npx tsc --noEmit
npx eslint src tests
npm run build
```

`npm test` uses PGlite with one connection, so requests sent together run one after the other. That does **not** prove the locking. For that, run the race file on a throwaway PostgreSQL (use production's major version):

```powershell
docker run --rm -d --name restaurant-test-pg -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17
docker exec restaurant-test-pg pg_isready -h 127.0.0.1   # repeat until it accepts connections
$env:TEST_DATABASE_URL = "postgresql://postgres:test@127.0.0.1:55432/postgres"
node --test tests/delivery-concurrency.test.mjs
docker stop restaurant-test-pg
Remove-Item Env:TEST_DATABASE_URL
```

The test setup refuses a database that isn't on this computer or isn't empty. Start a new container for every run.

Migration, on a copy of the data: set `$env:DIRECT_URL` to the copy, then `npx prisma migrate status` and `npx prisma migrate deploy`.

### Manual browser checks

- Admin, customer and driver each sign in and reach only their own pages.
- Create a driver: they can sign in, show on the delivery page and in assignment, and not on the customers page. The admin stays signed in.
- With the driver's page open: assign, fail and try again, replace. Counts and history follow without a reload.
- A busy driver: suspend and archive are off with the reason shown.
- Edit a name and see it on the list, the order, the board, assignment and customer tracking.
- Arabic and English, phone, tablet and desktop, keyboard only, with very long names and emails.

### Remaining limits

- There is no operation that completes or fails a delivery yet, so those two were not reviewed. Tests set those states directly.
- A signed-in driver can still change their own name and phone through Better Auth's `/update-user`.
- Focus, keyboard and layout have no automated test.

### Correction: type error in `lib/auth.ts`

The owner verified commit `7e35fd1` (sections 29 and 30):

- Passed: the full test run (939/939), the PostgreSQL migration and security tests, the PostgreSQL concurrency tests, ESLint, and a merge simulation without conflicts.
- Failed: the type check and the production build, with TS2559 where the database hook passed `user` to `checkAdminChange`.

The hook now passes `{ role: user.role, banned: user.banned }`, the only two fields the function reads, so the rules are unchanged.

The owner tried this change on an isolated copy and the type check passed there. A production build with it hasn't been reported. Nothing was run while applying it here.

## 31. Reports and Analytics (ANL)

On `feat/reportsAndAnalysis`, started from `ee33d15`. **Uncommitted**, waits for an independent review. "Verified" means checked by the author, not approved.

**It works on test data only. Real sales stay "not available" until someone builds the missing delivery steps below.**

### Missing delivery steps (outside this phase)

**Since `978ba6b` the driver flow writes the first two rows and `COLLECTED`.** The table stays as the contract.

No code in the repo writes these, so whoever builds the driver flow must, in one transaction:

| Event | Must write |
| --- | --- |
| Delivered | `Order.status = DELIVERED`, `Order.deliveredAt`, `DeliveryAttempt.status = DELIVERED`, `completedAt` |
| Failed | `Order.status = FAILED_DELIVERY`, `DeliveryAttempt.status = FAILED`, `completedAt`, `failureReason` |
| Cash collected | `Order.paymentStatus = COLLECTED`. There is no column for when it was collected, so a cash report needs a schema decision first |

`prisma/sample-notifications.mjs` makes a `DELIVERED` order without `deliveredAt`. The page counts such orders apart and warns about them.

### Decisions (approved by Osama)

1. Sales are the `subtotal` of `DELIVERED` orders by `deliveredAt`, without the delivery fee. Unpaid ones count: these are completed sales, not collected cash.
2. Days are the restaurant's timezone. The week is Sunday to Saturday. The chosen day is today unless another is picked, and all three cards follow it.
3. Categories: saved `categoryNameAr` and `lineTotal`, the top 3 and the rest. Only the Arabic name is saved, so English shows it too.
4. Products: the number of different orders, top 3. Extras aren't products. A deleted product goes by its saved name.
5. Completed orders: the latest 2, with `total`, which includes delivery.
6. Statuses: the current status of orders **created** in the period. Failure reasons: the latest failed attempt of the ones that are `FAILED_DELIVERY` now.
7. Drivers: attempts by `completedAt`, ranked by most completed, then fewest failed, then lowest driver number. The page and the normal API show 10 and the full count.
8. `null` means the system never recorded such data. Zero means it did, and there was none.
9. The CSV has the same figures as the page (section, item, measure, value), not one row per order. Only its driver list is longer: it has every driver (ANL-FIX).

So "Delivered" (by creation) can differ from sales (by delivery), and failed attempts from failed orders.

### Files

- `src/shared/`: `_services/admin-report.service.ts` (all queries), `_schemas/`, `_types/` and `_utils/admin-report.*` (input, answer, calendar and CSV rules).
- `src/app/api/admin/reports/route.ts` and `export/route.ts`: `GET ?date=YYYY-MM-DD&period=day|week|month`, the file also takes `locale=ar|en`. Admins only, cookie or Bearer, `private, no-store`.
- `src/app/[locale]/(admin)/admin/reports/`: the page, `export/`, `error.tsx` and their components.
- Changed: `messages/{ar,en}.json` (`Admin.Reports`, and the sidebar no longer says all figures are samples), `admin-breadcrumbs.tsx`, `tests/setup.mjs`, `tests/helpers.mjs`.

### Checklist

| ID | State | Evidence | Next |
| --- | --- | --- | --- |
| 01A–01B | verified | Clean start, decisions and missing steps above | 02A |
| 02A–02B | verified | Tests: bad, repeated and future values, both Cairo clock changes, leap day, end of year, another timezone | 03A |
| 03A–03B | verified | Tests: 60 + 40 + fee 15 gives 100, cents, unpaid, no date, weight and extras | 04A |
| 04A–04B | verified | Tests: repeated lines, ties, renamed and deleted products | 05A |
| 05A–05B | verified | Tests: all statuses, two failures, given back, failed then delivered, archived driver | 06A |
| 06A | verified | One `RepeatableRead` transaction with 8 queries, speed below | 06B |
| 06B | verified | API tests: 200, 400, 401, 403, 500, no private data | 07A |
| 07A–07B | verified | Browser: sidebar, period, reload, Back, quick changes, orders link | 08A |
| 08A–08B | verified | Browser: real download in both languages, its 24 figures match the page. Opened in Excel | 09A |
| 09A–09B | verified | Browser: 360 to 1440 px, keyboard, missing data, empty, error, retry | 10A |
| 10A | verified | See Checks | 10B |
| 10B | verified | Diff read, nothing committed | Independent review |

### Checks

- `npm test`: 713 of 713. New: 15 calculation and API tests, 10 UI tests. Typegen, `tsc --noEmit`, `eslint src tests` and `git diff --check` are clean.
- `npm run build` and `next start` in a separate copy, in-memory database, no `.env`. That copy used one database connection (`max: 1`), because PGlite mixes up parallel ones.
- Browser on that build: 360, 390, 414, 768, 1024 and 1440 px in both languages, no sideways scroll and every control at least 44 px high.
- Speed: 100,000 orders, 300,000 items, 95,000 attempts, median in PGlite: day 138 ms, week 164 ms, month 569 ms.
- An index on `DeliveryAttempt.completedAt` took about 50 ms off each. **Not added**, it needs a migration and approval.

### Known limits

- Not run on a real PostgreSQL server, a remote database, a real phone, Safari or with a screen reader.
- Compared with the written Figma description, not with the Figma screens.
- Browser Back can show the numbers from the last visit. The page shows when they were read.
- Excel on a computer that uses `;` as its list separator may open the file in one column. Use Data > From Text/CSV there.

### Follow-up: driver ranking and the full CSV (ANL-FIX, 2026-12-30)

Two problems from the independent review. **Uncommitted**, waits for another review. The checks above are from before this follow-up.

- **Wrong text:** the page said drivers are ranked by the number of attempts. The ranking was right and didn't change, the text now says it in both languages, also with 10 drivers or fewer.
- **Cut file:** the CSV silently left out driver 11 and later. The export route now calls `getAdminReport(..., { allDrivers: true })`. It's the same query and order without the limit. No request parameter can turn it on, unknown ones are ignored.

| ID | State | Evidence | Next |
| --- | --- | --- | --- |
| FIX-01 | verified | Original code: 712 of 713, see below. The new tests failed on it: 4 failed, 25 passed | FIX-02 |
| FIX-02 | verified | 5 completed and 0 failed comes before 4 and 20, a tie across places 10 and 11 goes by number | FIX-03 |
| FIX-03 | verified | 12 drivers: normal list 10, total 12, file 12 drivers and 24 rows in the exact order | FIX-04 |
| FIX-04 | verified | Tests: 0, 1, 10, 11 and 12 drivers, same names, archived, edges of the week, no end time, assigned, cancelled, retry, reassigned, formula, quotes | FIX-05 |
| FIX-05 | verified | See below | FIX-06 |
| FIX-06 | verified | Diff read, nothing committed | Independent review |

- **Final code:** `npm test` 717 of 717, exit code 0. Typegen, `tsc --noEmit`, `eslint src tests`, `git diff --check` and `npm run build` pass, in a separate copy without `.env`.
- **Browser, production build:** 360, 768 and 1440 px in both languages with 12 drivers. The downloaded file was compared with a ranking written by hand.
- **Speed in PGlite, 100,000 attempts in a month, median:** 20 drivers, normal 95 ms and file 96 ms. 2,000 drivers, 173 ms and 191 ms, a 274 KB file. The file is built in memory.
- `tests/setup.mjs`: a test can now ask for the real translations. Without asking nothing changes.

**The one failure on the original code:** `the number is the product's real place` in `tests/admin-products.test.mjs`, not a report test. It saves four products at once over the tests' single connection, and one waited longer than Prisma's default 2 seconds to start (`P2028`, so a 500). In that slow run (396 s) the test took 17 s. Alone it passed 3 of 3 in about 5 s, and in the final run (155 s) it took 2 s. So it depends on how busy the computer is. **Not changed:** a longer `maxWait` for the tests' client in `tests/setup.mjs` should fix it, and needs approval. The reviewer's 3 failures were never named, so nobody can say they were this one.

### Follow-up: the calendar in the site's colours (2026-12-31)

- The browser's own calendar can't be styled, so the reports page and the orders date filter now use shadcn's `Calendar`. Choosing a day applies it at once, there is no "Show" or "Apply" button.
- New: `src/components/ui/calendar.tsx` and `src/app/[locale]/(admin)/_components/day-calendar.tsx` (used by both). New package, approved by Osama: `react-day-picker`. It brings `date-fns` with it.
- shadcn's file didn't pass `ref` to the day's button, so the arrow keys did nothing. Fixed in our copy: keep `ref={ref}` when updating it.
- Reports close the days after today. The orders filter has no limits, as before.
- A date can't be typed any more, and older months are reached one by one with the arrows.

## 32. Restaurant Settings Management — TASK 01: Database schema and foundation

On `feat/restaurant-settings`. **Written, not run, not committed.** No test, type check, lint, build, server, Prisma or database command ran (the task said not to).

Roadmap: 01 schema (this), 02 APIs and validation, 03 header language switcher, 04 settings page, 05 location map, 06 opening and closing, 07 distance pricing, 08 checkout pricing, 09 testing and review.

### What already existed

- `RestaurantSettings` is one row with `id = "restaurant"`. Every reader asks for that id.
- `getRestaurantSettings` (`src/features/admin-orders/_services/restaurant-settings.service.ts`) returns only `{ timeZone, currency }`, with `Africa/Cairo` and `EGP` as fallbacks. The admin, reports, confirmation and tracking pages use it. The orders list also reads `timezone` in raw SQL.
- `placeOrder` **already refuses** an order when there is no row, when `isOpen` is off, or when the food is under `minimumOrderAmount`. It reads `notifyNewOrders` too.
- The delivery fee comes only from the zone that holds the address (`DeliveryZone.deliveryFee`). Orders save `subtotal`, `deliveryFee` and `total`, so later price changes don't touch them.
- The only payment method is `CASH_ON_DELIVERY`.
- No seed or migration creates the settings row, and no screen edits it.
- The public contact page and footer show sample data from `contact.service.ts`, not the settings.

### Implemented

**Reused, not duplicated:** `nameAr`, `nameEn`, `contactEmail`, `phoneNumber`, `currency`, `timezone`, `isOpen`, `minimumOrderAmount`, `updatedAt`. The restaurant's email and phone have nothing to do with any account.

**Added:**

| Field | Type | Empty | Meaning |
| --- | --- | --- | --- |
| `formattedAddress` | text | yes | The address of the map point |
| `latitude`, `longitude` | `Decimal(9,6)` | yes, both together | Same as `Address` |
| `openingTime`, `closingTime` | text `HH:mm` | yes, both together | Wall clock in `timezone`, information only. Closing before opening = next day |
| `pricePerKm` | `Decimal(12,2)` | yes | Not used yet |
| `minimumDeliveryFee` | `Decimal(12,2)` | yes | Not used yet. A floor, never added on top |

Times are text so that no date or timezone gets attached to them on the way through Prisma.

**Changed:** the default of `isOpen` is now `true`. A saved row keeps its value.

**Database rules** (only in the migration, `schema.prisma` can't express them): the id must be `restaurant`; coordinates are in range and paired; times are valid `HH:mm` and paired; `minimumOrderAmount`, `pricePerKm` and `minimumDeliveryFee` are not negative.

**Settings service:** not changed. It selects only its two columns, so nothing new reaches any page or API. No `src/features/admin-settings/` yet, nothing would use it.

### Migration

`prisma/migrations/20261231120000_restaurant_settings`: one `ALTER TABLE`, so it applies fully or not at all. No table is created, dropped or rewritten by hand and no row is changed. It stops only if a saved row has another id or a negative minimum.

A fresh database gets the columns but still no settings row, as before. Ordering stays refused until one exists.

### Test (not run)

`tests/restaurant-settings-migration.test.mjs`: saved data stays the same, a bad saved value changes nothing, and every new rule refuses its bad values. `tests/setup.mjs` applies the new migration to the isolated database by itself.

### Commands, in order (PowerShell, `TEST_DATABASE_URL` not set)

1. `npx prisma generate` (the client is not in Git, and Prisma 7's `migrate dev` no longer generates it)
2. `npm test`
3. `npx next typegen`
4. `npx tsc --noEmit`
5. `npx eslint src tests`
6. `npm run build`

Then on a **copy** of the database first, and after it on the real one. `DIRECT_URL` decides which one is used, check it before each run.

7. This must return no rows:

   ```sql
   SELECT "id", "minimumOrderAmount" FROM "RestaurantSettings" WHERE "id" <> 'restaurant' OR "minimumOrderAmount" < 0;
   ```

8. `npx prisma migrate status`. If `20261231000000_single_role` is also pending, do section 29's steps first.
9. `npx prisma migrate deploy`, **then** deploy the code.
10. `SELECT "isOpen" FROM "RestaurantSettings";` — a saved `false` stays `false`, and ordering is refused while it is.

If the migration stopped: fix the row, run `npx prisma migrate resolve --rolled-back "20261231120000_restaurant_settings"`, then deploy again. Use `migrate deploy`, not `migrate dev`, on real data. On a development database, check that `migrate dev` offers no new migration; the docs don't say how it treats `CHECK`.

### To confirm with the owner

- `formattedAddress` overlaps the older `addressAr` and `addressEn`. Suggested: the new one belongs to the map point, the older two are the written address for customers. Or drop one before Task 04.
- Should `currency` be editable? Orders don't save it, so a change would relabel old amounts and reports. Changing `timezone` also moves report days.
- What equal opening and closing times mean (24 hours, or not allowed). The database accepts them for now.
- Which phone numbers are allowed. Customers need an Egyptian mobile, a restaurant may have a landline or short number.
- No new notification settings or payment methods were added. `notifyDeliveryOutcome` is stored but nothing reads it, and neither are `defaultLanguage`, `socialLinks` and `estimatedMinutes*`.

### Planned, not built

**Task 02:** admin-only read and update (`requireAdmin`, `requireAdminMutation`), a Zod schema with the same rules as the database, a service under `src/features/admin-settings/_services` that creates the row if it is missing (`nameAr` is required, and a new row is open unless told otherwise), money as text like `"30.00"`, a check that the timezone is real, and `updatedAt` to refuse a stale save.

**Distance pricing (Tasks 07 and 08):** `deliveryFee = max(minimumDeliveryFee, distanceInKm * pricePerKm)`, calculated on the server with Decimal. It stays off until the location and both prices are set. Still open: road or straight-line distance, rounding, whether zones keep deciding coverage, and how the zone fee is retired.

Docs used: <https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/customizing-migrations>, <https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/unsupported-database-features>, <https://www.prisma.io/docs/orm/v7/more/troubleshooting/check-constraints>, <https://www.prisma.io/docs/cli/v7/migrate/dev>, <https://www.prisma.io/docs/cli/v7/migrate/deploy>, <https://www.postgresql.org/docs/current/sql-altertable.html>.

## 33. Restaurant Settings Management — TASK 02: APIs and validation

On `feat/restaurant-settings`. The owner reviewed and approved TASK 01. **TASK 02 is written, not run, not committed.** No test, type check, lint, build, server or database command ran, and no test file was added or changed (the task said not to). No schema or migration change. **The new routes need the TASK 01 migration applied.**

### Decisions from the task (they close section 32's questions)

`currency` and `timezone` are read-only. `formattedAddress` belongs to the map point, `addressAr` and `addressEn` stay independent. Equal opening and closing times are refused by the API (the database still accepts them). Restaurant phones may be mobile, landline or short.

### Endpoints

| Endpoint | Access | Cache-Control |
| --- | --- | --- |
| `GET /api/admin/settings` | `requireAdmin` | `private, no-store` |
| `PATCH /api/admin/settings` | `requireAdminMutation`, checked before the body is read | `private, no-store` |
| `GET /api/restaurant/settings` | public, guests too | `no-store` |

### Admin contract

`GET` returns `{ success: true, data }`. With no settings yet, `data` is `{ isConfigured: false, version: null }` and nothing is created. Otherwise:

```ts
{ isConfigured: true, nameAr, nameEn, phoneNumber, contactEmail, addressAr, addressEn,
  currency, timezone, isOpen, openingTime, closingTime, minimumOrderAmount /* "0.00" */,
  latitude /* number or null */, longitude, formattedAddress, pricePerKm /* "5.00" or null */,
  minimumDeliveryFee, notifyNewOrders, notifyDeliveryOutcome, version /* updatedAt, ISO */ }
```

`PATCH` takes a flat JSON body: `expectedVersion` (required, `null` only for the first save) and at least one field. It answers with the same shape as `GET`.

| Status | Body |
| --- | --- |
| 200 | `{ success: true, data }` |
| 400 | `{ error: "Invalid data", fields? }` (unknown keys are refused without a field name) |
| 401, 403 | `{ error }` |
| 409 | `{ error, code: "SETTINGS_CHANGED" }` |
| 415 | not JSON |

### Validation (`_schemas/admin-settings.schema.ts`)

A missing field stays as it is, `null` clears it, and `0` and `false` are saved. Text is trimmed, no control characters or line breaks.

| Field | Rule | `null` |
| --- | --- | --- |
| `nameAr` | 1–100 characters | no |
| `nameEn` | up to 100, `""` becomes `null` | yes |
| `addressAr`, `addressEn`, `formattedAddress` | up to 500, `""` becomes `null` | yes |
| `contactEmail` | email up to 254, lowercased, `""` becomes `null` | yes |
| `phoneNumber` | 5–15 digits, optional `+`; spaces, dashes and brackets are removed | yes |
| `openingTime`, `closingTime` | `HH:mm` | yes |
| `minimumOrderAmount` | text, up to 10 digits and 2 decimals, not negative | no |
| `pricePerKm`, `minimumDeliveryFee` | same | yes |
| `latitude`, `longitude` | numbers in range, up to 6 decimals | yes |
| `isOpen`, `notifyNewOrders`, `notifyDeliveryOutcome` | boolean | no |

Money must be sent as text, a JSON number is refused. Arabic digits are accepted in money, phone and times.

Between fields:

- `latitude` and `longitude` are sent together, both numbers or both `null`.
- Clearing them also clears `formattedAddress`. An address without coordinates is refused.
- Both times are set or both empty, and different. Closing before opening means the next day. One time can be changed alone.
- These are checked on the saved values with the new ones over them, and only for the group being changed.

### First save and concurrency

- With no row, `expectedVersion: null` and `nameAr` create it with id `restaurant`. The database fills the rest: `Africa/Cairo`, `EGP`, no minimum, **and open**. Send `isOpen: false` to set up without taking orders.
- Two first saves: the primary key lets one through, the other gets 409.
- An update checks `expectedVersion`, then writes with `updatedAt` in the same `WHERE` (as categories do), so a save that slips in between also gets 409.

### Public answer

```ts
{ success: true, data: { isConfigured: true, nameAr, nameEn, isOpen, openingTime, closingTime,
  minimumOrderAmount, currency, timezone } }
// no settings yet
{ success: true, data: { isConfigured: false, isOpen: false } }
```

Each field is selected by hand. Contact details, location, prices, notification settings and the version stay private. It reads the database on every request.

### Files

- New: `src/features/admin-settings/` (`_schemas`, `_services`, `_types`), `src/app/api/admin/settings/route.ts`, `src/app/api/restaurant/settings/route.ts`, `src/shared/_services/public-restaurant-settings.service.ts`, `src/shared/_types/restaurant-settings.types.ts`.
- Changed: `service-error.utils.ts` (`SETTINGS_CHANGED`), `restaurant-settings.service.ts` (`toTimeZone` exported for the public answer, same behaviour), `admin-products.schema.ts` (`toLatinDigits` exported).

Unchanged: checkout, `placeOrder`, delivery zones and fees, orders, reports, `getRestaurantSettings` consumers and existing API answers.

### Known limits

- **No automated tests for the new routes yet**, against the rule in `AGENTS.md`. Sign-in, roles, account status, validation and concurrency still need them (TASK 09 at the latest).
- The public endpoint has no rate limit; no public route here has one. It is one small query.
- Moving the map point without sending `formattedAddress` keeps the old address. TASK 05 should send all three.
- Settings changes aren't logged, and the version is the only history.
- `phoneNumber` and the other contact fields are saved but no customer page reads them yet.

### Manual checks

Use a test database: a save can open or close real ordering. A `PATCH` from the browser needs the site's `Origin`, so run it in the console of a signed-in admin page:

```js
const read = async () => (await fetch("/api/admin/settings")).json();
const save = async (changes, version) => {
  const expectedVersion = version === undefined ? (await read()).data.version : version;
  const response = await fetch("/api/admin/settings", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedVersion, ...changes }),
  });
  console.log(response.status, await response.json());
};
await save({ nameAr: "البيضا", isOpen: false });
```

1. With no row: both `GET`s say not configured, and the row count stays 0. A save without `nameAr` is 400.
2. Guest, customer, driver and suspended admin on both admin methods: 401 or 403. Guest on the public one: 200 with only the fields above.
3. `save({ minimumOrderAmount: "0" })` and `save({ isOpen: false })` keep those values and change nothing else.
4. 400 for: `{}`, `{ currency: "USD" }`, `{ minimumOrderAmount: "1.005" }`, `{ pricePerKm: -1 }`, `{ latitude: 31.2 }`, `{ openingTime: "10:00" }` with no closing time, equal times.
5. `save({ openingTime: "18:00", closingTime: "02:00" })` is 200.
6. Set both coordinates and `formattedAddress`, then both coordinates `null`: the address is gone, `addressAr` stays.
7. Save twice with the same old version: the second is 409 `SETTINGS_CHANGED`.
8. Close the restaurant: the public answer changes on the next request and checkout refuses with `RESTAURANT_CLOSED`.

### Commands

`npx prisma generate` (if not done since TASK 01), `npx next typegen`, `npx tsc --noEmit`, `npx eslint src tests`, `npm test`, `npm run build`.

Docs used (installed Next.js 16.5.3): `node_modules/next/dist/docs/app/getting-started/route-handlers.md`, `.../app/api-reference/functions/connection.md`.

## 34. Restaurant Settings Management — TASK 03: Admin header language switcher

On `feat/restaurant-settings`. **Written, not run, not committed.** No test, type check, lint, build, server or browser ran, and no test file was added or changed (the task said not to).

### Correction to TASK 02

In `admin-settings.service.ts`, `const merged = <T>(` is now `<T,>(`. The test loader reads `.ts` files with JSX on, so it took `<T>` for a tag. The owner checked the change in memory. No logic changed.

### Language switcher

- New: `src/app/[locale]/(admin)/_components/admin-language-switch.tsx`. Changed: `admin-header.tsx`, still a Server Component.
- It is in the admin layout's header, so every admin page has it. It comes before notifications, the name and sign-out.
- Reused: `useSwitchLocale` (not changed), the `Navbar.otherLanguage` text, `Button` and next-intl routing. No new messages, providers or packages.
- It shows the language you switch to (`English` in Arabic, `العربية` in English), with `lang` set to that language.

**Switching:** `router.replace` of the current path and query with the other locale, so order details, driver details, filters and pages stay, the session stays, and Back doesn't flip the language. next-intl remembers the choice in its `NEXT_LOCALE` cookie, a session cookie by default. Nothing is saved in the database, and `RestaurantSettings.defaultLanguage` is not read or written.

**Sizes:** from `md` up, icon and text at the height of the notifications button (36 px). Below `md`, a 36 px icon button with a 44 px tap area; the text stays for screen readers.

It has its own `Suspense`: `usePathname` suspends on pages with an unknown id, and the build fails without it.

No spinner or disabled state: a second click while the page loads asks for the same URL again.

### Known limits (expected from the code, not seen in a browser)

- Only what is in the URL is kept. The search box of orders, customers and drivers, unsaved forms (a half-edited product) and open dialogs may be reset.
- Keyboard focus will likely go back to the top of the page after the switch.
- At 320 px the breadcrumb has about 50 px left, so long page names are cut off.

### Manual checks

1. `/ar/admin`: the button says `English`. Press it: `/en/admin`, left to right, sidebar on the left. Press `العربية` to go back.
2. `/ar/admin/orders?page=3&status=PENDING`: the same query, filter and page after the switch.
3. An order, a driver and a customer (`/ar/admin/orders/<id>`, `delivery/<id>`, `customers/<id>`): the same record.
4. `/ar/admin/customers?page=2`, the menu list and reports with a chosen day.
5. Stay signed in. After switching, open `/admin` without a language: it uses the last one.
6. 320, 390, 768 and 1440 px in both languages: no sideways scroll, and the menu, notifications and sign-out still work.
7. Keyboard: Tab to the button, see the focus ring, press Enter and Space.
8. Screen reader: the button is read as the other language's name, and the globe isn't read.
9. `npm run build` passes, with no missing `Suspense` error.

Docs used: <https://next-intl.dev/docs/routing/navigation>, <https://next-intl.dev/docs/routing/configuration>, `node_modules/next/dist/docs/app/api-reference/functions/use-pathname.md`.

## 35. Restaurant Settings Management — TASK 04: Settings page

`/admin/settings` is built on the APIs of section 33. **Written and read through only.** No tests, type check, lint, build, dev server or browser run, and no test files added.

### Structure

```
src/app/[locale]/(admin)/admin/settings/
├── page.tsx                     server: admin check, currency/timezone defaults, zones and payment method to read
├── _components/
│   ├── settings-view.tsx        loading, load errors, then the form
│   ├── settings-form.tsx        form state, saving, conflicts
│   ├── settings-header.tsx      title, description, Save
│   ├── settings-skeleton.tsx
│   ├── restaurant-info-card.tsx restaurant details and new order notifications
│   ├── operations-card.tsx      hours, money, coverage areas, payment method
│   ├── ordering-status.tsx      open/closed switch
│   ├── text-field.tsx
│   └── money-field.tsx
└── _types/settings-page.types.ts

src/features/admin-settings/
├── _services/admin-settings-client.service.ts   GET and PATCH
├── _hooks/use-admin-settings.ts, use-update-settings.ts
├── _utils/admin-settings-form.utils.ts          form values and what changed
├── _utils/admin-settings-query.utils.ts         query keys
├── _schemas/admin-settings.schema.ts            form schema added, API schemas unchanged
└── _types/admin-settings.types.ts               form types added
```

Also: `src/components/ui/switch.tsx` (the shadcn Base UI switch, with right-to-left classes added by us), `Admin.Settings` in `messages/en.json` and `ar.json`, and `Admin.Settings.Problems` added to `AccountProblemProps`. Sidebar and breadcrumbs already knew `/admin/settings`. No new packages, endpoints or schema changes.

### API integration

- Query key `["admin", userId, "settings"]`. A 401 or 403 removes everything this admin loaded.
- PATCH sends only the changed fields plus `expectedVersion`, the version the form was filled from (`null` for the first save).
- After a save the answer replaces the cache and the form. No public settings query exists yet, so none is refreshed.

### Validation

- The form checks each sent field with the API's own Zod rules, and the hours pair on what would be saved.
- Only changed fields are checked, plus the Arabic name on the first save.
- An emptied optional box is sent as `null`. Money stays text.
- A 400 puts translated messages on the fields the server named. Server text is never shown.

### Concurrency

- A newer copy from a background refresh is used only when nothing typed would be lost.
- Otherwise, or on 409 `SETTINGS_CHANGED`, the typed values stay, Save is disabled, and "Load the latest settings" asks before discarding them.
- Nothing is retried or overwritten on its own.

### Settings

- **Editable:** Arabic and English name, contact email, phone, addresses, open/closed, opening and closing times, minimum order, price per km, minimum delivery fee, new order notifications.
- **Read only:** currency, timezone, active delivery areas, payment method.
- **Left out, saved values kept:** `notifyDeliveryOutcome` (nothing uses it yet), location (TASK 05).
- **Not on this page:** password, admin account, interface language (it is in the header), zone or payment management.
- Price per km and minimum delivery fee are saved but not used by checkout yet, and the page says so.

### Known limits

- Typing `30` over a saved `30.00` counts as a change.
- A half typed time reads as empty.
- No warning before leaving the page with unsaved changes. Switching language may lose them.
- Coverage areas and payment method are read when the page loads.
- No tests for the form utils, the form schema or the hooks.
- The right-to-left switch needs to be checked by eye.

### Manual checks

1. `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
2. `/ar/admin/settings` and `/en/admin/settings`: the saved values, breadcrumb and active sidebar link. Compare with the design at 390, 768 and 1440 px.
3. Save is disabled until something changes, and again after undoing the change.
4. Change one field and save: the request has only that field and `expectedVersion`, and a reload shows it.
5. Clear an optional field, then enter `0` and Arabic digits in the money fields.
6. Errors: empty Arabic name, bad email and phone, 3 decimals, one time only, equal times. Fixing one time box clears the error on the other. `22:00` to `02:00` saves.
7. Switch ordering off: the badge and unsaved notice change, and checkout still works until you save. Check the switch in both directions, by mouse, label and keyboard.
8. Two tabs: save in one, then in the other. The typed values stay, and reload asks first.
9. Empty settings table: the setup note, and a first save with only the name.
10. Offline: loading shows a retry, saving keeps what was typed.
11. Sign out, then use a customer and a suspended admin account: no settings shown.

Docs used: <https://ui.shadcn.com/docs/components/base/switch>, <https://ui.shadcn.com/r/styles/base-nova/switch.json>, <https://ui.shadcn.com/docs/rtl>.

## 36. Restaurant Settings Management — TASK 05: Restaurant location map

A full width "Restaurant location" card under the two cards of `/admin/settings`, saved by the same Save button and PATCH. **Written and read through only.** Nothing was run, and no test files were added.

### Files

```
src/app/[locale]/(admin)/admin/settings/
├── _components/location-card.tsx    search, current location, selected place, clear
├── _components/location-map.tsx     map, pin and zoom buttons (loaded in the browser only)
├── _hooks/use-restaurant-location.ts   the place in the form, address lookup, geolocation
└── _utils/location-view.utils.ts    where the camera goes
```

Changed: `settings-form.tsx`, `settings-skeleton.tsx`, `settings-page.types.ts`, the admin-settings form schema, types and utils, `messages/*.json` (`Admin.Settings.Location`). The customer address files were not changed.

**Reused:** `AddressSearch` (with its `AddressPage.search` text), `useReverseGeocoding`, `getCurrentCoordinates`, `roundCoordinates`, `toLngLat`, `formatCoordinates`, `DEFAULT_CENTER`, `getMapStyle`, `mapTilerKey`, the MapLibre worker setup and the menu's `ConfirmDialog`. No new packages, endpoints or schema changes.

### Behavior

- **Picking:** a map click, the end of a pin drag, a search suggestion or "Use my current location". Coordinates are rounded to 6 decimals and longitude is wrapped to -180..180. They are shown with 5 decimals.
- **No saved location:** the map opens on Alexandria with no pin, and nothing is marked as changed.
- **Address:** a suggestion brings its own. A click, drag or GPS place clears the old one and looks up the new one. The saved place is never looked up again.
- **Saving:** when the coordinates differ from the saved ones, `latitude`, `longitude` and `formattedAddress` (or `null`) are sent together. Otherwise none of them is.
- **Saving while the address is still being looked up** is allowed and saves no address. The card says so.
- **Clear location:** asks first, then sends three `null`s on the next save. `addressAr` and `addressEn` are not touched.
- **While saving:** the card can't be used, and a waiting GPS answer is dropped. A new copy of the settings (save or reload) drops it too.
- **Failures:** a missing key, a map that can't open or a failed lookup never clear the location or block the other settings.

### Known limits

- A point can't be picked on the map by keyboard. Search and current location work by keyboard.
- A double click zooms and also picks that point.
- Scrolling with the mouse over the map zooms it instead of scrolling the page, as on the customer map.
- The looked up address is in the language of the screen it was picked on.
- Address search only finds places in Egypt (the shared search).
- A saved location with no address stays without one until a new point is picked.
- No tests for the location changes, the hook or the map.

### Manual checks

1. `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
2. Both languages at 390 and 1440 px: card under the others, no sideways scroll, coordinates left to right.
3. No saved location: Alexandria, no pin, Save disabled.
4. Click, drag and search: the pin, address and coordinates agree. Pan and zoom change nothing.
5. Press Enter in the search box with and without a highlighted suggestion: nothing is saved.
6. Current location: allow, deny, and click the map while it is still waiting (the click must win).
7. Save and check the request has all three location fields. Save only a phone number: it has none of them.
8. Clear, cancel, clear again, save, reload the page.
9. Two tabs: change the location in one and save, then save in the other. Reload moves the pin to the saved place.
10. Block `api.maptiler.com`, and separately remove the key: errors are shown, the saved place stays, other settings still save.
11. Leave the page and come back with the browser's Back: the map still works.

Docs used: <https://visgl.github.io/react-map-gl/docs/api-reference/maplibre/map>, <https://visgl.github.io/react-map-gl/docs/api-reference/maplibre/marker>, `node_modules/next/dist/docs/app/guides/lazy-loading.md`.

## 37. Restaurant Settings Management — TASK 06: Customer open/close integration

Customers can't start anything new while the restaurant is closed. Everything they already have stays usable. **Written and read through only.** Nothing was run, and no test files were added.

### Files

```
src/features/restaurant-availability/
├── _components/availability-provider.tsx   the only query, shared through context
├── _components/availability-banner.tsx     under the navbar
├── _components/ordering-notice.tsx         short reason next to disabled buttons, and retry
├── _hooks/use-restaurant-availability.ts   query options and the hook
├── _services/availability-client.service.ts  calls GET /api/restaurant/settings
├── _types/availability.types.ts
└── _utils/availability.utils.ts            status, refusal codes, cache update
```

Changed: the customer layout, `product-form.tsx`, `quantity-input.tsx` (and its type), the cart item card, cart page and cart sheet, `checkout-content.tsx`, `use-place-order.ts`, `place-order.utils.ts`, the reorder hook, button and dialog, the order tracking button row, and `messages/*.json` (`RestaurantAvailability`). No endpoint, service, schema or package changes.

### Query and polling

- One query for the whole customer app, in the layout (still a Server Component). Cards have no timers.
- Every 30 seconds while the tab is visible, and again on focus and reconnect. Requests are cancelled with their `AbortSignal`.
- Components don't render again on an unchanged check. The last answer counts while a check is running and after it fails.

### States

| State | When | Ordering | Shown |
| --- | --- | --- | --- |
| loading | no answer yet | off | "Checking availability" on the product button |
| open | | on | nothing |
| closed | `isOpen` is false | off | banner with the working hours, as information only |
| unconfigured | no settings saved | off | "ordering unavailable" |
| unavailable | first check failed, or offline with no answer | off | warning with Retry, never "closed" |

### What is blocked

- **Product:** add to cart and save changes (page, dialog, editing from the cart), also from a form that was already open. Product cards still open the product.
- **Cart page and sheet:** no increasing, no checkout link. Removing and decreasing work. The cart is not changed.
- **Checkout:** the submit button, also on a direct visit. The form, address and cart stay, with links to the cart and menu. Right before a new order the restaurant is asked again (5 seconds at most). If that fails, the server decides.
- **Server refusal:** `RESTAURANT_CLOSED` or `RESTAURANT_NOT_CONFIGURED` updates the banner and buttons at once.
- **Reorder:** order page, tracking and the confirm dialog. An answer that arrives after closing adds nothing.

Tracking, order history, confirmation, accounts, notifications and the admin screens are not touched.

### Order recovery

An order that was sent but never answered can still be sent again while closed: the server returns the saved order before it looks at the opening state. The button stays on only while the browser holds such an attempt (one hour), and the check above is skipped only for the same order details. Different details get the closed message.

### Known limits

- `npm run build` was not run. The Next.js guide says to keep a query in prerendered pages behind `Suspense`. It was left out because it would wrap every customer page, and the installed TanStack code reads the clock only for a query that has data. The build has to confirm this.
- A closing can take up to 30 seconds to show. The server refuses the order either way.
- Offline, the last answer stays, so a button can look on. The server still decides.
- The prerendered product page shows "Checking availability" until the first answer.
- Each visible customer tab reads the settings every 30 seconds, and that public endpoint has no rate limit.
- A component used outside the provider counts as open. Only isolated renders, like the existing UI tests, do that.

### Manual checks

1. `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`.
2. Open: add, edit, increase, reorder and place an order as before.
3. Close from admin, keep a customer tab open: within 30 seconds the banner shows and buttons turn off. Reopen: they come back without a reload.
4. Both languages at 390 and 1440 px: banner, product page and dialog, cart page and sheet, checkout, reorder dialog.
5. Leave a product dialog, the reorder dialog and a filled checkout form open, close the restaurant, then use each one.
6. Close and submit at once, before the next check: the closed message shows, and the cart and form stay.
7. An item made unavailable in admin stays unavailable after reopening.
8. Lose the connection right after submitting, close the restaurant, submit again: the saved order opens, with no duplicate.
9. Block `/api/restaurant/settings`: browsing works, ordering is off with Retry, the cart stays.
10. Empty settings table: the unconfigured message.
11. Background tab: no requests. Return to it: one request at once.
12. While closed, tracking and notifications keep updating.

Docs used: <https://tanstack.com/query/v5/docs/framework/react/reference/useQuery>, <https://tanstack.com/query/v5/docs/framework/react/guides/window-focus-refetching>, `node_modules/next/dist/docs/app/guides/client-side-data-fetching/tanstack-query.md`.

## 38. Restaurant Settings Management — TASK 07: Delivery distance and pricing engine

Server code that works out a delivery fee from the road distance. **Nothing calls it yet:** checkout still charges the zone fee. Nothing was run, no live routing request was made, and no test files were added.

### Files

```
src/features/delivery-pricing/
├── _services/routing.service.ts          OpenRouteService call, timeout, errors, cache
├── _services/delivery-quote.service.ts   settings, address, zone, then the fee
├── _utils/delivery-pricing.utils.ts      fee formula and "is distance pricing set up"
├── _schemas/routing.schema.ts            coordinates and provider responses
├── _types/delivery-pricing.types.ts
└── _types/openrouteservice-js.d.ts       the package ships no types
```

Changed: `service-error.utils.ts` (`DeliveryPricingError`), `next.config.ts` (`serverExternalPackages`), `package.json`, `package-lock.json`. No schema, endpoint, checkout or UI changes.

### SDK and environment

- `openrouteservice-js` 0.4.1, no dependencies of its own. Installed with `--ignore-scripts`, because the project's `postinstall` runs `prisma generate`.
- `OPENROUTESERVICE_API_KEY`, server only. It is read when a route is asked for, so a missing key breaks nothing else. There is no `.env.example`.
- Request: `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car/json`, built by the SDK from our `host` plus `v2/directions/driving-car/json`. Checked by reading the SDK code, not by calling it. The old `api.openrouteservice.org` host was removed on 2026-11-24.
- Only the two coordinates are sent (`[longitude, latitude]`, restaurant first), with geometry and instructions off.
- SDK limits: its default host is the removed one; no types; no way to pass our own `AbortSignal`, only its `timeout`; its ESM build also writes `module.exports`, so it is left out of the server bundle.

### Which price

| Settings | Result |
| --- | --- |
| `pricePerKm` and `minimumDeliveryFee` both empty | `ZONE` |
| Some of location and the two prices missing | `ZONE` |
| All four set | `DISTANCE` |
| All four set, routing fails | `DeliveryPricingError`, never the zone fee |

The zone check comes first in every case. An address outside the zones is refused and never sent to the provider.

### Fee

`max(minimumDeliveryFee, distanceMeters / 1000 × pricePerKm)`, with Prisma `Decimal`. The distance is not rounded to whole kilometers. Only the result is rounded, to 2 places, `ROUND_HALF_UP`, and it must fit `Decimal(12, 2)`. Zero prices are allowed.

Worked by hand with 5.00 per km and a 30.00 minimum: 0, 500, 1000, 2500, 5000 and 6000 m give 30.00; 6500 → 32.50; 7500 → 37.50; 10000 → 50.00; 12500 → 62.50.

### Requests

- 6 seconds, then the SDK aborts the request. Reading the body of a refusal has 2 more. No retries.
- The same two points share one running request, and the distance is kept for an hour (500 at most, in this server instance's memory). Failures are not kept. Fees are never cached.
- The same two points give 0 m without a request.

### Error codes

| Kind | Codes |
| --- | --- |
| Setup | `ROUTING_NOT_CONFIGURED`, `ROUTING_ACCESS_DENIED` (401, 403), `ROUTING_REQUEST_REJECTED` (other 4xx), `INVALID_RESTAURANT_LOCATION`, `INVALID_PRICING_CONFIGURATION` |
| Temporary | `ROUTING_TIMEOUT`, `ROUTING_RATE_LIMITED` (429, or 403 "Quota exceeded"), `ROUTING_UNAVAILABLE` (network, 5xx), `ROUTING_INVALID_RESPONSE` |
| This address | `NO_ROUTE` (codes 2009, 2010, or an empty route list), `INVALID_CUSTOMER_LOCATION` |
| Numbers | `INVALID_DISTANCE`, `INVALID_DELIVERY_FEE` |

Address and zone problems keep using `ServiceError`. Nothing is logged, and the provider's error never leaves the routing service.

### Attribution (for Task 08)

A screen that shows a distance or a fee based on it needs to credit the provider and OpenStreetMap. HeiGIT staff say the results are CC BY-SA 4.0. The terms page did not load, so the exact wording is **not confirmed**. Usual wording: "© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors". Check it at <https://account.heigit.org/info/tos> before release.

### Known limits

- A route answer with no `distance` is refused. If the provider leaves a zero distance out, two different points on the same spot of road would fail. The provider's source doesn't settle this.
- The 403 and 429 meanings come from forum posts, not from reference docs.
- The cache is per server instance.
- A caller can't cancel a request early, it ends by the timeout.
- Nothing has been run, so types, lint, build and a real answer are unchecked.

### Left for Task 08

1. A quote for checkout: customer only, with a rate limit, because every new trip uses quota.
2. `placeOrder`: look for the saved order first (recovery must not depend on the provider), call `getDeliveryQuote` before the transaction, then inside it call `readQuoteInputs(request, tx)` and refuse if the zone, zone fee, location or prices changed.
3. Let checkout pricing take the quote's fee (it takes a zone fee number now).
4. Map `DeliveryPricingError` in `api-error.ts` (it would be a 500 today) and translate the codes.
5. Show the fee and the attribution.

### Manual checks

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`.
2. With the key, send the request above for two real points, and for two points a few meters apart. Check that `routes[0].summary.distance` is there in both.

Docs used: <https://github.com/GIScience/openrouteservice-js>, <https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/requests-and-return-types>, <https://giscience.github.io/openrouteservice/api-reference/error-codes>, <https://ask.openrouteservice.org/t/deprecating-api-openrouteservice-org-in-favour-of-api-heigit-org/7912>, <https://ask.openrouteservice.org/t/http-code-403-error/3879>, `node_modules/next/dist/docs/app/api-reference/config/next-config-js/serverExternalPackages.md`.

## 39. Restaurant Settings Management — TASK 08: Checkout distance pricing

Checkout now shows the server's delivery quote, and new orders are charged with it. **Nothing was run**, no live routing request was made, and no test files were added or changed. Replaces "nothing calls it yet" in section 38.

### Files

Created:

- `src/app/api/checkout/delivery-quote/route.ts`
- `src/shared/_services/open-restaurant.service.ts` (moved out of `place-order.service.ts`)
- `src/features/delivery-pricing/_schemas/delivery-quote.schema.ts`
- checkout `_hooks/use-delivery-quote.ts`, `_services/delivery-quote-client.service.ts`

Changed: `place-order.service.ts`, `checkout.service.ts`, `place-order.schema.ts` and types, `api-error.ts`, `service-error.utils.ts`, the orders route, the delivery-pricing services, utils and types (and the SDK declaration, for the ESLint warning), the checkout form, summary, content, types, utils, order hook and client, and `messages/*.json`. No schema, migration or package changes.

### Quote API

`POST /api/checkout/delivery-quote`, customers only (cookie or Bearer), body `{ "addressId": "..." }` and nothing else, `Cache-Control: private, no-store`.

```json
{ "success": true, "data": { "addressId": "...", "pricingSource": "DISTANCE", "distanceMeters": 7500, "deliveryFee": "37.50" } }
```

`distanceMeters` is `null` for `ZONE`. Errors are `{ "error", "code" }`:

| Status | Codes |
| --- | --- |
| 404 / 422 | `not-found`, `outside`, `ambiguous`, `unconfigured`, `RESTAURANT_CLOSED`, `RESTAURANT_NOT_CONFIGURED`, `NO_ROUTE`, `ADDRESS_LOCATION_INVALID` |
| 429 | `ROUTING_RATE_LIMITED`, with `Retry-After` |
| 503 | `ROUTING_TIMEOUT`, `ROUTING_UNAVAILABLE` |
| 500 | `DELIVERY_PRICING_UNAVAILABLE` (any setup problem, the real code is only logged) |

### Order creation

1. A saved order with the same `submissionKey` is returned at once. Nothing else is checked.
2. Outside a transaction: account, opening state, input, contact, address, zone, products and minimum amount. An order that would be refused here uses no routing quota.
3. Outside a transaction: `getDeliveryQuote`.
4. In the transaction: look for the key again, lock the settings row (`FOR SHARE`), repeat the checks of step 2 pricing with the quote's fee, then `readQuoteInputs` and compare the address location, zone, restaurant location and prices with the quote. Then save as before.

The fee the customer saw is sent as `expectedDeliveryFee`. It is only compared. A difference, or a changed input, is a 409 `DELIVERY_FEE_CHANGED` and nothing is saved. Leaving it out is accepted for a zone price only, so a distance-priced order can't skip the check.

**Recovery:** the expected fee is not part of the cart fingerprint or the saved submission. With no fee on the screen (closed, loading or failed), the button still works for a browser that holds an unanswered order, but only the same details are sent. Anything else stops with a message. A replayed order keeps its saved amounts. As before, the browser can't rebuild the same request once its address is deleted or edited. The order is then only found in the order history.

**Money:** the fee is a Prisma `Decimal` from the engine, saved in `Order.deliveryFee`. The total is added in piasters. The minimum order amount still counts food only. Old orders are never recalculated. The distance is not saved.

### Checkout screen

- The fee comes from the quote, not from the saved address. Distance pricing also shows subtotal, distance (meters under 1 km) and the credit line. Zone pricing looks as before.
- While loading or after a failure: no total with delivery, and no new order. Failures show a message, with Retry when it can help. Choosing another address, the cart and the typed details all stay.
- One query per customer and address (its location and zone fee are in the key), kept 5 minutes, no polling, no automatic retry, cancelled when the address changes. Nothing is asked while closed.
- A fee change clears the old quote, loads the new one and asks the customer to press confirm again.

### Rate limit

10 new routing requests per customer in 10 minutes, for quotes and orders together. Cached and shared requests don't count, and replays never get that far. **It is per server instance:** on serverless or several instances the real limit is higher, and a restart clears it. Calls to the quote endpoint itself are not limited, only the routing they cause. A shared store would be needed for a hard limit.

### Attribution

Shown under the summary for distance pricing only: "© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors", with links. **Owner to confirm:** the terms page (<https://account.heigit.org/info/tos>) only renders in a browser and could not be read, and no official page gave the exact wording.

### Known limits

- Mobile or other API clients must get a quote and send `expectedDeliveryFee`, or distance-priced orders are refused.
- Zone-priced checkout now also needs a successful quote before a new order can be sent.
- A changed pricing input gives `DELIVERY_FEE_CHANGED` even when the fee comes out the same, so the customer is told it changed and confirms again.
- A new order reads its data twice, before and inside the transaction.
- Instances cache distances separately. If the map data changes, they can differ for up to an hour and ask the customer to confirm again.
- Every address a customer picks can use one routing request.

### Manual checks

1. `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`.
2. Live: with a location and both prices set, pick an address. Compare the distance with a map and check the fee by the formula, in Arabic and English, mobile and desktop.
3. Clear one price: the zone fee shows, with no distance or credit line.
4. Change the price per km after the fee is shown, then confirm: the message, the new total, and no order until confirming again.
5. Remove the API key or block the provider: message and Retry, no order, cart and form kept.
6. Lose the connection while sending, then break the provider or close the restaurant, and confirm again: the same order, no duplicate.
7. Switch addresses quickly: the fee always matches the selected one.
8. Ask for more than 10 new locations in 10 minutes: the rate limit message.

### Left for Task 09

Existing tests should not need changes (they price by zone and send no expected fee), but none were run. New coverage needed: the quote endpoint (access, strict body, ownership, headers, 429, closed), distance-priced orders (missing or different fee, changes between quote and transaction, replay with the provider down), the rate limit, `isQuoteCurrent`, the quote hook and recovery without a fee, and the summary (distance format, credit line).

## 40. Restaurant Settings Management — TASK 08 correction: stale checkout address

**Defect:** a saved address edited elsewhere (same id) was ordered with the old page. When the new place had the same fee, for example both under the minimum, `expectedDeliveryFee` matched and the order was created (201).

**Fix:** checkout now says which saved version of the address the customer looked at. No schema change, the version is `Address.updatedAt`. **Nothing was run** and no test files changed.

### API

- `POST /api/checkout/delivery-quote` also returns `addressVersion` (ISO date), read from the same row as the location the fee was worked out for.
- `POST /api/orders` accepts `expectedAddressVersion`. A different saved version is **409 `DELIVERY_ADDRESS_CHANGED`** and nothing is saved.
- Leaving it out is still accepted for a zone price. A distance-priced order without it gets the same 409.
- A deleted address stays 404 `not-found`. The fee check is unchanged.

### How it stays consistent

1. A saved order with the same `submissionKey` is returned first, whatever happened to the address.
2. Before any routing request, the version is compared (before the zone, so a moved address says "changed", not "outside").
3. The quote is made outside the transaction and remembers the version it used.
4. The transaction locks the address row (`FOR SHARE`), so it can't be edited or deleted until the order is saved. It must still have both the expected version and the quote's version. The snapshot is taken from that locked row.

The quote's version is checked even when the client sends none, so an edit during a routing request is refused for everyone.

### Checkout screen

- The form remembers the version the customer picked. A background refresh shows the new address and fee, with the message and an "I reviewed the new address" button. A new order can't be sent until it is pressed. Typed fields stay, the others follow the saved address.
- After a 409 the addresses and the quote are loaded again. Nothing is sent again by itself.
- A quote for a newer version than the one on screen is not shown. The addresses are loaded first.
- A deleted address shows the existing "couldn't find this address" message and no other one is picked automatically. A moved address outside the zones also shows the coverage message.
- The form no longer restarts when the newest saved address changes. That could switch the selected address without saying so.
- The cart is never touched.

The version and the fee are not in the cart fingerprint. An unanswered order can still be sent again from the open page after its address changed. Once the form is reviewed or the page reloaded, changed fields make it a different request (as before).

Any edit of the address, the label included, asks for a new review.

### Manual checks

1. Open checkout, then in another tab move the address so the fee stays the same (both under the minimum). Confirm: message, no order, new address. Review, confirm: one order with the new address.
2. The same with only the written address changed, with a different fee, and with a move outside the zones.
3. Delete the address in another tab, then confirm: no order, pick another one.
4. Edit the address while the quote is loading, and just before confirming.
5. Change nothing: the order works.
6. Lose the answer of an order, edit the address, send again: the same order, no duplicate.
7. Add an address from checkout and come back: it is selected. This relied partly on the removed restart.

### For Task 09

Tests for the two new fields and the 409 (no order, items, snapshot, event or notification), a distance order without a version, an edit between quote and transaction, replay after an edit or a delete, and the form's review step.

## 41. Restaurant Settings Management — TASK 09: final tests and review

On `feat/restaurant-settings`. **The tests below are written and have NOT been run.** No test, type check, lint, build, server, browser, Prisma, database, install or live routing command ran in this task, so nothing here is claimed to pass. No production code changed. Nothing was committed or pushed.

The last results reported by the owner (TypeScript and ESLint clean, 94 related tests passing) are from **before** the Task 08 correction and before these tests.

### Open defects (found in review, not fixed)

This task only allowed test changes. No test asserts the wrong behavior as correct.

| # | Where | Expected | Actual |
| --- | --- | --- | --- |
| 1 | `src/app/[locale]/(admin)/admin/settings/_components/operations-card.tsx` (line 56), text `Admin.Settings.money.notActive` in `messages/en.json` and `ar.json` | With the location and both prices saved, the page says distance pricing is on | It always says distance pricing isn't active and delivery is charged as before. Customers are in fact charged by distance |
| 2 | `src/shared/components/address-editor/delivery-status-message.tsx`, text `AddressPage.delivery.available` | With distance pricing on, the address editor shows no fixed fee, or the distance price | It still shows the zone fee, for example EGP 20 where checkout charges EGP 62.50 |
| 3 | `prisma/schema.prisma`, comment in `RestaurantSettings` | Says the two prices drive the fee | Still says "not used yet: the zones still give the fee" |

**All three are fixed in section 42**, which also changes the fee rounding.

### What the feature does now

- Admin settings page (Arabic and English) with names, contacts, map location, hours, open/closed, minimum order and delivery prices.
- Language switcher in the admin header.
- Closing the restaurant blocks new orders on web and API, and the customer screens say so.
- Delivery fee by road distance in checkout, with a server quote, and protection against a changed price or address.

### Business rules to keep

- One settings row, `id = "restaurant"`. `currency` and `timezone` are read-only.
- A save made from an old version is refused with 409 `SETTINGS_CHANGED`.
- `isOpen` alone opens or closes. Opening hours are information. Equal hours are refused by the API.
- Closed: no new order, cart can still be reduced, a saved order is still returned on retry.
- Zones decide coverage first. Distance pricing needs the location and both prices, otherwise the zone fee applies.
- Fee = `max(minimumDeliveryFee, km × pricePerKm)`, 2 places, `ROUND_HALF_UP`. A routing failure never falls back to the zone fee.
- The minimum order counts food only. Past orders are never recalculated.
- The customer's fee and address version are only compared, never used: 409 `DELIVERY_FEE_CHANGED` or `DELIVERY_ADDRESS_CHANGED`, nothing saved.
- A repeated `submissionKey` returns the saved order before anything else is checked.

### Tests written

| File | Cases | Covers |
| --- | --- | --- |
| `tests/restaurant-settings-migration.test.mjs` (Task 01, extended) | 3 | Kept data, atomic failure, database rules. Added: edge coordinates, other minimums, clearing the new columns |
| `tests/restaurant-settings-api.test.mjs` | 21 | Admin access (cookie and Bearer, every refused account), origin and body errors, first save, partial update, validation, stale version, public field allowlist |
| `tests/restaurant-settings-form.test.mjs` | 21 | Form values and messages, save handling, markup in both languages, map and geolocation logic |
| `tests/admin-language-switch.test.mjs` | 2 | Labels, keeps path and query, no request |
| `tests/restaurant-availability.test.mjs` | 14 | Polling and refetch, closed banner, cart, add to cart, reorder |
| `tests/delivery-pricing.test.mjs` | 18 | Fee formula and rounding, which pricing applies, routing request, errors, timeout, cache (provider mocked) |
| `tests/delivery-quote.test.mjs` | 9 | Quote API access, ownership, errors, zone and distance modes, rate limit |
| `tests/checkout-delivery.test.mjs` | 14 | Order totals and snapshots, changed price or address, edits during ordering, replay, routing failures |
| `tests/checkout-delivery-ui.test.mjs` | 21 | Quote client and hook, order recovery, summary, errors, submit button |

No existing test was removed or weakened, and no other existing test file changed. No dependency was added for testing. The routing key in tests is fake, and no test calls the network.

### Not covered by these tests

- Row locks and two truly simultaneous transactions. The default test database is one PGlite connection (`TEST_DATABASE_URL` points one file at a real empty local Postgres; the new tests have no parallel-connection case).
- Anything needing a real browser (there is no DOM library).
- A real routing answer.

### Manual browser checks (Arabic and English, mobile and desktop)

1. Settings form: typing, unsaved state, save, the conflict dialog and "Load the latest", typed values kept after an error, a background refresh not hiding a conflict.
2. Map: click, drag the pin, pick a search result, "use my location" allowed and denied, clear and its confirmation.
3. Language switch on a page with a query string.
4. Close the restaurant with a product dialog, the cart sheet and the reorder dialog already open. Reopen and see them work again.
5. Checkout: switch addresses quickly; edit the chosen address in another tab; press "I reviewed the new address" and see typed fields kept.
6. The manual lists in sections 39 and 40.

### Live routing check (owner, with the real key)

Pick two real points and compare the distance with a map, then check the fee by hand. Also try two points a few meters apart (section 38). Confirm the attribution wording at <https://account.heigit.org/info/tos>.

### Configuration and limits

- `OPENROUTESERVICE_API_KEY`: server only, never `NEXT_PUBLIC_`. Without it, distance-priced checkout fails and zone pricing still works.
- `NEXT_PUBLIC_MAPTILER_API_KEY`: used by the maps, visible in the browser, so restrict it by domain in MapTiler.
- Routing: 6 second timeout. Distance cache (1 hour, 500 entries) and rate limit (10 new routes per customer in 10 minutes) live in each server instance's memory. Several instances raise the real limit, a restart clears both.
- The public `GET /api/restaurant/settings` and calls to the quote endpoint have no rate limit of their own.
- Mobile clients must get a quote and send `expectedDeliveryFee` (and `expectedAddressVersion` for distance pricing), or distance-priced orders are refused.

### Verification commands, in order (PowerShell, `TEST_DATABASE_URL` not set)

1. `npx prisma generate`
2. `npm test`
3. `npx next typegen`
4. `npx tsc --noEmit`
5. `npx eslint src tests`
6. `npm run build`

### Deployment

1. All six commands pass, and defects 1 and 2 are fixed.
2. Set both environment variables.
3. On a copy of the database first, then the real one (`DIRECT_URL` picks which): the check query in section 32 returns no rows, `npx prisma migrate status`, section 29 first if `20261231000000_single_role` is pending, `npx prisma migrate deploy`, **then** deploy the code. Section 32 says what to do if it stops.
4. In the admin page, save the location and prices only when distance pricing should start. Check `isOpen`.

## 42. Restaurant Settings Management — Final corrections and whole-pound delivery fees

On `feat/restaurant-settings`. **Written and reviewed by reading only. Nothing was run**: no test, type check, lint, build, server, Prisma, database, install or routing request. Nothing was committed or pushed. No schema, migration, package or API contract change.

### Resolved (the defects in section 41)

1. The settings page now says which pricing is in effect, from the newest saved settings, not from what is typed. Distance pricing needs the location and both prices; zero counts.
2. The address screens name the delivery area and say the fee is worked out at checkout. No zone fee, and no quote or routing request there.
3. The `schema.prisma` comment describes the current pricing.

### Customer checkout

- The summary shows subtotal, delivery fee and total, for zone and distance pricing alike. Discounts are already inside the item prices, as before.
- No distance anywhere on customer screens. The distance label function and its translations are gone. The map credit still shows for distance pricing.
- The quote API still returns `distanceMeters`, so it is visible in the browser's network tools.

### New fee rule (replaces the fee rules in sections 38 and 41)

`fee = max(ceil(minimumDeliveryFee), round_half_up(distanceMeters / 1000 × pricePerKm, 0))`

- Whole Egyptian pounds, with `Prisma.Decimal`, in `calculateDeliveryFee` only. The distance is not rounded first.
- A minimum of 30.50 means at least 31.
- With 5 per km and a 30 minimum: 1, 3.5 and 6 km cost 30, 6.4 km 32, 6.5 km 33, 8.9 km 45, 12.5 km 63.
- The API still sends text such as `"33.00"`.
- A fee that rounds above `9999999999.99` is refused (`INVALID_DELIVERY_FEE`).
- Zone fees, product prices, subtotals and totals are not rounded. Saved orders are not recalculated.
- A price change that leaves the rounded fee the same no longer asks the customer to confirm again, unless it happens while their order is being processed.

**On release:** a customer holding an older fee with piasters gets `DELIVERY_FEE_CHANGED` once and confirms again.

### Tests (not run)

| File | Change |
| --- | --- |
| `tests/delivery-pricing.test.mjs` | New expected fees; rounding around .50, unrounded distance, minimum with piasters, overflow after rounding |
| `tests/delivery-quote.test.mjs` | New expected fees; a zone fee keeps its piasters |
| `tests/checkout-delivery.test.mjs` | New expected fees; the fee read by confirmation, tracking, history and admin; price change against the rounded fee; replay of an order saved with piasters; moved address with the same rounded fee |
| `tests/checkout-delivery-ui.test.mjs` | Summary and form without distance, address delivery messages. The distance label test was removed with the function |
| `tests/restaurant-settings-form.test.mjs` | Pricing notice in both languages, each missing value, zeros, typed against saved values, teardown |

**The settings form test that failed once in the full run:** the cause is **not confirmed**, it could not be reproduced by reading. One real weak spot was fixed: each test removed the fake `window` while React could still have queued work that reads it. It now stays until the file ends. No assertion, timeout or production code was changed for it. `restaurant-availability.test.mjs` and `checkout-delivery-ui.test.mjs` set up `window` the same way and were left as they are. If any file fails again, keep the full output of that run.

### Remaining

- The "clear location" dialog says distance pricing "will need a location". With pricing on, clearing and saving actually returns to zone fees. The text was not changed.
- The settings notice says "Egyptian pound". The currency is fixed to `EGP`, so this holds unless it is changed in the database.
- The limits in section 41 stay (per-instance cache and rate limit, attribution wording, no real browser, real routing answer or parallel-order test).

### Manual checks (Arabic and English)

1. Settings: with location and both prices saved, the notice says distance pricing is on. Type in a price without saving: the notice doesn't change. Clear a price and save: it changes.
2. Address editor: a covered address shows no amount; an outside one still says so.
3. Checkout: subtotal, a whole-pound fee and the total, no distance, map credit present. Zero price and minimum gives 0.
4. Place that order: the same fee on confirmation, tracking, order history and the admin order page.
5. Open an older order with piasters: unchanged.

Verification commands: section 41.

---

## 43. Discounts and combos (MDC)

Branch `feat/ComboDiscountAdmin`. **Not committed. The migration has not been applied to any real database.**

### Decisions

- **Discount:** a whole percent from 1 to 99, on the product or its choices, never on extras. Omitted = untouched, `null` = the percent and its dates are removed. Refused when any price would round to zero. An old 0 or 100 stays until someone changes it.
- **Dates:** kept with a new percent, unless the admin picks "start now". Setting dates is not part of this work.
- **Combo:** the admin types the price and nothing changes it later. Two units or more to publish, 20 lines and 99 of each at most. Items: a fixed price product, one choice, or an add-on. Not by weight, not another combo. No new discount on a combo; an old one can only be removed.
- **Prices of the items:** the form sends the total the admin saw. If it is different now, the save is refused (`COMBO_PRICES_CHANGED`) and the form shows the new total.
- **Stop:** when an item of a published and available combo can't be sold, the combo stops (`comboStop = BLOCKED`) in the same transaction. When all items are back it becomes `READY`, and **only an admin** starts it again or leaves it off (`KEPT_OFF`, no more alerts).
- **The gate:** `getMenuProducts` checks the items every time, so the menu, the cart, reorder and the order itself refuse a combo with a missing item even if the stop isn't recorded yet.
- **Alerts:** in the admin bell, only for a page that asks with `?include=combos`. An older app gets the same feed and count as before.
- A choice inside a combo can be turned off (the combo stops). Archiving it or its product is still refused.

### Checklist

| ID | State | Evidence | Next |
| --- | --- | --- | --- |
| 01 Rules, schema, migration | verified | `combo-stop-migration` (old notifications and combo unchanged), `combo-stop` | Apply it, see release |
| 02 Menu header | verified | `admin-offers-ui`, browser | |
| 03 Discounts page and sheet | verified | `admin-offers`, `admin-offers-ui`, browser: stale copy, double click, cancel | |
| 04 Discount in the product form | verified | same, browser: undo, expired session | |
| 05 Combo rules on the server | verified | `admin-offers` | |
| 06 Automatic stop and decision | verified | `combo-stop` | |
| 07 Combo editor, picker, stop panel, bell | verified | `admin-offers-ui`, browser: price conflict, reactivate | |
| 08 Customer: contents, saving, stale carts | verified | `admin-offers-ui`, `combo-stop`, browser | |
| 09 Languages, sizes, permissions | verified | Arabic and English at 360, 390, 414, 768, 1440: no sideways scroll. 401 and 403 for each role, cookie and Bearer | |
| 10 Full checks | **3 tests failing** | Full run: 1154 of 1158. One fixed in the code. Three are `admin-order-actions.test.mjs:108`, which lists every column of a notification and doesn't know the new `comboEventId: null` | Add that column to the expected row, needs the owner's yes because it is an Orders test |

### Release order

1. Read only, before anything: combos on sale with a missing item. They close as soon as the new code runs.

   ```sql
   SELECT c."nameAr" AS combo, p."nameAr" AS item, v."nameAr" AS choice
   FROM "ComboItem" i
   JOIN "Product" c ON c.id = i."comboId"
   JOIN "Product" p ON p.id = i."productId"
   JOIN "Category" g ON g.id = p."categoryId"
   LEFT JOIN "ProductVariant" v ON v.id = i."variantId"
   WHERE c.status = 'PUBLISHED' AND c."isAvailable"
     AND (p.status <> 'PUBLISHED' OR NOT p."isAvailable" OR NOT g."isActive" OR p."pricingType" = 'WEIGHT'
       OR (p."pricingType" = 'VARIANT' AND (v.id IS NULL OR NOT v."isAvailable" OR v."archivedAt" IS NOT NULL OR NOT v."priceVerified" OR v.price IS NULL))
       OR (p."pricingType" = 'FIXED' AND (NOT p."priceVerified" OR p."basePrice" IS NULL)));
   ```

2. `npx prisma migrate deploy`. It only adds. The old code keeps working on it.
3. Deploy the code. **The new code doesn't work before step 2**, the menu included.

**Going back:** the old code ignores `comboStop`, so first turn off the stopped combos (`UPDATE "Product" SET "isAvailable" = false WHERE "comboStop" IS NOT NULL`), then put the old code back and leave the new columns. PostgreSQL can't drop enum values.

### Limits

- An order saves the name and price of a combo, not what was in it.
- A change made straight in the database is recorded as a stop only with the next change to that product. The gate blocks the combo meanwhile.
- Combos need an active category with the slug `combos`. The dashboard can add one (English name "Combos"), and turn it on since section 45.
- A combo without a photo leaves an empty area on the home card. It was like that before.
- `a picture that doesn't open` in `admin-product-options.test.mjs` can fail by chance: its random picture sometimes still opens.

### Follow-up: availability filter and recovery alerts (MDC-FIX, 2026-12-31)

**Implemented, nothing was run. Verification pending ChatGPT review.** No schema, migration or package change, and no saved row is rewritten. The checks in the table above are from before this.

| ID | State | What changed |
| --- | --- | --- |
| FIX-01 Filter | implemented | `getAdminProducts` read only the admin's switch. A published combo that is stopped (`BLOCKED`, `READY`, `KEPT_OFF`), or misses an item without a recorded stop, is now "unavailable". It uses `getMissingComponents`, the menu's own rule, before counting and paging, in one snapshot. Other products and drafts still go by the switch |
| FIX-02 What came back | implemented | A combo alert can have `recovery: { items, isBack }`: what the event before it missed and this one doesn't. One query for the whole page of alerts. `components` still means "missing then" |
| FIX-03 Texts | implemented | Same words in the list and the pop-up, Arabic and English. Only the current alert asks to start the combo |
| FIX-04 Tests | written, not run | `combo-stop` (11 new), `admin-offers-ui` (1 new). No old assertion changed |

- **"Back" or "no longer missing":** nothing saved says if an item was restocked or taken out of the combo. An alert says "back" only when the item is still in the combo and the combo wasn't edited after the event. So editing a combo later turns "back" into "no longer missing" in its older alerts.
- `isAvailable` in the API and the editor is still the admin's own switch, and the badges didn't change. A combo that misses an item without a recorded stop is listed as unavailable without a badge, its own page says why.
- The filter reads the items of every combo on sale that matches the search and category, not only one page.
- The combo's own name in an alert is today's name, the names of its items are from that moment.
- Row 10 above: the three expected rows in `admin-order-actions.test.mjs` now have `comboEventId: null`. Not run since.

### Follow-up: type tabs in menu management (2026-12-31)

**Implemented, nothing was run. Verification pending ChatGPT review.** No schema, migration or package change.

- `/admin/menu` has tabs above the list: all, products, extras, combos, discounts. The choice is `?type=` in the link and in `GET /api/admin/products`, and it is applied before counting and paging.
- Every product is in exactly one of products, extras and combos. `isComboWhere` sits next to `isCombo` and has to stay the same rule.
- Discounts is every product with a saved discount, also one that starts later or is over. Such a product is in its own type too.
- Changing the tab clears the category. "Clear filters" keeps the tab. The discounts page has no tabs.
- A saved discount has a column of its own in every tab, and a line of its own on the phone card: the percent, and if it is on, not started or over. The price there is still the one before the discount.
- Tests written, not run: one in `admin-products`, two in `admin-products-ui`.

## 44. Delivery Phase 01 (driver panel)

**Implemented on `feat/deliveryAdmin` (from `b3065c7`), nothing was run. Runtime verification is pending independent ChatGPT review.** No test, type check, lint, build, browser, request or database command was run. Nothing is staged or committed. No schema, migration, package or config change.

| ID | State | What it is |
| --- | --- | --- |
| DLV-01A | done | Decisions below |
| DLV-01B | implemented | `requireDriver`, `requireDriverMutation` (role, open account, a driver profile), the proxy, sign-in with an email or a username |
| DLV-02A | implemented | `driver-orders.service.ts`: orders in hand, one order, today's counts |
| DLV-02B | implemented | `(driver)/driver`: home, order, call, Google Maps |
| DLV-03A | implemented | The driver's own switch, through the admin's `updateDriverAvailability` and its version |
| DLV-03B | implemented | Account, password (the customer's form, now shared), sign out |
| DLV-04A | implemented | `driver-outcome.service.ts`, one transaction for both outcomes |
| DLV-04B | implemented | Delivered, only with `cashCollected: true` |
| DLV-05A | implemented | Failed, with a reason. "Other" needs words, 500 characters at most |
| DLV-05B | implemented | The admin's actions as they were. Closing a failure now also tells the customer |
| DLV-06A | implemented | The driver's own history, delivered and failed |
| DLV-06B | implemented | A driver feed, outcomes for admins, `DELIVERY_REVIEW_CLOSED` for customers |
| DLV-07A | implemented | The admin's order page asks again every 10 seconds while the order is on its way. Customer tracking already did |
| DLV-07B | nothing to change | The report queries read the new rows as they are |
| DLV-08A | written, not run | List below |

### API, drivers only, cookie or Bearer, `private, no-store`

| Route | What |
| --- | --- |
| `GET /api/driver/me` | Account and availability |
| `PATCH /api/driver/availability` | `{ isAvailable, expected: { availabilityVersion } }`. 409 `DRIVER_CHANGED`, `DRIVER_NOT_ACTIVE` |
| `GET /api/driver/orders` | Orders in hand and today's counts |
| `GET /api/driver/orders/[attemptId]` | The order while it is in hand, a receipt after. 404 for anything else |
| `POST /api/driver/orders/[attemptId]/deliver` | `{ cashCollected: true }`. 409 `DELIVERY_ALREADY_RECORDED`, `DELIVERY_ATTEMPT_CHANGED` |
| `POST /api/driver/orders/[attemptId]/fail` | `{ reason, note? }`. The same conflicts |
| `GET /api/driver/history` | `outcome`, `page`, `limit` |
| `GET`, `PATCH /api/driver/notifications` | `cursor`; `id` marks it as read |

The bodies come without `{ success, data }`, like the notifications API. Password and sign out are Better Auth's own endpoints.

### Rules

- The link has the **attempt's** id, not the order's. A page from before a replacement can't end the new assignment, even when the order comes back to the same driver.
- Lock order: the order, then the attempt. The order update already asks for the exact attempt and driver. After waiting for a lock Postgres checks the order row again but not the attempt, so the attempt update asks again and undoes everything if it lost.
- 404 when the attempt isn't and never was this driver's, 409 when it is theirs but it ended or was taken back.
- Availability never touches an order in hand. Busy comes from the active attempt and is never saved.
- Delivered saves `deliveredAt` and `COLLECTED`. Failed saves neither, so it is never a sale.
- "Today" starts at midnight in the restaurant's timezone.
- After the delivery ends, the driver keeps the order number, the customer's name, the time, and the amount or the reason. No phone and no address.
- A driver can't use `/update-user`. The restaurant keeps the name, phone and username.
- A driver only opens `/driver`. Every customer and guest page sends them there, and an admin is sent from there to `/admin`.

### Who is told

| Event | Customer | Admins | Driver |
| --- | --- | --- | --- |
| Assigned | `ORDER_OUT_FOR_DELIVERY` | - | `DRIVER_ASSIGNED` |
| Driver replaced | `ASSIGNMENT_UPDATED` | - | the old one `ASSIGNMENT_CANCELLED`, the new one `DRIVER_ASSIGNED` |
| Delivered | `ORDER_DELIVERED` | `ORDER_DELIVERED`, if `notifyDeliveryOutcome` | - |
| Failed | `DELIVERY_FAILED`, without the reason or the note | `DELIVERY_FAILED`, if `notifyDeliveryOutcome` | - |
| Assigned again after a failure | `ORDER_OUT_FOR_DELIVERY` | - | `DRIVER_ASSIGNED` |
| Failure closed | `DELIVERY_REVIEW_CLOSED`, without the reason | - | - |

- An admin who is also the order's customer gets only the customer's one.
- Admins get outcomes only from a page that asks with `include=outcomes`, so an older app doesn't get a type it can't show. The customer feed has no such switch: **an app for customers has to know `DELIVERY_REVIEW_CLOSED`**.

### Moved

- `order-location-map.tsx` → `src/shared/components/location-map.tsx`. The customer's `password-form.tsx` and its schema → `src/shared`.

### Tests, written and not run

- New: `driver-access`, `driver-orders`, `driver-outcomes`, `driver-ui`, with `driver.helpers.mjs`.
- Added to: `admin-notifications`, `auth`, `notification-sound`, `order-details-ui`, `proxy`.
- Expectations changed because the rule changed: closing a failure now sends a notification (`admin-order-actions`, `order-actions-ui`, `notification`), and a driver no longer opens customer pages (`proxy`).
- PGlite has one connection, so it can't prove the row locks. Run `driver-outcomes` with `TEST_DATABASE_URL` on a throwaway Postgres.

### Limits

- The combo migration in section 43 still has to be applied before this code is released.
- New orders reach the driver's page by asking every 10 seconds, only while the page is open. No push notifications.
- The driver bell, sounds, dialogs, map and responsive sizes were never seen in a browser.

### Follow-up: DLV-FIX (2026-12-31)

**Found by the independent review of the work above (ChatGPT, not run here):** build, typegen, TypeScript, ESLint and diff checks passed. The full run had 1,206 passes of 1,208, and one of the two failures stopped all eight `driver-ui` cases from loading. The 16 outcome tests passed on an isolated PostgreSQL. A failed attempt, a new assignment, 115 EGP collected and 100 EGP of sales were confirmed in the browser and the API.

**The changes below are written and not run. Verification pending ChatGPT review.** No production query, API, schema or package changed.

| ID | State | Cause and change |
| --- | --- | --- |
| DLV-FIX-01 | written, not run | Only the test was wrong. Prisma's pg adapter replaces the offset of a raw `timestamptz` with `+00:00` without converting it, so Cairo's midnight was read as UTC's. The test now takes the day from `getToday`, and PostgreSQL gives its start as a number. It starts over if midnight passes meanwhile. Same three rows, same expected counts |
| DLV-FIX-02 | written, not run | The test loader reads every file as TSX, where `<T>(` looks like JSX. Now `<T,>(` in `use-driver-queries.ts` and `driver-client.service.ts`, as in `admin-settings.service.ts`. The loader didn't change |
| DLV-FIX-03 | written, not run | `DRIVER_ASSIGNED` said the order is with the driver now, also long after it ended. It now says it was assigned at that time, in both languages, in the list and the pop-up. One new case in `driver-ui` |
| DLV-FIX-04 | read only, no change | No defect found in the source. Without `NEXT_PUBLIC_MAPTILER_API_KEY` at build time the fallback is what should show. That doesn't say anything about the real key |

- **Raw queries:** don't return a `timestamptz` from `$queryRaw`. Return a number or a UTC `timestamp`. No query in `src` returns one today.
- **Map, still to check with a configured build:** drawing, the key and its domain limits, the worker file. If the provider hangs without an error, the placeholder stays, because there is no time limit. The Google Maps link works without the map.

## 45. Phase 02: Menu Finalization (2027-01-01)

**Code Reviewed — Pending Final QA** (ChatGPT's static review, relayed by Osama). **Nothing was run:** no tests, typegen, TypeScript, lint, build or browser. On `feat/deliveryAdmin` over `978ba6b`, uncommitted. No schema, migration, package, auth or Checkout change.

| ID | State | What |
| --- | --- | --- |
| MF-01A | written | Release order below |
| MF-01B | written | Behavior table below |
| MF-02A | implemented | `PATCH /api/admin/categories/[categoryId]/status` with `{ isActive, updatedAt }` |
| MF-02B | implemented | The combos stop or recover in the same transaction, each with one event |
| MF-03A | implemented | A turn on / turn off button in each row, with a question first |
| MF-03B | implemented | The availability filter knows the category, the menu's lists and pickers load again |
| MF-04A | read only, no change | No difference found between the discount and combo code and section 43 |
| MF-04B | read only, no change | The four price examples of the brief are already in `admin-offers.test.mjs`. One finding below |
| MF-05A | implemented | The combo card on the home page has a picture for a missing or broken photo |
| MF-06A | written, not run | Arabic, English, labels, tests |
| MF-06B | written | This section |

### Behavior

| Case | Customer | Dashboard |
| --- | --- | --- |
| Category off | The category, its products and its extras are gone, also from checkout and reorder. A cart keeps the item as unavailable | Published products in it are "unavailable", their own switch stays. Drafts go by their switch |
| It has an item of a combo on sale | The combo is gone | One `STOPPED` and one alert for each admin, however many items it lost |
| Category back on | Only what is published and available | Such combos are `READY` or partly recovered. Only an admin starts them |
| Combo kept off, or turned off by an admin | No change | No event |
| The combos category itself | Its combos are hidden, and come back with it | No stop and no alert, nothing is missing |

### The contract

- Cookie with a trusted origin, or Bearer. Answers 200 with the category, 400, 401, 403, 404, 415, and 409 `CATEGORY_CHANGED`.
- Asking for the state it already has gives 200 and changes nothing, even with an old date, so a retry is safe. The opposite state with an old date is 409.
- The old `PATCH /api/admin/categories?id=` still ignores `isActive`.
- A change gives the category a newer `updatedAt`, so a name window that was open before it gets 409.
- Locks: the products' advisory lock, then the category. Saving a product takes them in the same order.
- `syncCombos` now writes all events, alerts and states of one change together, instead of one combo at a time.

### Files

- New: `src/app/api/admin/categories/[categoryId]/status/route.ts`, `categories/_components/category-status-button.tsx`.
- Changed: `admin-categories` schema and service, `combo-stop.service.ts`, `admin-products.service.ts` (filter), the categories table, hook and client service, `combo-card.tsx`, both message files.
- Tests: `admin-categories`, `admin-categories-ui`, `combo-stop`, `admin-products`, `admin-offers-ui`, `helpers`. In `admin-categories-ui` two old expectations changed, because each row has one more button.

### Release

1. The read-only query of section 43. 2. The migration `20261231180000_combo_stops`. 3. The code. Whether a real database has that migration is **unknown here**.

Going back: turn on the categories that were turned off first, the older code has no button for it. Then follow section 43.

### Not done, waits for Osama

- **BLOCKS THE RELEASE. Price changed during checkout:** the server checks the delivery fee and the address the customer saw, but not the price of the food. If it changes while the page is open, the order is saved at the new price without a warning. Proposal: an optional `expectedSubtotal`, and 409 when it differs. Checkout is protected, so it needs its own approval. Osama made it mandatory before any release. **Implemented in section 49, pending code review and Final QA.**
- **Photos nobody uses:** a replaced photo stays in the `images` bucket. Proposal, only after approval: list `products/*.webp` read only, compare with every `Product.imageUrl` (archived ones too), leave out files newer than 24 hours because a form can be open on them, review the list by hand, then delete. No tool was written and nothing was listed.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-02-01 | 401 and 403, a foreign origin, a bad Bearer |
| QA-02-02 | Old copy, double click, two admins at once |
| QA-02-03 | A combo with two items of one category: one event, one alert for each admin |
| QA-02-04 | Partly back, then back: `READY`, never on sale by itself |
| QA-02-05 | Kept off and turned off by an admin stay so |
| QA-02-06 | The combos category: hidden, no alerts |
| QA-02-07 | Filter, total and pages, discounts too |
| QA-02-08 | Old cart, reorder, an extra whose category is off |
| QA-02-09 | A category change next to a reorder and a product save, on a real PostgreSQL |
| QA-02-10 | Both languages, 360 to 1440 px, keyboard, focus after the question closes, dragging next to the new button |
| QA-02-11 | A combo card with a missing and with a broken photo |

## 46. Phase 03: Dashboard Overview (2027-01-01)

**Code Reviewed — Pending Final QA (static review by ChatGPT, relayed by Osama). Nothing was run:** no tests, typegen, TypeScript, lint, build or browser. Uncommitted, in the same tree as section 45. No schema, migration, index, package, auth or Checkout change.

| ID | State | What |
| --- | --- | --- |
| OV-01 | implemented | `/admin/overview`. `/admin` is still the board and still opens after signing in, the sidebar now calls it "Operations board" |
| OV-02 | implemented | The figures below |
| OV-03 | implemented | `getAdminOverview`: three more queries in the report's own transaction |
| OV-04 | implemented | Four cards, sales by day with a table, statuses, products, drivers |
| OV-05 | written, not run | `admin-overview.test.mjs`, `admin-overview-ui.test.mjs`, `admin-sidebar.test.mjs` |

### Figures (approved by Osama)

| Figure | Meaning |
| --- | --- |
| Sales | As in section 31: `subtotal` of `DELIVERED` orders by `deliveredAt`, no delivery fee |
| Delivered orders | How many those are |
| Average | Sales divided by those same orders. None: "no average", never zero |
| Incoming orders | Created in the period, all seven statuses. The report still lists five |
| Products, drivers | The report's own lists: top 3, and top 10 by the same order |

- **Compared with** the period right before. If the chosen one isn't over, only the same days and clock time of the one before count. A shorter month before is never passed.
- **No percentage** when the previous figure is zero, when it has no average, or when the first record is later than the start of the previous period.
- **Sales by day:** one day alone shows its week. A day that hasn't come yet says so, it isn't a zero.
- A status links to the orders page for one day only, that page has no filter for a week or a month.

### Files

- New: `admin/overview/` (`page`, `error`, `overview-view`, `overview-cards`, `sales-chart`, `overview.utils`).
- Changed: `admin-report` service, types and utils. Reports components: `ReportFilters` takes a path, and the alerts, the note and two panels are components of their own, same markup. Sidebar, breadcrumb, both message files.
- Unchanged on purpose: `GET /api/admin/reports` and the CSV. The overview has no API of its own.

### Open

- **Release blocker, not touched here:** the food price that changes during checkout, section 45.
- **Coupons (Phase 06):** decide whether sales and the average are before or after a coupon. Today they are `subtotal`, so a discount saved in another column would not lower them.
- `admin-app.pdf` couldn't be shown here, so the page follows the reports page and not a drawing.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-03-01 | Not signed in, a driver and a customer can't open the page |
| QA-03-02 | Same figures on the overview, the report and the CSV for a day, a week and a month |
| QA-03-03 | Period edges, a month after a shorter one, both Cairo clock changes, on a real PostgreSQL |
| QA-03-04 | Failed then delivered: one sale, two attempts. Undated orders only in the warning |
| QA-03-05 | No records, an empty period, a previous zero |
| QA-03-06 | Both languages, 360 to 1440 px, the chart in both directions, 31 days on a phone |
| QA-03-07 | Keyboard and screen reader: filters, status links, the table |
| QA-03-08 | The board: same address, dragging, after signing in, old links |
| QA-03-09 | How long the page takes with many orders |

Next: section 47.

## 47. Phase 04: Staff roles and permissions (2027-01-01)

**Code Reviewed — Pending Final QA (static review by ChatGPT, relayed by Osama). Nothing was run:** no tests, typegen, TypeScript, lint, build, browser, Prisma CLI or database. Uncommitted, in the same tree as sections 45 and 46. **The migration is only a file, it wasn't applied anywhere.**

| ID | State | What |
| --- | --- | --- |
| RB-01 | done | Every admin page, API, notification and Better Auth admin endpoint. The full API list is in `admin-staff.test.mjs` |
| RB-02 | approved by Osama | Four new roles, the table below |
| RB-03 | implemented | `requireAdmin("…")`, `requireAdminMutation("…")` and `getAdmin("…")`, all from one map in `src/lib/permissions.ts` |
| RB-04 | implemented | `/admin/staff`, `GET`/`POST /api/admin/staff`, `PATCH /api/admin/staff/[staffId]` |
| RB-05 | written, not run | `admin-staff.test.mjs`, `admin-staff-ui.test.mjs`, `staff-roles-migration.test.mjs`, and changes in ten older files |

### Roles

`admin` is the owner now. An account still has exactly one role.

| Permission | admin | manager | cashier | menu_manager | accountant |
| --- | --- | --- | --- | --- | --- |
| `orders.view`, `orders.process` | yes | yes | yes | | |
| `orders.cancel` (cancel, close a failure) | yes | yes | | | |
| `customers.manage`, `drivers.manage`, `settings.manage` | yes | yes | | | |
| `menu.manage` | yes | yes | | yes | |
| `reports.view`, `reports.export` | yes | yes | | | yes |
| `staff.manage` | yes | | | | |

- No permission named, or an unknown one, is refused, also for the owner. Audit, coupons and home content get theirs in their own phases.
- First page: `/admin` for the first three, `/admin/menu`, `/admin/overview`. Staff who open a page that isn't theirs go there.

### Rules

- **Owner:** nobody changes their own role or suspends themselves. Each staff change locks both accounts and checks the owner again, so two owners can't stop each other.
- **Better Auth admin plugin:** it can't change a staff account, make one or give a staff role, not even for an owner. Before, any admin could promote a customer or ban another admin there. Accounts of customers and drivers work as before.
- **New staff:** no password is set and nothing is sent. They use "forgot password", so the site's email must work. A used email is refused, a customer or driver is never turned into staff.
- A new role, a suspension and a reactivation end that person's sessions.
- **Notifications:** orders and delivery outcomes go to `orders.view`, combos to `menu.manage`. The feed, the count and marking as read follow the role of now.
- **Protected files changed, as approved:** `auth.ts`, `api-auth.ts`, `permissions.ts`, `proxy.ts`, the sign-in redirect, the header and sidebar, and only who gets the notification in `place-order.service.ts` and `driver-outcome.service.ts`.

### Test expectations changed on purpose

`single-role`, `admin-customer-sessions` and `admin-driver-accounts` expected the plugin to make, change and ban administrators. They now expect 403.

### Rollout

1. List every `admin` account first (id and email). **Each one becomes an owner.** Stop the ones that shouldn't be.
2. Apply `20270101000000_staff_roles`. It only widens `user_role_check`, no account changes, and the old code works with it.
3. Deploy the code. Until the migration is applied, adding staff fails.
4. **Rollback:** the code only. The old code refuses the new roles. Keep the constraint while such accounts exist.
5. **No owner can sign in:** "forgot password" first. If no active owner is left, a person with database access sets `role = 'admin'`, `banned = false` and `archivedAt = NULL` on one known staff account, and writes down who and when.

### Open

- **Release blocker, not touched here:** the food price that changes during checkout, section 45.
- The cashier can't mark a product as sold out: that is part of editing the product.
- An old `admin` account that also has a driver profile can't be made a driver again from the app.
- An owner can still list accounts and end sessions through the plugin's own endpoints. No page uses them.
- Better Auth's rules were read in the installed 1.7.31 source, not on its docs site.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-04-01 | All test files, on the in-memory database and the two-owners test on a real PostgreSQL |
| QA-04-02 | The migration on a copy with real accounts, before and after |
| QA-04-03 | Sign in as each role, by cookie and Bearer: first page, menu, direct links, APIs |
| QA-04-04 | Change a role and suspend while that person has a page open |
| QA-04-05 | A new member from adding to the first sign-in, with a real email on staging |
| QA-04-06 | Order, delivery and combo notifications for each role, sound included |
| QA-04-07 | The staff page in both languages, 360 to 1440 px, keyboard and screen reader |
| QA-04-08 | Customers, drivers, checkout and delivery work as before |

Next: section 48.

## 48. Phase 05: Activity log (2027-01-01)

**Code Reviewed — Pending Final QA (static review by ChatGPT, relayed by Osama). Nothing was run:** no tests, typegen, TypeScript, lint, build, browser, Prisma CLI or database. Uncommitted, in the same tree as sections 45 to 47. **The migration is only a file, it wasn't applied anywhere, and the Prisma client wasn't generated.**

| ID | State | What |
| --- | --- | --- |
| AL-01 | done | Order and combo events already had an actor. Menu, settings and account changes had none |
| AL-02 | done | One new table, `AuditEvent`, only for what had none. `OrderEvent` and `ComboEvent` are read as they are |
| AL-03 | done | Each change and its event are saved in one transaction |
| AL-04 | done | `/admin/activity` and `GET /api/admin/activity`, read only, with filters and older pages |
| AL-05 | written, NOT RUN | `admin-activity`, `admin-activity-ui` and `audit-migration` tests. `admin-staff` and `admin-sidebar` know the new page |

### Where

- Writer: `src/shared/_services/audit.service.ts`. The only fields that can be saved or shown: `src/shared/_schemas/admin-activity.schema.ts`. Coupons and home content add their fields there, and their entities in a migration of their own.
- Reader: `src/shared/_services/admin-activity.service.ts`. Page: `src/app/[locale]/(admin)/admin/activity/`.
- The services of products, extras, categories, settings, staff, drivers and customers now get the signed-in account from their routes. Requests and answers didn't change.

### Rules

- **Who sees it:** `activity.view`, only the owner. Nothing in the app edits or deletes the history, and nothing removes old rows.
- **Actor:** the account, plus its name and role as they were then. A combo that stopped or became ready by itself is "automatic". Another event without an account is "deleted account".
- **Nothing changed, nothing saved:** also for the same request sent again. One save is one event, with all its fields.
- **From and to:** prices, choice prices, discount, status, availability, category, combo items, minimum order, delivery prices, hours, switches, roles.
- **Only "changed", no value:** descriptions, images, extras, order, the restaurant's phone, email and address, and names and phones of people.
- **Never saved:** passwords, tokens, request bodies, sessions, customer addresses, suspension reasons. Customers and drivers are only `CUS-001` and `DRV-001`.
- "Price changed" finds every save with a price in it, but not the first price of a new product.
- Days are the restaurant's, summer time included.

### Different from the plan

- No index on entity and `entityId`: no page asks for the history of one thing yet.

### Rollout

1. Apply `20270101000000_staff_roles`, then `20270101120000_audit_events`, **before the code**. Without the table every save in the menu, settings and accounts fails.
2. It adds an index to `OrderEvent` and `ComboEvent`. New order events wait while it is made, so choose a quiet time.
3. `prisma generate` runs on install. Deploy the code.
4. **Rollback:** the code only. The old code works with the new table, but saves nothing in it. Keep the table.

### Open

- **Release blocker, not touched here:** the food price that changes during checkout, section 45.
- Changes from before this release have no details, and weren't guessed from today's data.
- Not in the history: signing in and out, exporting a report, an uploaded image that wasn't saved on a product, a driver's own availability switch, and what an owner does directly through Better Auth's plugin endpoints.
- Order and combo events don't save the role, and show the account's name of now.
- Product names are shown in Arabic on the English page too.
- The table grows forever. Removing old rows needs a decision first.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-05-01 | All test files, on the in-memory database |
| QA-05-02 | The migration on a copy, how long the two indexes take, then the old code with the new table |
| QA-05-03 | Two staff editing one product at once, and a failed save, on a real PostgreSQL |
| QA-05-04 | Change a price, a discount, a role, the settings and a customer, then find each by staff, day, action and type |
| QA-05-05 | Search the table for a phone, an email, an address and a suspension reason: nothing |
| QA-05-06 | Every other role by page, API, cookie and Bearer |
| QA-05-07 | Days around midnight and around both clock changes |
| QA-05-08 | The query plan with a real number of order events, first page and an old one |
| QA-05-09 | The page in both languages, 360 to 1440 px, keyboard and screen reader |
| QA-05-10 | Menu, settings, staff, driver and customer pages save as before |

Next: section 49.

## 49. Phase 06: Coupons (2027-01-01)

**Code Reviewed — Pending Final QA (static review by ChatGPT, relayed by Osama). Nothing was run:** no tests, typegen, TypeScript, lint, build, browser, Prisma CLI or database. Uncommitted, in the same tree as sections 45 to 48. **The migration is only a file, it wasn't applied anywhere, and the Prisma client wasn't generated.**

| ID | State | What |
| --- | --- | --- |
| CP-01 | done | Rules approved by Osama, listed below |
| CP-02 | done | `Coupon` table, and `couponId`, `couponCode`, `discount` on `Order` |
| CP-03 | done | `/admin/coupons`: add, edit, turn on and off. No delete |
| CP-04 | done | The server works out the discount, for the preview and for the order, in one function |
| CP-05 | done | Coupon field at checkout, and the discount in every place an order's amounts are shown |
| CP-06 | done | Reports and overview are after coupons, with the discounts as a figure of their own |
| Release blocker of section 45 | done | A food price that changed during checkout is a 409, never charged silently |
| Tests | written, NOT RUN | `coupons`, `coupons-ui`, `coupons-migration`, and new cases or expectations in 14 older files |

### Where

- Price: `src/shared/_utils/checkout-pricing.utils.ts`. Who may use a coupon: `src/shared/_services/coupon.service.ts`. Order: `place-order.service.ts`.
- Staff: `src/shared/_services/admin-coupons.service.ts`, `/api/admin/coupons`, `src/app/[locale]/(admin)/admin/coupons/`.
- Customer: `POST /api/checkout/coupon` (cookie or Bearer), `use-coupon.ts` and `coupon-card.tsx` in the checkout folder.
- Migration: `20270101180000_coupons`.

### Rules

- **Code:** 3 to 20 English letters or digits. Small letters and Arabic digits are the same code. It never changes after it is added.
- **Discount:** 1 to 100%, with an optional maximum, or whole pounds. Rounded to a whole pound, never more than the items it applies to.
- **Applies to** normal items with their extras. Not to combos, items on sale or delivery. Nothing to take off is a refusal, so no use is lost.
- **Minimums:** the restaurant's and the coupon's are compared with all the food before the discount.
- **Period:** whole days at the restaurant, both included. **Limits:** in total and for each customer, both optional.
- **A use is the order itself.** Rejected and cancelled orders don't count. A failed delivery does, after it's closed too.
- **Last use:** the coupon's row is locked while the order is saved, so two customers can't both get it.
- **Who:** `coupons.manage`, the owner and the manager. Every change is in the activity log.
- **Private codes:** no list for customers. Unknown, off, out of its days and used up all get the same answer. Ten wrong codes in ten minutes stop that customer's tries.

### API for other clients

- `POST /api/orders` takes `expectedSubtotal`, `expectedLineTotals` (section 52), `couponCode` and `expectedDiscount`, all optional. They are only compared. A coupon without the right `expectedDiscount` is a 409.
- New 409 codes: `ORDER_PRICE_CHANGED`, `COUPON_DISCOUNT_CHANGED`. New 422 codes: `COUPON_NOT_AVAILABLE`, `COUPON_ALREADY_USED`, `COUPON_MINIMUM_NOT_REACHED`, `COUPON_NOT_APPLICABLE`. 429: `COUPON_RATE_LIMITED`.
- Order answers have two more fields, `couponCode` and `discount`. `subtotal` is still the food before the discount.
- A client that doesn't send `expectedSubtotal` works as before, so **it isn't protected from a price change**.

### Reports

Sales, the average and the daily chart are after coupons. Sales by category are before them and say so, because an order's discount isn't split between its items. So the categories can add up to more than the sales. Old orders have a discount of 0, so old figures don't change.

### Release

1. Apply `20270101120000_audit_events`, then `20270101180000_coupons`, **before the code**. The new code reads the new columns for every order.
2. It adds an index and a check to `Order`. New orders wait while they are made, so choose a quiet time.
3. `prisma generate` runs on install. Deploy the code.
4. **Rollback:** the code only. It ignores coupons. Keep the columns. Totals stay right, but the older code hides the discount row and its sales are before the discount.

### Open

- The limit on wrong codes is in the memory of one server. With several servers each counts alone.
- An add-on in the combos category counts as a combo, so it takes no coupon when it is ordered on its own.
- Left for later with Osama's approval: coupons for some categories or products, a field in the cart, free delivery, points and referrals.
- The two older items of section 45 that wait for Osama, unused photos included, weren't touched.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-06-01 | All test files, on the in-memory database |
| QA-06-02 | TypeScript, lint and build after `prisma generate` |
| QA-06-03 | The migration on a copy, how long `Order` is locked, then the old code with the new columns |
| QA-06-04 | Two customers and one last use at the same moment, on a real PostgreSQL |
| QA-06-05 | An edit or a stop of the coupon while an order with it is being saved |
| QA-06-06 | The five agreed examples, from the coupon field to the order, the driver's cash and the report |
| QA-06-07 | Change a price while checkout is open: a message, the new total, then the order goes through |
| QA-06-08 | Lost answer with a coupon, then send again: one order and one use |
| QA-06-09 | Reject, cancel and fail an order, and count the uses each time |
| QA-06-10 | First and last day around midnight in the restaurant's timezone |
| QA-06-11 | Every other role by page, API, cookie and Bearer |
| QA-06-12 | Orders from before the migration: account, admin, driver, reports and the file |
| QA-06-13 | Checkout and `/admin/coupons` in both languages, 360 to 1440 px, keyboard and screen reader |

Next: section 50.

## 50. Phase 07: Home page and content (2027-01-01)

**Code Reviewed — Pending Final QA (static review by ChatGPT, relayed by Osama). Nothing was run:** no tests, typegen, TypeScript, lint, build, browser, Prisma CLI or database, and no picture was uploaded. Uncommitted, in the same tree as sections 45 to 49. **The migration is only a file, it wasn't applied anywhere, and the Prisma client wasn't generated.**

| ID | State | What |
| --- | --- | --- |
| HM-01 | done | Hero: texts, picture and where its button goes, or back to the built-in one |
| HM-02 | done | Up to three banners, on or off. Plain cards, no carousel |
| HM-03 | done | Pictures go through the menu's upload checks, into `home/` of the same bucket, up to 1920 px |
| HM-04 | done | Order and visibility of the five sections under the hero |
| HM-05 | done | One save, a preview in both languages, stale saves refused, and the contract below |
| Tests | written, NOT RUN | `home-content`, `home-content-ui`, `home-content-migration`, and new cases in `admin-staff` and `admin-activity-ui` |

### Where

- Shared: `src/shared/_schemas/home-content.schema.ts`, `_types/home-content.types.ts`, `_utils/home-content.utils.ts`, and `src/shared/components/home/` for what customers and the preview both show. The hero moved there from the customer home.
- Staff: `src/shared/_services/admin-home.service.ts`, `/api/admin/home`, `/api/admin/home/images`, `src/app/[locale]/(admin)/admin/home/`.
- Customer: `home.service.ts` and `page.tsx` of the home page.
- The upload code of the products route moved to `src/lib/image-upload.ts`, both routes use it. The product form's picture and order lists are reused.
- Migration: `20270102000000_home_content`.

### Rules

- **Who:** `home.manage`, the owner and the manager. The activity log says which part changed, not its texts.
- **Publishing:** a save shows right away, there are no drafts or dates. A new banner starts off.
- **Texts:** Arabic and English are both required. Plain text only.
- **Links:** the menu, a category, or a product or combo. Never an address.
- **Not on sale:** when customers can't open the choice, the banner is hidden and the hero's button goes to the menu. Both come back by themselves.
- **Always there:** the hero is first, and the link to the full menu can't be hidden.
- **Off means off:** hidden banners and sections never leave the server. There is no public API for this content.
- **Coupons:** nothing links a banner to a coupon. A code typed in a banner is public, and the banner has to be turned off by hand when the coupon ends.

### Content contract, for the redesign

One row, `HomeContent` with the id `home`. `content` is checked by `homeContentSchema` on every read and save. If it doesn't fit, customers get the built-in page, so **a change to the schema must still accept what is saved, or migrate it.**

- `hero`: null for the built-in one, or `{ eyebrow, title, description, image, target }`. A null `image` keeps the built-in picture.
- `banners`: `{ id, isActive, title, text, image, target }`, three at most, in order.
- `sections`: `{ name, isVisible }` for `banners`, `combos`, `discounts`, `categories` and `featured`, all five, in order.
- Every text is `{ ar, en }`. A picture is `{ url, alt }`. A target is `MENU`, or `CATEGORY` or `PRODUCT` with a `slug`.
- Most letters: small line 80, title 60 in up to two lines, description 200, banner title 60, banner text 120, picture description 150.

### API for staff

- `GET /api/admin/home`: `content`, `version` (null before the first save) and the `targets` to choose from.
- `PATCH /api/admin/home`: `{ content, expected: { version } }`. 400 invalid, 404 a target that doesn't exist, 409 `HOME_CHANGED`.
- `POST /api/admin/home/images`: the picture itself. The same answers as the products route.

### Release

1. Apply `20270102000000_home_content` after `20270101180000_coupons` and **before the code**. The home page reads the table.
2. `prisma generate` runs on install. Deploy the code. Until the first save the page is as it was.
3. **Rollback:** the code only. Keep the table and the `HOME` value. The older activity log doesn't know `HOME`, so check that page after a rollback (QA-07-03).

### Open

- A browser that already has the page can show the old one for up to five minutes.
- Pictures nobody uses any more stay in the bucket, a replaced one and one from a save that failed.
- A product on the home page that sells out can still be shown for about a minute, like the menu. Checkout reads the database, so it can't be ordered.

### Final QA, all NOT RUN

| ID | Check |
| --- | --- |
| QA-07-01 | All test files, on the in-memory database |
| QA-07-02 | TypeScript, lint and build after `prisma generate` |
| QA-07-03 | The migration on a copy, then the old code with the new table and a `HOME` event |
| QA-07-04 | Before the first save, the home page is the same as before this phase |
| QA-07-05 | Edit each part, save, and see it on the home page in both languages |
| QA-07-06 | Two people editing: the second gets a message and keeps what was typed |
| QA-07-07 | Stop, archive and bring back a banner's product and category |
| QA-07-08 | A real upload on a test bucket: a large photo, a bad file, uploads off, and a retry after a failed save |
| QA-07-09 | A deleted picture: the hero shows the built-in one, a banner shows the placeholder |
| QA-07-10 | Every other role by page, API, cookie and Bearer |
| QA-07-11 | Hide every section, and the longest texts allowed |
| QA-07-12 | `/admin/home` and the home page in both languages, 360 to 1440 px, keyboard, dragging and screen reader |
| QA-07-13 | The product form's picture still works, its code is shared now |

Next: section 51.

## 51. Phase 08: Customer redesign (2027-01-01)

**Implemented — Pending code review and Final QA. Nothing was run:** no tests, typegen, TypeScript, lint, build or browser. **Nobody has seen these pages on a screen yet.** Sizes, wrapping and both directions were only read in the code. Uncommitted, in the same tree as sections 45 to 50. No schema, migration, API, package or font was added.

| ID | State | What |
| --- | --- | --- |
| UX-03 | done | Colors, navbar, footer, home page, menu by category, cart bar on phones |
| UX-04 | done | Product card, product window, cart |
| UX-05 | done | Sign-in pages, account, orders. Confirmation and tracking got the colors and headings only |
| UX-06 | written, NOT RUN | `customer-redesign` 12 cases, `customer-navbar` 4, `customer-theme` 4. The sizes and languages are in the list below |

### Screen by screen

| Screen | Change |
| --- | --- |
| All customer and sign-in pages | `.customer-theme` in `globals.css`: cream background, one red, yellow only as decoration or under dark text. Admin and driver keep their colors |
| Navbar, footer | Home, menu, and orders when signed in, with the current one marked. Phone, address and hours come from the restaurant's settings |
| Home | Framed hero, heavier titles, round categories, dark red combo card. Order and visibility are still the owner's (section 50) |
| Menu | Featured first, then every category. The category buttons stay on top while scrolling, in as many rows as they need from 768 px. A new category scrolls to a mark right above them, so the list starts under them without a fixed number |
| Product card | One link covers the card and opens the choices. It never adds to the cart by itself |
| Product window | Total, quantity and button stay at the bottom while the choices scroll |
| Cart | Icons with the words, a bigger total. A bar with the count and total on the phone's home and menu |
| Checkout | **Looks only:** heading weight, the size and color of the total, a bigger button, the dialog's colors |
| Sign-in, sign-up, password | A real `h1`, links that aren't buttons inside links, and `hero.jpg` instead of a 3.2 MB drawing |
| Account | The links are one row that scrolls sideways on phones. Orders show the shared status badge |
| `/admin/home` preview | The customer colors, so it matches the page |

### Rules

- **A window opens outside its page,** so every new customer window needs the `customer-theme` class too. `customer-theme.test.mjs` looks for it in every window outside the admin and driver folders.
- **Contact details:** `getContact()`, cached for up to five minutes. Anything missing is hidden. **Until the settings have a phone, an address and hours, customers don't see them.** The old sample details are gone.
- WhatsApp shows only for an Egyptian mobile number.
- A featured dish is on the menu twice, under "featured" and in its own category.

### Assumptions and differences

- Approved with the plan: no "most ordered" section, because nothing saves that.
- The sign-in drawing stays in `public/images/auth/hero.svg`, unused.
- The address search list and the error page still use the general colors.
- **Known limit:** with many categories the buttons can take several rows of a small laptop's or tablet's screen, and they can cover a button that gets the focus while going back with Shift+Tab. Not changed, QA-08-14 looks at both.

### Untouched

Checkout calculations, coupons, address, sending and recovery of an order, auth logic, APIs, admin header and sidebar, driver.

### Going back

The code only. Nothing is saved differently. The look before this phase is in no commit, a copy is in `Downloads/restaurant-before-phase-08` on Osama's computer. It now has every older file this phase changed. Four were missing and were added later: the notifications pop-up, the reorder dialog, the availability banner and the admin preview. Each was rebuilt by undoing the recorded change and matched a second source byte for byte (the last commit for three, the script that created it for the preview). Nothing in the copy was overwritten.

Next: section 52.

## 52. Phase 09: Final QA handoff (2027-01-01)

**Original handoff. See section 53 for the latest isolated results.** Earlier results from ChatGPT (section 44) are from before phases 02 to 08, so they don't count here. ChatGPT or Codex runs this after Osama says so.

### Before starting

1. Code review of section 51.
2. Osama commits, so there is one frozen revision to test. **All of phases 02 to 08 is uncommitted today.**
3. List what each real database has applied (`_prisma_migrations`, read only). It is **unknown here**.

### What a case needs

| Code | Means |
| --- | --- |
| P1 | The in-memory test database, `TEST_DATABASE_URL` not set |
| P2 | A throwaway PostgreSQL with all migrations, several connections |
| P3 | The built app on P2, with test accounts for each role |
| P4 | P2 filled with a copy of older data without real customers, at the migration before |
| P5 | A test storage bucket |
| P6 | A test mailbox |
| P7 | A build with an approved map key |

Evidence: **E1** full test or command output, **E2** rows read from the database, **E3** screenshots or a recording, **E4** requests and answers, **E5** timings. **Owner of every case: ChatGPT/Codex, through Osama.** "All cases" wait for the three steps above, the blocker column is only what comes on top of that.

### Matrix

| ID | Phase | Needs | Scenario | Expected | Evidence | Owner | Status | Blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| QA-02-01 | 02 | P3 | Category on and off: no session, wrong role, foreign origin, bad Bearer | 401 or 403, nothing saved | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-02-02 | 02 | P3 | Old copy, double click, two admins at once | One change. The opposite state with an old date is 409 | E4, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-02-03 | 02 | P2 | A combo with two items of one category that is turned off | One event, one alert for each admin | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-02-04 | 02 | P2 | Its items come back partly, then all | `READY`, never on sale by itself | E2, E3 | ChatGPT/Codex | NOT RUN | - |
| QA-02-05 | 02 | P2 | Combos kept off, or turned off by an admin, then the category comes back | They stay off | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-02-06 | 02 | P3 | Turn off the combos category | Combos are hidden, no alerts | E2, E3 | ChatGPT/Codex | PASS (53) | - |
| QA-02-07 | 02 | P3 | Filter, total and pages with a category off, discounts too | The same products in the list, the total and the pages | E3, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-02-08 | 02 | P3 | Old cart, reorder, an extra whose category is off | Shown as unavailable, can't be ordered | E3, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-02-09 | 02 | P2 | A category change next to a reorder and a product save: `postgres-concurrency` | No deadlock, no lost change. 11 cases pass and **none is skipped** | E1, E2 | ChatGPT/Codex | PASS (53) | - |
| QA-02-10 | 02 | P3 | Both languages, 360 to 1440 px, keyboard, focus after the question, dragging | Usable, focus returns to the button | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-02-11 | 02 | P3 | A combo card with a missing and with a broken photo | A placeholder, the card keeps its shape | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-01 | 03 | P3 | Dashboard: not signed in, driver, customer | Nobody of them opens it | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-03-02 | 03 | P3 | Overview, report and CSV for a day, a week and a month | The same figures | E3, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-03-03 | 03 | P2 | Period edges, a month after a shorter one, both Cairo clock changes | Each order in its own Cairo day, once | E1, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-03-04 | 03 | P3 | An order that failed, then was delivered. Undated orders | One sale and two attempts. Undated only in the warning | E2, E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-05 | 03 | P3 | No records, an empty period, a previous zero | Clear empty text, no broken percent | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-06 | 03 | P3 | Both languages, 360 to 1440 px, 31 days on a phone | The chart reads in both directions, nothing is cut | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-07 | 03 | P3 | Keyboard and screen reader: filters, status links, table | All reachable and named | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-08 | 03 | P3 | The board: address, dragging, after signing in, old links | Works as before | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-03-09 | 03 | P2 | Load time with many orders | Within the agreed limit | E5 | ChatGPT/Codex | NOT RUN | No agreed limit |
| QA-04-01 | 04 | P1, P2 | All test files, and the two-owners test on PostgreSQL | Pass, one owner always stays | E1 | ChatGPT/Codex | NOT RUN | - |
| QA-04-02 | 04 | P4 | The roles migration, before and after | No account changes, old code still works | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-04-03 | 04 | P3 | Sign in as each role, by cookie and Bearer: first page, menu, links, APIs | Only what the role allows | E4, E3 | ChatGPT/Codex | NOT RUN | - |
| QA-04-04 | 04 | P3 | Change a role and suspend while that person has a page open | Their sessions end | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-04-05 | 04 | P3, P6 | A new member from adding to the first sign-in | They set a password by email and get in | E3 | ChatGPT/Codex | NOT RUN | Test mailbox |
| QA-04-06 | 04 | P3 | Order, delivery and combo alerts for each role, with sound | Only the roles that should get them | E3, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-04-07 | 04 | P3 | The staff page in both languages, 360 to 1440 px, keyboard, screen reader | Usable, nothing cut | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-04-08 | 04 | P3 | Customers, drivers, checkout and delivery | Work as before | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-05-01 | 05 | P1 | All test files | Pass | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-05-02 | 05 | P4 | The log migration, the time of its indexes, then the old code | Short enough lock, old code works | E5, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-05-03 | 05 | P2 | Two staff edit one product, and a save that fails | One event for each saved change, none for the failed one | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-05-04 | 05 | P3 | Change a price, discount, role, settings and customer, then search for each | Found by staff, day, action and type | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-05-05 | 05 | P2 | Search the table for a phone, email, address and suspension reason | Nothing | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-05-06 | 05 | P3 | The log as every other role: page, API, cookie, Bearer | Refused | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-05-07 | 05 | P2 | Days around midnight and both clock changes | Each event in its Cairo day | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-05-08 | 05 | P2 | The query plan with many events, first page and an old one | Uses the indexes | E5, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-05-09 | 05 | P3 | The log in both languages, 360 to 1440 px, keyboard, screen reader | Usable, nothing cut | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-05-10 | 05 | P3 | Save in menu, settings, staff, driver and customer pages | Works as before | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-06-01 | 06 | P1 | All test files | Pass | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-06-02 | 06 | P1 | TypeScript, lint and build after `prisma generate` | No errors | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-06-03 | 06 | P4 | The coupon migration, how long `Order` is locked, then the old code | Short enough lock, old code works | E5, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-06-04 | 06 | P2 | Two customers and one last use at the same moment: `postgres-concurrency` | One gets it, the other a clear message. **Not skipped** | E1, E2 | ChatGPT/Codex | PASS (53) | - |
| QA-06-05 | 06 | P2 | Edit or stop a coupon while an order with it is saved | The old or the new terms, never a mix | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-06-06 | 06 | P3 | The five agreed examples, from the field to the driver's cash and the report | The same amount everywhere | E3, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-06-07 | 06 | P3 | Change a price while checkout is open | A message and the new total, then the order goes through | E3, E4 | ChatGPT/Codex | PASS (53) | Passed in isolated QA |
| QA-06-08 | 06 | P3 | Lost answer with a coupon, then send again | One order, one use | E2, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-06-09 | 06 | P2 | Reject, cancel and fail an order with a coupon | Uses are counted by the rules of section 49 | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-06-10 | 06 | P2 | First and last day, around midnight | By the restaurant's timezone | E2 | ChatGPT/Codex | NOT RUN | - |
| QA-06-11 | 06 | P3 | Coupons as every other role: page, API, cookie, Bearer | Refused | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-06-12 | 06 | P4 | Orders from before the migration, in every page and the file | The same totals, discount 0 | E2, E3 | ChatGPT/Codex | NOT RUN | - |
| QA-06-13 | 06 | P3 | Checkout and `/admin/coupons`, both languages, 360 to 1440 px, keyboard, screen reader | Usable, nothing cut | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-01 | 07 | P1 | All test files | Pass | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-07-02 | 07 | P1 | TypeScript, lint and build after `prisma generate` | No errors | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-07-03 | 07 | P4 | The home migration, then the old code with the table and a `HOME` event | Old code works, or the log page's problem is written down | E2, E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-04 | 07 | P3 | The home page before the first save | The built-in content and order. Its look is now section 51's | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-05 | 07 | P3 | Edit each part and save | On the home page in both languages | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-06 | 07 | P3 | Two people edit the home page | The second gets a message and keeps the text | E3, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-07-07 | 07 | P3 | Stop, archive and bring back a banner's target | Hidden, then back by itself | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-08 | 07 | P3, P5 | Large photo, bad file, uploads off, retry after a failed save | Saved once, or a clear message | E3, E4 | ChatGPT/Codex | NOT RUN | Test bucket |
| QA-07-09 | 07 | P3 | A deleted picture | The hero shows the built-in one, a banner the placeholder | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-10 | 07 | P3 | Home content as every other role: page, API, cookie, Bearer | Refused | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-07-11 | 07 | P3 | Every section hidden, and the longest texts | The page holds, the menu link stays | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-12 | 07 | P3 | `/admin/home` and the home page, both languages, 360 to 1440 px, keyboard, dragging | Usable, nothing cut | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-07-13 | 07 | P3, P5 | The product form's picture | Works as before | E3 | ChatGPT/Codex | NOT RUN | Test bucket |
| QA-DLV-01 | Delivery | P1 | `driver-ui` and `driver-orders`, the two that failed | All their cases load and pass | E1 | ChatGPT/Codex | NOT RUN | - |
| QA-DLV-02 | Delivery | P1, P2 | Cairo's midnight with the database session in UTC, then in Cairo | The same day and counts in all four | E1 | ChatGPT/Codex | NOT RUN | - |
| QA-DLV-03 | Delivery | P2 | The 16 outcome cases again | Pass | E1 | ChatGPT/Codex | NOT RUN | - |
| QA-DLV-04 | Delivery | P3 | Old assignment messages, read and unread, both languages | Say it was assigned then, not that it is with the driver now | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-DLV-05 | Delivery | P3, P7 | The map with a key, without one, and with a slow provider | Map, or the placeholder. The directions link always works | E3 | ChatGPT/Codex | NOT RUN | Approved map key |
| QA-DLV-06 | Delivery | P2 | Delivered at the moment the driver is replaced, and two results at once | One result, no lost history | E1, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-DLV-07 | Delivery | P3 | A driver opens another driver's order, and an old link of their own | 404, then 409 or the receipt without phone and address | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-08-01 | 08 | P1 | All test files, `customer-redesign` included | Pass | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-02 | 08 | P1 | Typegen, TypeScript, lint and build | No errors | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-03 | 08 | P3 | Every customer and sign-in page at 360, 390, 414, 768, 1024 and 1440 px, both languages | As the approved design, nothing cut or overlapping | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-04 | 08 | P3 | The product window with many choices, on a phone and a short screen | The bar stays at the bottom and hides no choice or focus | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-05 | 08 | P3 | Open a product by card, direct link, back, new tab | As before, focus returns to the card | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-06 | 08 | P3 | The menu: every category, a search, changing category after scrolling | The list starts at its top, the buttons cover no title | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-07 | 08 | P3 | The cart bar: empty, one item, an unavailable item, a discount that ends | The same total as the cart, gone when nothing can be ordered | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-08 | 08 | P3 | Settings full, half empty, then changed | Missing details are hidden, a change shows within five minutes | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-09 | 08 | P3 | Every window of the customer site | The customer colors, readable | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-10 | 08 | P3 | Checkout from start to end, with and without a coupon | Same amounts, messages and recovery as before | E3, E4 | ChatGPT/Codex | NOT RUN | - |
| QA-08-11 | 08 | P3 | Long names, no photos, reduced motion, 200% zoom | Nothing breaks, nothing moves with reduced motion | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-12 | 08 | P3 | Keyboard, screen reader and contrast on home, menu, product, cart, account | One name for each link, visible focus, enough contrast | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-13 | 08 | P3 | Admin and driver pages, and the home preview | The same look as before. The preview has the customer colors | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-14 | 08 | P3 | The menu with enough categories for two and three rows, at 768, 1024 and 1440 px: scroll down, change category, then go back up with Shift+Tab | The title is right under the buttons. Note how much of the screen they take and if they hide the focus | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-15 | 08 | P1 | The product bar, in `customer-redesign` | Total, quantity and button for an open, closed and sold-out product | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-16 | 08 | P1 | `customer-navbar` | The right links for a guest and a customer, one current page | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-17 | 08 | P3 | The navbar while signing in, signing out and after a session ends, phone and desktop | The links change, no flash of the wrong ones | E3 | ChatGPT/Codex | NOT RUN | - |
| QA-08-18 | 08 | P1 | `customer-theme` | Every customer window has the class, no staff window does | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-19 | 08 | P1 | Prices that change and give the same subtotal, in `coupons` and `checkout-ui` | 409 `ORDER_PRICE_CHANGED`, no order. The same order sent again is found | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-08-20 | 08 | P3 | Two items in the cart, checkout open, then move 10 pounds from one price to the other and send | The message and both new prices, then the order goes through with them. The request has one amount for each item, in the cart's order | E3, E4 | ChatGPT/Codex | PASS (53) | Passed in isolated QA |
| QA-09-01 | All | P1 | The whole suite, and again alone for anything that fails | First failures are kept in the report. Watch settings teardown, checkout timing, Prisma connection waits, and the random picture in `admin-product-options` | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-09-02 | All | P1 | Typegen, TypeScript, lint, `git diff --check`, build, and the built app starts | No errors | E1 | ChatGPT/Codex | PASS (53) | - |
| QA-09-03 | All | P2, P4 | All nine migrations on an empty and on an older database | Apply, no data lost | E1, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-09-04 | All | P4 | Backup, restore, then roll the code back | Data is whole, the old code works within the limits below | E2, E5 | ChatGPT/Codex | NOT RUN | - |
| QA-09-05 | All | P3 | Menu, choices, coupon, address, fee, order, accept, assign, replace, fail, retry, deliver | One order, right cash, sale, CSV, alerts and log | E3, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-09-06 | All | P3 | Cancel, reject, close a failure, history, reorder, double send | One outcome, clear messages | E3, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-09-07 | All | P2 | Two dispatchers, a role taken away during a save, repeated requests | One legitimate result | E1, E2 | ChatGPT/Codex | NOT RUN | - |
| QA-09-08 | All | P3 | Blocked users, ids of others, ended sessions, by cookie and Bearer | Refused, nothing of others is shown, no secrets in the logs | E4 | ChatGPT/Codex | NOT RUN | - |
| QA-09-09 | All | P3, P6 | Password reset | Works once, the old link doesn't | E3 | ChatGPT/Codex | NOT RUN | Test mailbox |
| QA-09-10 | All | P3 | Page speed, number of queries, pictures, cache and polling | Within the agreed limits | E5 | ChatGPT/Codex | NOT RUN | No agreed limit |
| QA-09-11 | All | P3 | Look for sample data, pending prices and stock photos | A list for Osama. Test fixtures stay | E3 | ChatGPT/Codex | NOT RUN | - |

### Migrations and deploy order

| # | Migration | Watch for |
| --- | --- | --- |
| 1 | `20261222232847_init` | |
| 2 | `20261227091427_add_offers` | |
| 3 | `20261231000000_single_role` | |
| 4 | `20261231120000_restaurant_settings` | |
| 5 | `20261231180000_combo_stops` | First the read-only query of section 43. The menu fails without it |
| 6 | `20270101000000_staff_roles` | First list the `admin` accounts, **each becomes an owner** |
| 7 | `20270101120000_audit_events` | Indexes on `OrderEvent` and `ComboEvent`, new events wait. Staff saves fail without it |
| 8 | `20270101180000_coupons` | An index and a check on `Order`, new orders wait. Orders fail without it |
| 9 | `20270102000000_home_content` | The home page fails without it |

1. Back up the database and restore the backup somewhere else, to know it works. Write down the deployed revision.
2. The two read-only checks of 5 and 6.
3. At a quiet time, `npx prisma migrate deploy`, then the code. `prisma generate` runs on install.
4. Fill in the phone, address and hours in the settings, or the site hides them.
5. Smoke check without a real order: home, menu, sign-in, staff, driver.

**Rollback:** the code only, and keep the new tables and columns. Before it: turn off stopped combos (section 43) and categories that were turned off (section 45). Older code hides the coupon row, refuses the new roles and doesn't know `HOME` in the activity log. Restoring the backup loses every order since, so it is the last choice and Osama's decision.

### Environment variables, names only

- Needed: `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`.
- Email (new staff and passwords): `RESEND_API_KEY`, `RESEND_FROM`.
- Uploads: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- Delivery by distance: `OPENROUTESERVICE_API_KEY`. Maps, at build time: `NEXT_PUBLIC_MAPTILER_API_KEY`.
- Tests only, a throwaway database: `TEST_DATABASE_URL`.

### Older clients

- A client that doesn't send `expectedSubtotal` still orders, without protection from a price change. With it but without `expectedLineTotals`, only a new subtotal is noticed.
- With delivery by distance, a client must send `expectedDeliveryFee` and `expectedAddressVersion`.
- A customer app has to know `DELIVERY_REVIEW_CLOSED`. Order answers have two more fields, `couponCode` and `discount`.
- The new 409, 422 and 429 codes are in section 49.

### Open, needs a decision

| What | Who |
| --- | --- |
| Photos nobody uses: the clean-up of section 45 isn't approved | Osama |
| The activity log grows forever: how long to keep it | Osama |
| Rate limits are in one server's memory: fine for one server only | Osama, with the hosting |
| Limits for speed: none was ever agreed, QA-09-10 needs numbers | Osama |
| Dish photos are stock pictures (credits in `public/images/products/CREDITS.md`) and some prices are still pending | Osama |

The food price that changes during checkout was the release blocker of section 45. It is written (section 49) and **stays a blocker until QA-06-07 passes.**

### Prices that change and give the same subtotal

**Implemented after Osama's approval — Pending code review and Final QA. NOT RUN.**

- **The problem:** checkout only compared the food's subtotal. Salad 50 and rice 60 could become 60 and 50, and the order was saved with prices the customer didn't see. They paid the right amount, but the receipt and the sales of each product were different.
- **Now:** the customer app also sends `expectedLineTotals`, what each item costs on the screen, in the order of `items`. `requireSeenPrices` compares them with the real ones. A different amount, or not one for each item, is the same `ORDER_PRICE_CHANGED` (409), message and reload as a new subtotal. The message now says "review the new prices", because the total can be the same.
- **Not touched:** how anything is calculated, the fingerprint of an order, the check of the coupon and the fee. An order that was already saved still comes back before any price check. No migration.
- **Older clients:** it is optional, they work as before without this protection.
- **Still not noticed:** a change inside one item that gives the same amount, like the dish 5 more and its add-on 5 less.
- **Files:** the place-order schema, types, route and service, `checkout-form.tsx`, `checkout.types.ts`, `use-place-order.ts`, `place-order-client.service.ts`, and a case each in `coupons` and `checkout-ui`. That the form fills the amounts needs a browser, QA-08-20.
- **Going back:** the code only. The older server refuses the new field with a 400, so after going back a checkout page that is still open has to be reloaded. Going forward, a page that was open from before keeps working. The files from before are in `Downloads/restaurant-before-line-totals` on Osama's computer.

### Tests added after the handoff, NOT RUN

| File | Cases | What |
| --- | --- | --- |
| `postgres-concurrency` | 11 | The last use of a coupon, and categories next to product saves and reordering |
| `customer-redesign` | 5 more | The bar with the total and button, and the mark the menu scrolls to |
| `customer-navbar` | 4 | Links, current page, guest, loading and signed in |
| `customer-theme` | 4 | The class on every window, and never on the staff's |

**`postgres-concurrency` is skipped in `npm test`,** because the in-memory database can't make two requests wait. A skip proves nothing. Run it alone on a new, empty PostgreSQL on this computer, with the commands of `delivery-concurrency` above and this file's name. Nothing else should use that server meanwhile: the test counts who is waiting for a lock.

Dragging, sticking while scrolling, focus and sizes still need a real browser, there is no DOM library in the project.

### After QA

The reviewer reports per case with evidence, and gives separate advice on commit, push, merge, migration and deploy. None of them is approved by this section. A failure comes back as a finding, with its own plan and approval before a fix.

## 53. Phase 09 corrective pass and isolated verification (2027-01-01)

The owner authorized implementation and verification together. The snapshot was the working tree on feat/deliveryAdmin at 978ba6b. All 1,057 copied project files matched before this report was added. No project .env, live database, deployment, staging or Git history changes.

### Changes and decisions

- FIX-01: tests/combo-stop.test.mjs now checks effective sale eligibility, the retained switch, checkout rejection and unavailable reorder items for a hidden category. No catalog contract change.
- FIX-02: tests/coupons.test.mjs uses supported whole-pound prices. At 10%, 62 gives a discount of 6 and total 56, while 65 gives 7 and 58. No pricing change.
- FIX-03/04: tests/admin-activity.test.mjs isolates a suspended customer and checks revoked sessions separately. tests/orders-filters-ui.test.mjs exercises orders.view for allowed and denied roles.
- FIX-05/06: tests/coupons-ui.test.mjs checks button markup, independent of Arabic error words. tests/restaurant-settings-form.test.mjs unmounts, cancels pending queries, drains queued notifications and restores globals.
- FIX-07: tests/checkout-ui.test.mjs unchanged. The earlier lost-response failure did not reproduce in the focused, repeat or complete run. No proven root cause. If it recurs, capture response status/code, timing and request order without customer data before changing the retry logic.
- FIX-08: GET handlers under src/app/api/driver/{me,orders,history} and src/app/api/admin/activity await connection() before privateResponse. The build no longer logged prerender interruptions as API failures.
- FIX-09: the admin coupon form utility uses a type for numeric fields. tests/admin-categories.test.mjs and tests/coupons-ui.test.mjs preserve the field checks without unused bindings.
- FIX-10: this report and the section 52 matrix. Older NOT RUN notes describe the original handoff.

### Evidence for section 52

- The earlier baseline had 7 failures. The first corrective run passed 210 of 212. A disabled CSS variant matched a button assertion and React Query notified after window teardown. Both were fixed. Both files then passed 34/34. The activity access case passed alone. Checkout UI, settings form and coupon UI passed 71/71 together on repeat.
- Full Node test suite with concurrency 3: 1,394 reported, 1,383 passed, 0 failed, 0 cancelled, 11 skipped. Previously the failed settings file itself was counted in addition to its cases. No test removed. All 11 skipped cases passed separately on PostgreSQL 17.12. On independent fresh databases postgres-concurrency passed 11/11, delivery-concurrency 11/11 and driver-outcomes 16/16. All nine migration SQL files ran on empty local databases. No claim about an existing database.
- Prisma generation, Next route typegen, TypeScript, ESLint on src/tests/prisma (zero warnings), git diff --check and production build passed. Git reported line-ending notices. The built server started. The four changed GET routes returned 401 anonymously, 403 to the wrong role and 200 to authorized staff or drivers with both cookie and Bearer. Cache-Control was private, no-store.
- Chrome and the admin API on synthetic data: QA-06-07 in English (51 + 52 to 61 + 52) and QA-08-20 in Arabic (51 + 52 to 61 + 42). Both returned 409 ORDER_PRICE_CHANGED with a visible localized message, zero new orders before confirmation, the refreshed line totals in the next request and 201 with exactly one new order after confirmation. Repeated with tracing. Direct SQL price edits bypass invalidation and caused repeated 409 in the earlier QA environment.
- QA-02-06: hiding and restoring the combo category removed and restored its menu link without a combo event or switch change. Disabling a component category produced BLOCKED, restoring it produced READY. The combo stayed hidden pending an admin decision. An initial probe using a raw database timestamp received 409. The UI contract using the version returned by the categories API passed.
- Follow up: traced runtime warnings for concurrent pg client queries via Prisma and 11 close listeners on ServerResponse in the Next runtime during authenticated flows. No failed request attributed to either. No proof of a memory leak. Recheck under load before release. No warning suppression.
- Ready for a reviewed commit and feature-branch push with the new files included. Merge and deployment require separate approval and the remaining manual and environment checks. No live migration verified or applied.

## 54. Admin completion follow-up (implementation, QA NOT RUN)

Local changes only. The results in section 53 predate these changes. No migration, deployment, email, storage request or database operation executed during implementation.

- Overview and orders share a pending alert using the existing order polling. Current pending work is independent of the period. The dashboard uses the restaurant date for the hourly histogram, the selected period for incoming counts and the last five orders, and the active driver roster at page load. Personal details require orders.view or drivers.manage respectively.
- Order preview uses the existing protected details query. Kitchen and cashier printouts use order snapshots. Verify paper sizes, RTL and portal isolation. Filtered CSV downloads require reports.export plus list access, omit contact fields and reject more than 5,000 matches. Review large requests in isolation.
- Account recovery uses the existing public email flow from manageable active accounts. A request acknowledgement does not confirm delivery. No temporary credentials or username-only recovery added. Staff comparison reads the existing permission map without changing grants.
- Admin notifications PATCH through=<latest visible id> scopes updates to the recipient, permissions and feed ordering. Settings expose delivery outcomes and own password change. Existing zone names, fees and activation use optimistic concurrency and audit. No polygon editor. Check overlap manually before activation. Image review lists app-style WebP candidates in products and home on explicit request only. No deletion.
- Open decisions: guest order persistence, operator/source attribution, verified phone linking and provider, automatic hours with explicit opt-in, and durable assignment conflict events. Do not interpret the current customer phone index as proof of ownership.
- Final QA NOT RUN: isolated focused and complete suites, types, lint, build, browser in both languages, role isolation, stale saves, delivery area transitions, printing, CSV, reset delivery and storage mocks. Verify release readiness separately before publishing.

## 55. Admin completion and database migration (supersedes 54)

- Applied only 20270103000000_manual_orders_hours to the configured Supabase database. The original nine checksums matched. The final public-schema archive restored into PostgreSQL 17.12 and matched all 25 original tables. Tested the migration there, rechecked the baseline, ran Prisma migrate deploy on Supabase and confirmed ten matching migrations, no schema diff, no unexpected defaults and unchanged data fingerprints across the 24 application tables. No live QA writes. Protected local archive outside the repo, verified.dump and verified.list. It excludes storage objects, roles and grants. No app deployment or commit.
- Rollback guidance: leave the additive changes in place and disable manual entry before reverting the app. Once guest orders exist, older code assumes non-null customers and is unsafe. Preserve new orders and use a forward fix. Never overwrite newer activity with the archive.
- Manual delivery orders use orders.process. Exact phone lookup and existing buyer selection also require customers.manage. No new grants. Source describes intake, including IN_STORE. The operator creates the event. Guests have no login and no per-account coupons. No history linking by phone. Verified linking remains blocked on an approved ownership and identity review flow. Assignment conflicts remain immediate refusals without fictitious order events.
- Automatic hours default off. The manual switch can stop all new orders. Active area edits support GeoJSON and reject overlapping area, with optimistic concurrency and audit. No graphical drawing editor.
- npm test 1,406 total, 1,395 passed, 11 skipped, zero failures. Separate disposable PostgreSQL runs passed postgres-concurrency, delivery-concurrency, driver-outcomes and manual-orders. After moving request boundaries, 93 affected tests passed. Prisma validation, TypeScript, ESLint, diff check and final build (207 pages) passed. Browser on synthetic PostgreSQL data created an English guest order (60 + 20 EGP), verified Arabic guest filtering and preview, and Escape returned focus. Updated the breadcrumb and variant label afterwards and rebuilt. Existing pg concurrent-query deprecation warning observed. No physical printer, real recovery email, real object storage, real routing or OTP delivery tested. No full mobile browser sweep.

## 56. Runtime errors after the merge, at 37f9477 (2027-01-01)

Read from `.next/dev/logs` and `.next/dev/trace`, and from the source. No tests, build, type check, lint, Prisma or database command was run.

### Stale dev server, no code change

The dev server started at 18:46 and `generated/prisma` was written at 18:48, while it was running. `src/lib/prisma.ts` keeps one client for hot reload, so the old client stayed until the end of the log.

| Error | Source | What was old |
| --- | --- | --- |
| Unknown field `comboStop` | `menu.service.ts:25`, `:122` | The client. It still failed in a chunk built after the generate |
| Unknown argument `comboEventId` | `notification.service.ts:102`, `:167` | The client |
| `not` must not be null | `notification.service.ts:246`, `:259` | The client, where `eventId` was still required |
| No export `AuditAction`, `AuditEntity` | `admin-activity.schema.ts:2` | `enums.ts`, before the generate. Stopped after it |
| Reading `findMany` of undefined | `admin-coupons.service.ts:83` | The client, which had no `coupon`. Every one follows a `/api/admin/coupons` request |

Restart `next dev` after every `prisma generate`.

### Fixed: invalid time value

- The coupon form gives `""` for the last day until one is chosen. `DayCalendar` used `value ?? today`, so its first month was an invalid date and opening that calendar broke the page. Now `value || today`, in `src/app/[locale]/(admin)/_components/day-calendar.tsx`.
- A test for it is in `tests/coupons-ui.test.mjs`. **NOT RUN.**

### Checked

- Migrations and `schema.prisma` have the same tables, columns, required fields and enum values. A text comparison, not Prisma.
- Whether the connected database has the migrations is still unknown. The old client stopped these queries before they got there, so the log can't tell.

### To verify

1. `npx prisma migrate status`. If any are missing, follow "Migrations and deploy order" in section 52.
2. Stop the dev server, remove `.next`, `npx prisma generate`, `npm run dev`.
3. Open the menu, the admin and driver notifications, the activity log and the coupons page.
4. Admin, coupons, add: open "last day" before choosing one, in both languages.
5. `node --test tests/coupons-ui.test.mjs tests/admin-report-ui.test.mjs`

## 57. Multi-Order Delivery & Dispatch Management

### TASK 01 — Delivery Trips Database Foundation (2027-01-01)

**Written on `feat/fix-dashboard` at `9d11058`, database only, static review only.** No test, type check, lint, build, Prisma or database command was run. Nothing is staged or committed. No application code, test, package or config changed, so no behavior changed.

Files: `prisma/schema.prisma`, `prisma/migrations/20270103120000_delivery_trips/migration.sql`, this section.

Docs used (Prisma 7.10.1): [relations](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations), [referential actions](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/relations/referential-actions), [indexes](https://www.prisma.io/docs/orm/v7/prisma-schema/data-model/indexes).

### Models

- New enum `DeliveryTripStatus`: `PREPARING`, `ON_THE_WAY`, `COMPLETED`, `CANCELLED`. "Available" stays derived.
- New model `DeliveryTrip`: `id`, `driverId`, `status` (starts as `PREPARING`), `createdById`, `dispatchedById`, `createdAt`, `updatedAt`, `dispatchedAt`, `completedAt`, `cancelledAt`, `attempts`. No counts or money are saved on it.
- `DeliveryAttempt` has a new optional `tripId`, and keeps its own `driverId`.
- `DriverProfile.trips`, `User.createdTrips`, `User.dispatchedTrips`. Every trip relation is `Restrict` on delete.

### What the database guarantees

| Rule | How |
| --- | --- |
| One `PREPARING` or `ON_THE_WAY` trip for a driver | Partial unique index `DeliveryTrip_one_open_per_driver` |
| An attempt can't be in another driver's trip | Composite key `DeliveryAttempt(tripId, driverId)` → `DeliveryTrip(id, driverId)`. Nothing is checked without a `tripId` |
| Moving a trip can't rewrite who had its orders | That key is `ON UPDATE RESTRICT` |
| The times and `dispatchedById` fit the status | `DeliveryTrip_status_check` |
| Departure is not before creation, completion not before departure, cancellation not before creation | `DeliveryTrip_times_check` |
| One active attempt for an order, unique attempt numbers | Unchanged |

- **Only in SQL:** the partial index and the two checks. `prisma db push` would not make them, and a generated migration has to be read so it doesn't drop them.
- **Not guaranteed, Task 02 has to do it:** no active attempt on a finished or cancelled trip, no active attempt without a trip next to an open trip, no empty open trip, and which status changes are allowed.

Indexes: `DeliveryTrip(id, driverId)` unique, `DeliveryTrip(driverId, createdAt)`, the partial one, and `DeliveryAttempt(tripId, status)`, which also serves a lookup by trip alone.

### Old attempts and older code

- Nothing is backfilled. Every attempt there is keeps `tripId` empty, with the same id, number and result.
- Code from before this keeps working and makes attempts without a trip.
- **An `ASSIGNED` attempt without a trip counts as already on the way.** Until it ends or is moved on purpose, its driver gets no new trip and no new order. Only the application can hold this rule.

### Deploying

1. Apply the migration **before** the code with this schema. `postinstall` generates a client that reads `tripId`, and a query for every column of an attempt fails without it.
2. `npx prisma validate` first. Prisma's docs don't cover a relation with one optional and one required column. The installed validator's messages say it must be optional, which it is.
3. Apply at a quiet time. It locks `DeliveryAttempt`, `DriverProfile` and `user` for writes while it runs.
4. It is one block, so a failure saves nothing. Prisma may then want `migrate resolve --rolled-back` before another try.
5. Restart `next dev` after `prisma generate` (section 56).
6. Going back: the code only, keep the table and the column. After Task 02, first send or cancel the `PREPARING` trips, because older code can't act on their orders and shows their drivers as busy.

### Task 02 has to handle

| Where | Today | Needed |
| --- | --- | --- |
| `moveOrder` | Refuses an order with an `ASSIGNED` attempt | Go moves such orders to `OUT_FOR_DELIVERY`. Cancelling an order in a `PREPARING` trip withdraws its attempt first |
| Assigning | Changes the status, which locks the order | Keep `IN_PROGRESS` and still write the order row to lock it, like `lockOrderOnTheWay` |
| `lockFreeDriver`, `getDriverAvailability`, driver options, driver statistics | One active attempt is `BUSY` | `AVAILABLE`, `PREPARING`, `ON_THE_WAY`. Only the last refuses orders |
| `order-actions.utils` | An active attempt hides assign and cancel | Allow cancel while the trip is preparing |
| `inHand` (driver app) | Only `OUT_FOR_DELIVERY` | Decide whether a driver sees orders before Go, and when `DRIVER_ASSIGNED` is sent |
| Delivered, failed | Locks the order, then the attempt | Also lock the trip row before counting what is left, or two results at once can both leave it open |

- **Lock order:** the orders sorted by id, then `DriverProfile`, then `user`, then the trip. Go reads the trip's orders, locks them, then reads them again and stops if they changed.
- **Writes:** set `tripId` itself. `trip: { connect }` would change `driverId` to the trip's, and `disconnect` would try to empty it.
- **Times:** take all of a trip's times from the server's clock, the check compares them.
- **Events:** keep `ASSIGNED` for giving the order (same status on both sides, so the customer doesn't see it) and think about a new `DISPATCHED` action for Go, so the activity log can tell them apart. That needs its own migration and both languages. Nothing else needs a new value now.
- **Later, not added:** an index for a list of all trips, and a saved stop order if routes need one.

### Open, needs a decision

- Which trip gets the new attempt when a driver is replaced, or an order is assigned again after a failure.
- What an open trip becomes when all its orders were withdrawn. Suggested: `CANCELLED` before leaving, `COMPLETED` after.
- Whether Go is allowed after the driver turned availability off, and which permission presses it (`orders.process`, which cashiers have, is the likely one).
- Not from this task: no migration turns on row-level security. If the database is on Supabase with its Data API on, check that the tables aren't reachable with the public key. Not verified.

### TASK 02 — Multi-Order Assignment Backend (2027-01-01)

**Written on `feat/multi-order-delivery` at `1c23a23`, static review only.** No test, type check, lint, build, Prisma or database command was run. Nothing is staged or committed. **Don't deploy it without Task 03:** an assigned order can't leave yet.

**Also corrected:** the Task 01 migration is now `20270103120000_delivery_trips` (same SQL), because `20270103000000_manual_orders_hours` came in with main. This section is now 57.

### Assigning

`POST /api/admin/orders/[orderId]/assign`, body `{ driverId }`, `orders.process`, as before.

- The order has to be `IN_PROGRESS` with no active attempt, and **stays `IN_PROGRESS`**.
- The attempt joins the driver's `PREPARING` trip, or starts one (`createdById` is the admin). No limit on orders.
- It saves one `ASSIGNED` event, `IN_PROGRESS` → `IN_PROGRESS`, which the customer's history doesn't show.
- **Nobody is notified.** No `ORDER_OUT_FOR_DELIVERY` and no `DRIVER_ASSIGNED`. Go sends both.

### Availability, only for giving orders

| State | When | New order | Reassign, replace |
| --- | --- | --- | --- |
| `AVAILABLE` | Switch on, no open trip, no active attempt | yes | yes |
| `PREPARING` | Switch on, a `PREPARING` trip, every active attempt is in it | yes | no |
| `BUSY` | An `ON_THE_WAY` trip, or an active attempt outside the trip | no | no |
| `UNAVAILABLE` | Switch off | no | no |

Accounts that are suspended, archived or not drivers are still left out of the list and refused. The switch is never changed, and turning it off keeps the trip.

`DriverAvailability` has no new value, so the drivers pages, the dashboard, the driver app and `GET /api/driver/me` still say busy for a preparing driver. The new type is `DriverAssignmentAvailability`.

### API changes

| Where | Change |
| --- | --- |
| `GET .../driver-options` | `availability` can be `PREPARING`. New `openTrip: { id, status } \| null`. `canAssign` answers for this order: `PREPARING` drivers only for an order that isn't `FAILED_DELIVERY` or `OUT_FOR_DELIVERY` |
| `POST .../assign` | `status` is `IN_PROGRESS`. New `deliveryAttempt.tripId` |
| `POST .../assign`, sent twice | 409 `ORDER_STATE_CONFLICT`, before `INVALID_ORDER_TRANSITION` |
| `POST .../assign`, a driver preparing | Accepted, before 409 `DRIVER_BUSY` |
| `POST .../replace-driver` | 409 `ORDER_STATE_CONFLICT` for an order in a trip |
| Driver orders, deliver, fail | Also need an attempt without a trip, or a trip that is `ON_THE_WAY` |

### Transactions

- Lock order is the same as before: the order, the driver's profile and account, then the trip. All in one `ReadCommitted` transaction.
- The order row lock settles two admins or a double click. The driver row lock makes two orders for one free driver share one trip, and waits for the switch and for a suspension.
- A preparing trip is written to when an order joins, so one that left meanwhile refuses it.
- The two unique indexes are the last guard. Their error answers 409 `ORDER_STATE_CONFLICT`.

### Older attempts and other actions

- An `ASSIGNED` attempt without a trip counts as on the way. Nothing is attached to a trip afterwards.
- Reassign and replace work as before for those, and make attempts without a trip that leave right away. The new driver has to be `AVAILABLE`.
- No action withdraws an attempt from a `PREPARING` trip, so no open trip is left empty. Cancel refuses such an order, and suspending or archiving its driver is refused as before.
- Failing a trip order and assigning it again leaves the failed attempt in its trip. The new one has none.

### For Task 03

1. **Go:** lock the trip's orders sorted by id, then the driver, then the trip, and read the members again. Move them to `OUT_FOR_DELIVERY`, save an event and `ORDER_OUT_FOR_DELIVERY` for each (nothing for a guest), and send the driver `DRIVER_ASSIGNED`. The transition table's `ASSIGNED` no longer does this.
2. **Closing:** when the last attempt of an `ON_THE_WAY` trip is delivered or failed, complete the trip. Lock the trip before counting. **It has to ship with Go**, or the driver stays busy.
3. **Withdrawing:** remove or cancel an order before Go, and cancel a trip that becomes empty.
4. **Replacing** a driver of a trip order, now refused. Also needed with Go, for breakdowns.

### Until then

- An assigned order can't be sent, delivered, cancelled, moved or taken back, and its driver can't be suspended or archived.
- These texts are now wrong for assigning: `Admin.Orders.Details.Actions.drivers.noteTitle` and `note` ("moves to Out for delivery"), `dialogs.assign.doneNote` and `savedDriver`, and `Admin.Drivers.Details.History.status.ASSIGNED` ("Out for delivery"). `note` is shared with reassign, where it is still true.
- On the operations board the card stays in progress after assigning, and dragging it again says the order changed.
- The driver app shows a preparing driver as on a delivery, with no orders.

### Tests that now expect the old behavior

Not changed and not run. From reading them: `admin-order-drivers`, `admin-driver-accounts`, `driver-access`, `customer-order-tracking`, `manual-orders` and `delivery-concurrency` assign and may then expect `OUT_FOR_DELIVERY`. `admin-order-drivers` and `admin-order-replace-driver` also compare whole attempt rows, which now have `tripId`. New cases are needed for trips.

### TASK 03 — Delivery Trip Dispatch and Completion (2027-01-01)

**Written on `feat/multi-order-delivery`, static review only.** No test, type check, lint, build, server, Prisma or database command was run. Nothing is staged or committed. There is no Go button yet, both routes are API only.

### Permissions

Both routes need `orders.process` (`requireAdmin` to read, `requireAdminMutation`, with its origin check, to dispatch). The admin comes from the session. Answers and errors are `private, no-store`.

### Preview

`GET /api/admin/delivery-trips/[tripId]` → `{ success: true, data }`:

```json
{
  "id": "…", "status": "PREPARING",
  "driver": { "id": "…", "number": 3, "name": "…" },
  "orderCount": 2, "totalCashToCollect": "164.00",
  "orders": [
    {
      "attemptId": "…", "id": "…", "number": 41,
      "address": { "formattedAddress": "…", "landmark": null, "zoneName": null },
      "total": "164.00", "cashToCollect": "164.00"
    }
  ]
}
```

- Only orders with an `ASSIGNED` attempt. Totals and addresses are the ones saved on the order. Nothing is priced again.
- `cashToCollect` is `0.00` for an order already `COLLECTED`. The sum uses `Prisma.Decimal`.
- `address` is `null` when the order has none. No customer name or phone.
- Read in one `RepeatableRead` transaction. A trip in any status can be read.

### Dispatch (Go)

`POST /api/admin/delivery-trips/[tripId]/dispatch`, body `{ "expectedAttemptIds": ["…"] }`: every `orders[].attemptId` of the preview. No other field is accepted.

Answer: `{ success: true, data: { id, status: "ON_THE_WAY", driverId, dispatchedAt, orders: [{ id, number, attemptId, status: "OUT_FOR_DELIVERY", eventId }] } }`.

| Status | Code | When |
| --- | --- | --- |
| 400 | | Bad id or body |
| 401, 403 | | As on other admin routes |
| 404 | | No such trip |
| 409 | `TRIP_NOT_PREPARING` | Already sent, completed or cancelled. Also the answer to a second tap |
| 409 | `TRIP_CHANGED` | The orders aren't the ones sent, or the trip is empty. Read it again |
| 409 | `DRIVER_NOT_ELIGIBLE` | Suspended, archived, or not a driver |
| 409 | `DRIVER_UNAVAILABLE` | Switch off |
| 409 | `DRIVER_BUSY` | Also has an active attempt outside this trip |
| 409 | `ORDER_STATE_CONFLICT` | An order isn't `IN_PROGRESS`, or a change at the same time |

In one `ReadCommitted` transaction:

- The trip → `ON_THE_WAY`, with `dispatchedAt` and `dispatchedById`.
- Each order → `OUT_FOR_DELIVERY`. The attempts stay `ASSIGNED`, with the same ids, numbers, driver and assignment times.
- Each order gets one `DISPATCHED` event, `IN_PROGRESS` → `OUT_FOR_DELIVERY`, by the admin.
- Notifications on that event: `ORDER_OUT_FOR_DELIVERY` to the customer (none for a guest) and `DRIVER_ASSIGNED` to the driver, one for each order.

### Locking and stale screens

- Lock order: the trip's orders sorted by id, then the driver's profile and account, then the trip. The members, the statuses and the driver are read after the locks.
- The membership has to match exactly. An order added after the preview gives `TRIP_CHANGED`, and nothing is sent. An order assigned while Go runs waits for the driver lock and is then refused with `DRIVER_BUSY`.
- The trip and order writes are conditional and their counts are checked. Any failure saves nothing.

### Completion

- After a driver saves delivered or failed, in the same transaction: lock the trip, then count its `ASSIGNED` attempts. None left → `COMPLETED` with `completedAt`.
- Two last orders ending together wait on the trip lock, so the second one completes it.
- A failed order doesn't keep the trip open. It stays `FAILED_DELIVERY` until the admin closes or reassigns it.
- The driver's availability switch isn't touched.

### The new event

- `OrderAction.DISPATCHED`, migration `20270103150000_dispatched_order_action`.
- Labels in both languages: the order's timeline and the activity log (`ORDER_DISPATCHED`, also a filter).
- Older `ASSIGNED` events, `IN_PROGRESS` → `OUT_FOR_DELIVERY`, mean what they did. The customer's history shows Out for delivery from the new event without a change.

### Old attempts

Attempts without a trip work as before: delivery, failure, reassign and replacement. Nothing is backfilled.

### Deploying

1. Apply both migrations (`20270103120000`, then `20270103150000`) **before** the code, then `prisma generate`.
2. Ship Tasks 02 and 03 together.
3. **Going back after a trip has left is not safe:** code without `DISPATCHED` can't read those events. Postgres can't remove an enum value.

### Limits

- An order in a trip still can't change driver, and can't be cancelled or removed before Go. The replace button still shows and answers with the general conflict message.
- **A breakdown on the road:** the driver reports each remaining order as failed, then the admin reassigns it. If the driver can't use the app, those orders stay out for delivery until replacement is built.
- The Task 02 texts about assigning are still wrong (see "Until then" above).
- No maximum number of orders, route order or live tracking.

### Tests

Not changed and not run. Besides the Task 02 list, `admin-staff` lists every admin route and will miss `"delivery-trips/[tripId] GET": orders` and `"delivery-trips/[tripId]/dispatch POST": orders`. New cases are needed for dispatch, its conflicts and completion.

### For Task 04

1. The Go button and its confirmation, using the two routes, and a way to find the driver's trip (`openTrip.id` is only in the driver options).
2. Fix the assign texts.
3. Withdraw an order before Go, cancel an empty trip, and replace the driver of a trip order.

### TASK 04 — Assignment Dialog Select & Go (2027-01-01)

**Written on `feat/multi-order-delivery`, static review only.** No test, type check, lint, build, server, browser or database command was run. Nothing is staged or committed. No backend, schema or migration change. The screenshot mentioned in the task didn't arrive, so the existing components were the visual reference.

### Driver rows (`driver-row.tsx`)

| State | Badge | Actions |
| --- | --- | --- |
| `AVAILABLE` | green, Available | Select |
| `PREPARING` with a `PREPARING` `openTrip` | amber, Preparing | Select, and Go when assigning |
| `BUSY` | blue, **On the way** (was Busy) | none |
| `UNAVAILABLE` | muted, Unavailable | none |

Select still follows the server's `canAssign`. Reassign and change driver have no Go. Go sits beside the row's label, not inside it, so it never chooses the driver or submits.

### Select

Unchanged requests. The note and success texts now say the order joins the trip and stays in preparation (`dialogs.assign.*`). Reassign keeps the old note (`drivers.note`), its order still leaves at once.

### Go

- Go replaces the list with the confirmation inside the same dialog, so no dialogs are stacked. The list keeps its search, page and choice. It sends nothing about the order being viewed.
- `dispatch-trip.tsx` needs only `userId`, `tripId` and the restaurant's format, for the Task 05 entry points.
- The preview is loaded on opening and not cached after. What is on screen is kept: if a refresh differs, confirming is blocked until the admin asks for the latest trip and confirms again.
- It sends the `attemptId`s of the reviewed preview. Money is shown as the server sent it.
- The dialog can't be closed while the request is on its way.

### API and cache

- `use-delivery-trip.ts`, and `fetchDeliveryTrip` / `sendDispatch` in the client service. Keys `trip` and `dispatch` in `adminOrdersKeys`.
- After a dispatch, and after most failures: this trip, all driver options, order lists and board, the trip's order details, and that driver's pages.
- No optimistic change, no automatic retry, no new polling.

### Errors

| Answer | What the admin gets |
| --- | --- |
| `TRIP_CHANGED` | Message, then "Show the latest trip", then confirm again |
| `TRIP_NOT_PREPARING`, or the preview is no longer `PREPARING` | Already started, only Close |
| `DRIVER_*`, `ORDER_STATE_CONFLICT` | Message, then look again |
| No answer or 502 | Not confirmed; the trip is read again, nothing is resent |
| 500 | Didn't start, look again |
| 401, 403, 404 | Trip hidden, only Close |

### Also corrected

- Order details: an `IN_PROGRESS` order with a driver says it is waiting in their trip.
- Driver history: `ASSIGNED` reads Assigned, not Out for delivery.

### Responsive and keyboard

Go wraps under the row on narrow screens. Only the confirmation's order list scrolls inside a long dialog. Focus moves to the confirmation's title, and back to Go after cancelling. Arrow keys from Go can't choose a driver. None of this was seen in a browser.

### Tests

Not changed and not run. In `driver-assignment-ui`, the label Busy is now On the way, and the assign dialog no longer shows `drivers.note`. New cases are needed for Go and the confirmation.

### For Task 05

1. Open `DispatchTrip` from the order details and the driver's page. Both need the driver's trip id, which only driver options returns today, so that needs a backend addition.
2. Still missing: withdrawing an order before Go, and replacing the driver of a trip order.
3. The preview doesn't say whether the driver can leave. A refusal is only known after confirming.
4. The operations board still keeps an assigned order in progress, and dragging it again says it changed.

### TASK 05 — Trip Management and Pre-Departure Withdrawal (2027-01-01)

Written and reviewed by reading only. No tests, build, type check, lint, Prisma command, database query or browser run. No migration and no new dependency.

#### Order details

- `GET /api/admin/orders/[orderId]` has `activeDelivery`: `{ attemptId, driverId, trip }`, or `null`. `trip` is `{ id, status, orderCount, dispatchBlocker }`, and `null` for a delivery without a trip. It comes from the `ASSIGNED` attempt only.
- An `IN_PROGRESS` order in a `PREPARING` trip shows the driver, "Waiting for departure", the trip's order count, and for `orders.process` Go and Withdraw assignment.
- Go opens the same `DispatchTrip` dialog, so it sends the whole trip.

#### Driver details

- `GET /api/admin/drivers/[driverId]` has `openTrip`: the same summary plus `createdAt` and `dispatchedAt`, or `null`. Turning availability off doesn't hide it.
- New "Current delivery trip" section. `PREPARING`: order list, totals, cash, Go and Withdraw. `ON_THE_WAY`: departure time, remaining orders and cash. No trip: empty text.
- The list and money come from `GET /api/admin/delivery-trips/[tripId]`. No money is added up in the browser.

#### Dispatch eligibility

`dispatchBlocker` is in both summaries and in the trip preview: `null`, `TRIP_NOT_PREPARING`, `TRIP_EMPTY`, `DRIVER_NOT_ELIGIBLE`, `DRIVER_UNAVAILABLE`, `DRIVER_BUSY` or `ORDER_STATE_CONFLICT`. The driver part is `checkDriver`, the same code `requireDriver` uses. Go is disabled with the reason. Dispatch still checks everything again.

#### Withdrawal

`POST /api/admin/orders/[orderId]/withdraw-assignment`, body `{ expectedAttemptId, expectedTripId, reason? }`.

- Allowed for an `IN_PROGRESS` order whose `ASSIGNED` attempt is in that `PREPARING` trip, also when the driver turned availability off.
- The attempt becomes `CANCELLED` with `completedAt`, and keeps its driver, trip and number. The order doesn't change status.
- One `ASSIGNMENT_CANCELLED` event, `IN_PROGRESS` to `IN_PROGRESS`, with the reason. No notification to anyone.
- A trip left with no orders becomes `CANCELLED` with `cancelledAt`. The next assignment starts a new one.
- `409` codes: `INVALID_ORDER_TRANSITION`, `DELIVERY_ATTEMPT_CHANGED`, `TRIP_NOT_PREPARING`, `ORDER_STATE_CONFLICT`.

#### Authorization

- Withdraw and Go need `orders.process`, checked by the API. The driver page still needs `drivers.manage`.
- Without `orders.process` the driver page shows only status, count and times. Order numbers link only with `orders.view`.
- Nothing new is in any customer or driver API.

#### Transaction safety

One transaction. Locks in the same order as dispatch: order, driver profile and account, trip. The trip is read again after its lock, so Go and Withdraw can't both win, and of two last orders withdrawn together the second cancels the trip.

#### Cache

After dispatch or withdrawal, successful or refused: the trip preview, order details, order lists and board, driver options, and the driver's list, details and history. The trip preview now refetches after a successful dispatch too, because the driver page shows it.

#### Remaining limitations

- A dispatched trip order still can't change driver. Its "change driver" button shows and is refused.
- The operations board has no Go or Withdraw.
- `dispatchBlocker` is as of the last load. There is no polling.

#### Tests

Not written, changed or run. Expected to need updates: `admin-drivers` (the transaction mock needs `deliveryTrip.findFirst`, and the answer has `openTrip`), `admin-order-details` (`activeDelivery`), and the staff route list (`orders/[orderId]/withdraw-assignment`). Older expected failures from Tasks 02 to 04 are listed above.

#### For Task 06

Replacing the driver of a trip order after departure.

### TASK 06 — Driver Dashboard Multi-Order Integration (2027-01-01)

Written and reviewed by reading only. No tests, build, type check, lint, Prisma command, database query or browser run. No migration, schema change or new dependency.

#### Task 05 corrections

- `WithdrawalConflictCode` takes `DELIVERY_ATTEMPT_CHANGED` from `DriverConflictCode`, not `ConflictCode`.
- `react-hooks/refs`: `useTripDialog` keeps its refs private and returns `{ dialog, open, setFallback }`. `dialog.getFinalFocus` reads them only when the dialog closes. No rule was turned off. Dispatch, assignment and withdrawal logic didn't change.

#### Operational states

`state` is derived by `getDriverState` on the server, apart from `isAvailable`:

| State | When |
| --- | --- |
| `ON_THE_WAY` | An `ON_THE_WAY` trip, or an active order outside a waiting trip (legacy `tripId = null` included) |
| `PREPARING` | Otherwise, a `PREPARING` trip with orders |
| `AVAILABLE` | No work, switch on |
| `UNAVAILABLE` | No work, switch off |

Work stays visible with the switch off, and the card then also says the driver is unavailable for new orders. Nothing turns the switch on.

#### API changes

| Where | Added |
| --- | --- |
| `GET /api/driver/me` | `state`. `availability` is unchanged |
| `GET /api/driver/orders` | `isAvailable`, `state`, `trip`. Each order: `paymentStatus`, `cashToCollect`, `address.latitude`, `address.longitude` |
| `GET /api/driver/orders/[attemptId]` (active) | `paymentStatus`, `cashToCollect` |

`trip` is `null` or `{ id, status, orderCount, remaining, delivered, failed, dispatchedAt, remainingCash }`.

- Only the open trip. An empty `PREPARING` trip is `null`.
- `orderCount` leaves out withdrawn attempts.
- `remainingCash` sums `total` of the `ASSIGNED` attempts that aren't `COLLECTED`, with `Prisma.Decimal`. `getCashToCollect` is the same rule the admin's trip preview now uses.
- `dispatchedAt` and `remainingCash` are `null` while preparing.
- `orders` still holds only orders that are on the way, ordered by assignment time.
- The list, trip, switch and today's counts are read in one `RepeatableRead` transaction.

#### Driver screens

- Preparing: a card with the order count and "Waiting for departure". No customer data and no actions.
- On the way: departure time, total, remaining, delivered, failed and remaining cash, above today's counts.
- Order cards add landmark, payment status, Call and Map.
- Empty state: different text for available and unavailable. There was one text before.
- After a delivery or failure the order leaves the list at once and everything reloads. The receipt stays. With orders left, "Back to your deliveries" is its main button.

#### Automatic refresh

- The dashboard asks `GET /api/driver/orders` every 10 seconds while visible, and on focus and reconnect. Needed because assigning and withdrawing notify nobody.
- It stops after a 401 or 403. One query key, so requests don't overlap.
- The notification bell polls as before.

#### Authorization

The driver id comes from `requireDriver` only. Preparing orders can't be opened, delivered or failed, as before. Answers stay `private, no-store`, and query keys keep the user id.

#### Legacy compatibility

An `ASSIGNED` attempt without a trip is a normal active order: state `ON_THE_WAY`, listed, no trip card.

#### Remaining limitations

- Driver history lists delivered and failed only, as before. Withdrawn attempts show in the admin's history.
- The account and availability pages don't poll. They reload on focus.
- The preparing card can be up to 10 seconds old.

#### Tests

Not written, changed or run. Expected to need updates: `driver-ui` (its data has no `state`, `paymentStatus` or `cashToCollect`), and `driver-orders` or `driver-access` where they compare whole answers.

#### For Task 08

Replacing the driver of a trip order after departure. It has to keep `trip` counts right for both drivers: the replaced attempt is `CANCELLED`, so it leaves the old trip's count, and a trip with nothing left has to be closed.

### TASK 07 — Kanban, Tracking and Notifications (2027-01-01)

Implemented with static self-review only. Nothing was run.

**Task order from here:** Task 07 — Kanban, Tracking and Notifications. Task 08 — Emergency Driver Reassignment. Task 09 — Integration Testing and Final Review.

#### Operations board

- The five columns stay. An order in a preparing trip stays in preparation and shows the driver with an amber "Waiting for departure" badge. Out for delivery shows the current driver.
- Dropping an unassigned order on "Out for delivery" opens driver assignment, as before. The card then stays in preparation.
- Dropping a waiting order there opens the trip confirmation, which lists every order that leaves. Cancelling changes nothing.
- A waiting card also has a Go button that opens the same confirmation. It sits beside the card's link, so it doesn't open the order or start a drag.
- Go and the drag of a waiting order need `orders.process`. The page passes `canProcess` for that. The server checks again.
- A drop now compares the delivery too, not only the status. A driver given or taken back meanwhile shows "the order changed".
- The confirmation gets the attempt it was opened from. If the order is no longer in the trip, nothing can be sent from it.
- No status is changed on the screen before the server answers. There is no new dispatch endpoint.
- The note above the board no longer says that assigning moves the order.

#### API changes

`GET /api/admin/orders` adds two fields to each order, and removes none:

- `activeDelivery`: `{ attemptId, tripId, tripStatus }`, from the latest attempt while it is `ASSIGNED`, otherwise `null`. `PREPARING` means waiting for departure. A `null` trip is a delivery from before trips, already on the way.
- `isAssignmentWithdrawn`: the latest attempt is `CANCELLED`, so the order waits for a driver again.

#### Customer tracking, history and notifications

Checked in the code, no change needed:

- History keeps only real status changes, so assigning and withdrawing add nothing, and `DISPATCHED` is the departure time. Older `ASSIGNED` events that moved the order still show.
- The driver's name and phone are sent only while the order is `OUT_FOR_DELIVERY`. No trip data is sent to customers.
- Assigning and withdrawing notify nobody. Dispatch sends one notification to each registered customer and one to the driver for each order. Guests get none.
- The admin activity log already names assignment, withdrawal, departure, results and driver changes.

#### Refresh

The board polls every 10 seconds, and assignment, withdrawal and dispatch invalidate it. Customer tracking and notification polling are unchanged.

#### Legacy compatibility

A delivery without a trip counts as on the way everywhere. If one is found on an order still in preparation, its card can't be dragged and has no Go.

#### Remaining limitations

- Go is shown for every waiting order, also when the driver can't leave now. The confirmation then says why and stays disabled. Working that out for each card would cost a query per driver.
- The admin orders table shows the driver, but not the waiting badge.
- The activity log has no filter for withdrawn assignments.
- The admin overview calls a driver with a preparing trip "busy".
- Replacing the driver of a trip order after departure is still refused (Task 08).

#### Tests

Not written, changed or run. `tests/operations-board.test.mjs` calls the drag functions with orders that have no `activeDelivery`, which still take the old paths. Tests that compare whole answers of the admin orders list are expected to need the two new fields.

### TASK 08 — Emergency Driver Reassignment (2027-01-01)

Implemented with static self-review only. No tests, build, type check, lint, server, browser, Prisma or database command was run. No schema change, migration or new dependency.

#### Behavior

- `replaceDriver` now accepts orders of a dispatched trip. The order stays `OUT_FOR_DELIVERY` and is with the new driver at once, without Go.
- **This order only** (default): the one delivery moves. The trip's other orders aren't touched.
- **All remaining orders:** every `ASSIGNED` delivery of the trip moves. Delivered and failed ones stay where they are.
- The new driver has to be `AVAILABLE`: active account, switch on, no open trip, no active delivery. The old driver's switch is neither checked nor changed.
- For each moved order: the old attempt becomes `CANCELLED` with `completedAt` and keeps its driver, trip and number. A new `ASSIGNED` attempt gets the next number. One `REASSIGNED` event, `OUT_FOR_DELIVERY` on both sides, with the admin and the reason.
- One new trip for each operation, `ON_THE_WAY`, holding everything that moved. `createdById` and `dispatchedById` are the admin, `createdAt` and `dispatchedAt` are the moment of the change. No `DISPATCHED` event and no `ORDER_OUT_FOR_DELIVERY`.
- The old trip stays `ON_THE_WAY` while it has active deliveries, otherwise `completeTripIfDone` completes it.
- Items, prices, fees, addresses and payment status aren't written.

#### API

`POST /api/admin/orders/[orderId]/replace-driver`, `orders.process`, as before.

- New optional body field `expectedTripAttemptIds`: sent to move all remaining orders. It must be exactly the trip's active attempts, `expectedAttemptId` included. Without it only this order moves.
- For a trip order the answer also has `deliveryAttempt.tripId` and `transferredOrders: [{ id, number, attemptId, eventId }]`. For a delivery without a trip the answer is as before.
- New 409 code `TRIP_CHANGED`. The old "order in a delivery trip can't change driver" answer is gone.

#### Admin screen

- Same "Change driver" button and dialog on the order's page. For a trip order, choosing a driver leads to a confirmation step (`replace-driver-review.tsx`) in the same dialog: both drivers, the choice of what moves when more than one order is left, order numbers, addresses, count, remaining cash, and the reason.
- It reads `GET /api/admin/delivery-trips/[tripId]`. Cash is the server's figure. A changed list has to be reviewed and confirmed again.
- A refused driver goes back to the list with the message.

#### Transaction and concurrency

- One `ReadCommitted` transaction for everything, notifications included.
- Lock order: the orders sorted by id (`lockOrders`, now shared with dispatch), the new driver's profile and account, then the old trip. Statuses and membership are read after the locks.
- Only one driver row is locked, so two replacements can't wait on each other's drivers.
- The update counts are checked, and the two unique indexes are the last guard.

| What happened meanwhile | Answer |
| --- | --- |
| This order delivered or failed | `INVALID_ORDER_TRANSITION` |
| Already replaced, also a second submit | `DELIVERY_ATTEMPT_CHANGED` |
| Another order of the trip ended or moved (all remaining) | `TRIP_CHANGED` |
| The new driver became unavailable, suspended or busy | `DRIVER_UNAVAILABLE`, `DRIVER_NOT_ELIGIBLE`, `DRIVER_BUSY` |
| The same driver | `DRIVER_ALREADY_ASSIGNED` |

#### Notifications and access

- Per moved order: `ASSIGNMENT_CANCELLED` to the old driver, `DRIVER_ASSIGNED` to the new one, `ASSIGNMENT_UPDATED` to a registered customer. Guests get none.
- The old driver's reads and results are refused by the existing `ASSIGNED` checks. Customer tracking shows the new driver through the existing query, with no reason or trip data.

#### Refresh

After success: this order, order lists and board, driver options, both drivers' lists, details and history, and for a trip order every order's details and the trip previews. After a failure the same places that may have changed. Other sessions rely on the polling there is. The admin notification feed doesn't show driver changes, so it isn't refreshed.

#### Legacy compatibility

A delivery without a trip is replaced as before: same request, same answer, no trip made, and the same screen without the second step. Failed delivery reassignment, withdrawal, assignment and Go didn't change.

#### Remaining limitations

- **The new driver can't be given orders one at a time.** After the first they have an `ON_THE_WAY` trip and are busy. To give one driver several orders, move all remaining at once.
- There is no way to move a chosen part of three or more orders: one, or all.
- The new trip's departure time is the time of the change.
- Moved orders aren't marked as one group in the activity log. They share the time and the reason.
- A delivery without a trip can't be moved together with others.

#### For Task 09

1. One order of three, one already delivered: only the chosen one moves, both trips and cash totals are right, the delivered one is untouched.
2. All remaining: one new trip, old trip `COMPLETED`, three notifications for each order, two for a guest order.
3. The last order of a trip completes it. Completing the new trip works after delivery and failure.
4. Each refusal in the table, plus a `PREPARING` driver, a busy legacy driver, and an order still waiting for departure. Nothing saved after any.
5. Races: a delivery or failure against all remaining, two admins, a double submit, two replacements to the same driver, an assignment to that driver.
6. The old driver gets 404 on the order and a conflict on deliver and fail; the new driver can do both.
7. Legacy replacement: same answer and rows as before.
8. Customer tracking shows the new driver, no extra timeline step, no reason.
9. The confirmation in Arabic and English, keyboard, narrow screen, and a trip that changes while it is open.
10. Existing tests: `admin-order-replace-driver` and `driver-assignment-ui` cover the legacy path; the failures listed for Tasks 02 to 07 are still expected.

### TASK 09 — Integration Testing, Corrections and Final Review (2027-01-01)

**IMPLEMENTATION COMPLETE — PENDING EXTERNAL VERIFICATION**

Tests were written and updated but **none were run**. No type check, lint, build, server, browser, Prisma or database command was run either. The only checks were static: reading the code, `git diff --check`, `node --check` (parsing only) on the test files, relative imports and line endings. Nothing is staged or committed. No migration, schema change or new dependency in this task.

#### New test files

| File | Covers |
| --- | --- |
| `tests/trip.helpers.mjs` | Shared steps through the real routes, "refused and nothing saved", database invariants |
| `tests/delivery-trip-assignment.test.mjs` | Joining a preparing trip, nothing visible before Go, refused drivers, permissions |
| `tests/delivery-trip-dispatch.test.mjs` | One and several orders, guests and paid orders, preview past the board's 24 hours, stale, missing, extra and duplicate ids, rollback |
| `tests/delivery-trip-withdrawal.test.mjs` | One order, last order, reassigning and numbering, repeated, stale and late requests, driver who can't work |
| `tests/delivery-trip-driver.test.mjs` | Driver states, privacy before Go, mixed results, trip completion, cash, other drivers, legacy |
| `tests/delivery-trip-reassignment.test.mjs` | One and all, the 100/200/300/400 EGP cash scenario, exact membership, refusals, rollback, query count, legacy, retry |
| `tests/delivery-trip-tracking.test.mjs` | What the customer sees and is told, privacy between customers of one trip |
| `tests/delivery-trip-ui.test.mjs` | Drag decisions, waiting card and Go, dialogs, order and driver pages, both languages |
| `tests/delivery-trip-concurrency.test.mjs` | Competing requests, failed writes, invariants |

#### Modified test files

| File | Outdated expectation corrected |
| --- | --- |
| `admin-order-replace-driver` | Attempt rows have `tripId: null` |
| `admin-order-drivers` | Assign keeps `IN_PROGRESS`, makes a trip, notifies nobody; a second order joins the trip; new conflict codes |
| `operations-board` | A drop assigns, Go dispatches; a preparing driver takes more; busy only after dispatch |
| `driver-assignment-ui` | "On the way" label, new assign dialog text and buttons, preparing driver row, busy after dispatch |
| `driver-ui` | Driver state, trip card, cash and payment fields, empty state |
| `driver-orders` | `isAvailable`, `state`, `trip` and the new card fields |
| `driver-access`, `customer-order-tracking`, `manual-orders` | A dispatch step before anything reaches the driver or customer |
| `delivery-concurrency` | Two orders for one free driver now both succeed into one trip |
| `admin-staff` | The three new routes in the permission list |
| `admin-order-details`, `admin-orders` | `activeDelivery` and `isAssignmentWithdrawn` |
| `order-details-ui` | An eleventh order action (`DISPATCHED`) made the test build an invalid time (`11:010`) |

#### Defect found and fixed

Moving all remaining orders ran three queries for each order, one after another, inside a transaction with Prisma's default 5 second limit. A big trip on a slow connection could run out of time and fail every time.

Fixed in `src/features/admin-orders/_services/admin-order-drivers.service.ts`, the only production file changed in this task: attempts, events and notifications are now written in batches, so the number of queries doesn't depend on the number of orders. Answers, locking and notifications are as before. The regression test is in `delivery-trip-reassignment`.

The review found no other defect in permissions, data exposure, lock order, cash, legacy records or translation keys (`en` and `ar` match).

#### Manual verification

Needs a browser:

1. Drag and drop with a mouse, touch and the keyboard, in English and Arabic.
2. Go on a board card doesn't open the order or start a drag.
3. Focus after each dialog closes, and the toasts.
4. A trip that changes while its dialog is open: review the new list, then confirm. The tests only reach the saved preview.
5. Go inside the assign dialog, from Select through to the departure.
6. The board, driver dashboard and customer tracking updating by themselves, with two people signed in.
7. Call and Map on a phone, and the trip card and dialogs on a narrow screen.

Needs a real database: the row locks. The test database runs one transaction at a time, so a passing concurrency test doesn't prove them. Run the two concurrency files against a real Postgres (below).

#### Remaining risks and limitations

- The new tests have never run. Expect some fixing on the first run. The least certain: server rendering of the board and dialogs, and the equal query count.
- Deploy both migrations before the code. Going back after a trip has left isn't safe (see Task 03).
- All the remaining limitations of Tasks 05 to 08 still apply, except what a later task built. The main ones: a replacement moves one order or all, and the new driver is busy right away; Go shows on a card even when the driver can't leave; the admin overview and drivers list call a preparing driver "busy"; no maximum number of orders.

#### Verification commands

PowerShell, from the project folder, in this order:

```powershell
npx prisma validate
npx prisma generate
npx next typegen
npx tsc --noEmit
npm run lint
npm test
```

Row locks, once for each file, each time with a new empty database on this computer (the tests leave their data in it):

```powershell
$env:TEST_DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5432/EMPTY_DB_1"
node --test tests/delivery-trip-concurrency.test.mjs
$env:TEST_DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5432/EMPTY_DB_2"
node --test tests/delivery-concurrency.test.mjs
Remove-Item Env:TEST_DATABASE_URL
```

Then `npm run build`, and `npx prisma migrate deploy` against the target database when ready.
