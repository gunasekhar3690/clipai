import { cookies } from "next/headers";
import { getDb } from "@/lib/store-server";
import type { User } from "@/types";

export const SESSION_COOKIE_NAME = "clipforge_uid";

export async function getAuthenticatedUser(): Promise<User> {
  const db = await getDb();
  try {
    const cookieStore = await cookies();
    const uid = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (uid) {
      const found = db.users.find((u) => u.id === uid);
      if (found) return found;
    }
  } catch {
    // Fallback in non-request contexts
  }
  return db.users[0];
}
