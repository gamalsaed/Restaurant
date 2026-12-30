This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Setting up a new database

The menu shows only products whose category is in the database and active, so an empty database gives an empty menu.
Do this once for every new database, on your machine or on a server, **before** `npm run build`:

```bash
npm install                 # also generates the Prisma client
npx prisma migrate deploy   # creates the tables, uses DIRECT_URL
npx prisma db seed          # adds the 8 categories of the sample products, uses DATABASE_URL
npm run build
```

- Nothing runs the seed by itself: not the build, not the app, not the migrations.
- It writes to the database in `DATABASE_URL`, so check that value first.
- It's safe to run again. It only adds the categories whose slug is missing, and never changes a name, an order or a hidden category.
- Run it before adding categories by hand. The sample products look for these slugs: `combos`, `kebda`, `hawawshi`, `sandwiches`, `plates`, `pasta`, `by-kilo`, `sides`. A "Liver" category added from the dashboard gets the slug `liver`, so it stays empty.
- If the app was already built or running, the menu can take up to 15 minutes to show the new categories. Saving any category from the dashboard shows them right away.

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
