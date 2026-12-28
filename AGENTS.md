<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

# AGENTS.md
 
Rules for any AI agent working in this repo. Follow them on every task.
 
## 1. Official docs first
 
Never write library setup or configuration from memory. This covers i18n, React Query, and any other library or framework config.
 
1. Check the installed version in `package.json`.
2. Open the official docs for that version.
3. Follow the docs exactly: same file names, same setup, same API.
4. Share the link to the docs page you used.
 
If you can't open the docs, or they don't cover the case, stop and say so. Don't guess.
 
## 2. Stick to the folder structure
 
Every feature follows this structure. `products` is the example:
 
```
products/
├── page.tsx
├── loading.tsx
├── error.tsx
│
├── _components/
│   ├── products-table.tsx
│   ├── product-form.tsx
│   ├── create-product-dialog.tsx
│   └── product-filters.tsx
│
├── _types/
│   └── product.types.ts
│
├── _schemas/
│   └── product.schema.ts
│
├── _hooks/
│   └── use-products.ts
│
├── _actions/
│   └── product.actions.ts
│
├── _services/
│   └── product.service.ts
│
└── _utils/
    └── product.utils.ts
```
 
- Don't add new folder types (`_helpers`, `_lib`, ...) or move files elsewhere. If something doesn't fit, ask first.
- Use the same naming: kebab-case files, with `.types.ts`, `.schema.ts`, `.actions.ts`, `.service.ts` and `.utils.ts` endings.
- `_utils` is for plain functions like prices, search and formatting. No React, Next.js or translations in them, so they work in any framework.
- Only create the files the feature needs. No empty files just to complete the structure.
 
## 3. Comments
 
- Keep them few. Most code needs none.
- Write like a person talking to a teammate: short, with easy words.
- Explain why, not what the code already shows.
 
```ts
// Bad: Orchestrates the invalidation of the cached product collection
// Bad: set loading to true
// Good: refresh the list so the new product shows up
```
 
## 4. Keep it simple
 
- Pick the simplest solution that does the job.
- Don't build for "maybe later". Only build what was asked.
- No extra wrappers, generic helpers or abstractions for something used once.
- Don't add a new library if the project can already do it. If you really need one, ask first.

## 5. API and Server Action Security

- Mark every API route and Server Action as public or protected. Private customer data and every change to it are protected by default.
- Protected operations check the session on the server with Better Auth, through the helpers in `src/lib/api-auth.ts`. Both the web cookie and the mobile `Authorization: Bearer` token must work.
- A cookie or token being there proves nothing. Only a session that Better Auth verified counts.
- On every request, check that the account isn't banned or archived and that it has the role the operation needs. `requireUser` lets any role in, `requireCustomer` is for customers only.
- Take identity, role and account status from the session and the database. Never from request data such as `userId`, `customerId`, `role`, `banned` or `archivedAt`.
- Put the owner's id in the `where` of every query, update and delete on private data, even if you checked ownership before.
- Validate all input on the server with Zod, and only write the fields you listed.
- Return 401 when sign-in is missing or invalid, 403 when the account isn't allowed, and 404 when a private record is missing or belongs to someone else.
- Protect each Server Action on its own, just like an API route. `proxy.ts`, layouts, hidden buttons and client checks are not security.
- Keep the plugins in `src/lib/auth.ts` and `src/lib/auth-clinet.ts` matching, and follow the official docs for the installed Better Auth version.
- Sign-up and profile updates must never set a role or an account status field.
- Check public endpoints for private information they could reveal and for abuse, such as missing rate limits.
- When you add or change a protected operation, test sign-in, roles, account status and ownership. Run `npm test`.
- Keep secrets, tokens and private database details out of responses and logs.

## 6. Shared Service Layer and API Architecture

Server Components, Server Actions and API Routes check the user first, then call the same service. Only services talk to Prisma.

```
src/shared/
├── _services/   address.service.ts, delivery-zone.service.ts   (server only)
├── _schemas/    address.schema.ts, delivery-zone.schema.ts
├── _types/      address.types.ts, delivery-zone.types.ts
└── _utils/      delivery-zone.utils.ts, service-error.utils.ts
```

These rules are mandatory for every feature:

1. Every business operation has one authoritative implementation, and it runs on the server.
2. Shared business logic goes in server-only `_services` files. Use `src/shared/_services` when more than one feature or entry point needs it.
3. API Routes are thin. They check sign-in and permissions, validate the request, call a service and format the HTTP response.
4. Server Actions are thin. They check sign-in and permissions, validate the input, call a service and handle web things like redirects, refresh and translated messages.
5. Server Components call services directly. They never fetch our own API.
6. Client Components never import server-only services or Prisma.
7. Mobile and external apps use API Routes.
8. Web and mobile use the same service for the same operation.
9. Every protected request and Server Action checks sign-in and permissions on the server by itself.
10. Services take the user id from the verified session and put it in the `where` of the database query.
11. Never accept an identity sent by the client as permission.
12. Business Prisma queries go in services. Only auth code and the database setup may use Prisma elsewhere.
13. Services know nothing about HTTP, UI, navigation, translations or framework request objects. For an expected failure they throw a `ServiceError`, and each entry point turns it into its own answer.
14. Services import `"server-only"` and never use `"use server"`, because that would make them public.
15. Don't repeat validation or business rules in API Routes, Server Actions and Server Components. Share the schema or the service.
16. Keep how one feature shows things apart from the business logic others reuse.
17. Before adding an endpoint or Server Action, look for a service that already does the job.
18. Add a service only when it's needed. No layers or abstractions for "maybe later".
19. When a shared rule changes, test everything that uses it, web and mobile API included.
20. Mark public operations clearly, and never let them return private customer data.

They apply to products, categories, addresses, cart, checkout, orders, delivery, drivers, notifications, the admin dashboard, restaurant settings, offers and discounts.
