"use server"

import { cacheTag } from "next/dist/server/use-cache/cache-tag"
import { getUserIdTag } from "./dbCache"
import { db } from "@/drizzle/db"
import { UserTable } from "@/drizzle/schema"
import { eq } from "drizzle-orm"
import { currentUser } from "@clerk/nextjs/server"
import { upsertUser } from "./db"

export async function getUser(id: string) {
  "use cache"
  cacheTag(getUserIdTag(id))

  return db.query.UserTable.findFirst({
    where: eq(UserTable.id, id),
  })
}

export async function ensureUserExists(userId: string) {
  const user = await getUser(userId)

  if (user != null) {
    return user
  }

  const clerkUser = await currentUser()

  if (clerkUser == null || clerkUser.id !== userId) {
    return null
  }

  const email =
    clerkUser.emailAddresses.find(
      email => email.id === clerkUser.primaryEmailAddressId
    )?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress ??
    `${clerkUser.id}@clerk.local`

  const name =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    "Clerk User"

  await upsertUser({
    id: clerkUser.id,
    email,
    name,
    imageUrl: clerkUser.imageUrl || "",
    createdAt: new Date(clerkUser.createdAt),
    updatedAt: new Date(clerkUser.updatedAt),
  })

  return getUser(userId)
}
