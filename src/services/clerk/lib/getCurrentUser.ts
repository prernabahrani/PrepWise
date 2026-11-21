import { db } from "@/drizzle/db"
import { UserTable } from "@/drizzle/schema"
import { getUserIdTag } from "@/features/users/dbCache"
import { auth } from "@clerk/nextjs/server"
import { eq } from "drizzle-orm"
import { cacheTag } from "next/dist/server/use-cache/cache-tag"

export async function getCurrentUser({ allData = false } = {}) {
  const { userId, redirectToSignIn } = await auth()

  if (userId == null) {
    return {
      userId: null,
      redirectToSignIn,
      user: undefined,
    }
  }

  if (!allData) {
    return {
      userId,
      redirectToSignIn,
      user: undefined,
    }
  }

  return {
    userId,
    redirectToSignIn,
    user: await getUser(userId),
  }
}

async function getUser(id: string) {
  "use cache"
  cacheTag(getUserIdTag(id))

  return db.query.UserTable.findFirst({
    where: eq(UserTable.id, id),
  })
}
