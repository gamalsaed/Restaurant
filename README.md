This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Setting up a new database

The menu shows only products whose category is in the database and active, so an empty database gives an empty menu.
The optional seed adds categories only. Add published, available products with verified prices to populate the menu.

```bash
npm install                 # also generates the Prisma client
npx prisma migrate deploy   # creates the tables, uses DIRECT_URL
# Optional: npx prisma db seed  (adds 8 example categories using DATABASE_URL)
npm run build
```

- Nothing runs the seed by itself: not the build, not the app, not the migrations.
- It writes to the database in `DATABASE_URL`, so check that value first.
- It's safe to run again. It only adds the categories whose slug is missing, and never changes a name, an order or a hidden category.
- Empty categories stay hidden. Saving a category through the dashboard invalidates the customer menu cache.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
