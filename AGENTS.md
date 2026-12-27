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
 
