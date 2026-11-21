# PrepWise Project Conventions

## Tech Stack & Versions
- Next.js 15.4 (App Router, React 19), TypeScript (strict), Tailwind CSS v4, shadcn/ui
- Drizzle ORM 0.44 + PostgreSQL (Docker Compose), Drizzle Kit 0.31
- Clerk Auth, Vercel AI SDK v4 + Google Gemini, Arcjet Rate Limiting

## Architecture & Feature Folders
- Layout: `src/features/<feature>/{db.ts, dbCache.ts, permissions.ts, actions.ts, components/}`
- Presentation: User-level features (e.g., Practice, Analytics) under `/app/<feature>`.
- Job-scoped features under `/app/job-infos/[jobInfoId]/<feature>`.

## Cache Pattern ("use cache" + cacheTag)
```ts
// db.ts
export async function getUserAnalytics(userId: string) {
  "use cache"
  cacheTag(getAnalyticsUserTag(userId))
  return db.select().from(...).where(eq(..., userId))
}
// dbCache.ts: revalidateAnalyticsCache(userId) => revalidateTag(getAnalyticsUserTag(userId))
```

## Server Actions & Security Pattern
```ts
export async function myAction(input: unknown) {
  const { userId } = await getCurrentUser()
  if (!userId) return { error: true, message: "Unauthorized" }
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: true, message: "Invalid input" }
  const decision = await aj.protect(await request(), { userId, requested: 1 })
  if (decision.isDenied()) return { error: true, message: RATE_LIMIT_MESSAGE }
  // check ownership before mutating DB
}
```

## Schema Conventions
- Enums: Defined using `export const myEnums = [...] as const` + `pgEnum("name", myEnums)`.
- Base fields: Re-use `id`, `createdAt`, `updatedAt` from `@/drizzle/schemaHelpers`.
- Foreign keys: Cascade when child is owned by parent; Restrict when referencing historical records.

## Scripts & Verification
- Dev/Build: `npm run dev`, `npm run build`, `npm run start`
- Lint & Typecheck: `npm run lint`, `npx tsc --noEmit`
- DB: `npm run db:generate`, `npm run db:migrate`, `npm run db:studio`, `npm run db:seed`
- Tests: `npm run eval:sample`, `npm run analytics:demo`, `npm run analytics:check`

## Hard Rules
1. Never run `db:push` or apply destructive schema changes without explicit user approval.
2. No Clerk plan gating on new features (unrestricted user-level access).
3. Do not modify or break Hume voice interviews or resume analysis logic.
4. No new third-party packages without explicit user justification and approval.
5. Every database query and server action MUST be strictly scoped by `userId`.
6. Zero TypeScript errors (`tsc --noEmit`) and zero ESLint warnings on new feature code.
