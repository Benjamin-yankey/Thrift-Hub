This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Admin business tools

The admin area includes order tracking, customer records, inventory by size,
low-stock alerts, scheduled product promotions, sales summaries, and an
activity history. Orders reserve inventory when created and release it when
cancelled. Revenue reports count paid, ready, and completed orders.

Before deploying these tools to an existing Aiven database, apply the schema
migration once:

```bash
DATABASE_URL="postgresql://..." npm run db:migrate:business-tools
```

The migration is also available at
`supabase/migrations/0007_admin_commerce_tools.sql` for running from a SQL
console. New databases created with `scripts/init-aiven.mjs` include the same
tables and columns. Existing inventory is initialized to one item per listed
size (or one total item for products marked “last one”); review those counts in
the product editor before recording orders.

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
