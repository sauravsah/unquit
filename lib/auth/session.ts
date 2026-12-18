import "server-only";
import { getServerSession } from "next-auth";
import { getDb, queryOne } from "@/lib/db";
import { authOptions } from "./options";
import { readFirebaseSession } from "./firebase";

/** The signed-in founder (from the Auth.js JWT), or null. */
export type SessionUser = { id: string; email: string };

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

async function currentDatabaseUser(user: SessionUser): Promise<SessionUser | null> {
  // A signed cookie may outlive a database reset or an account deletion. Never
  // create a workspace or remap a signed-in identity by email alone.
  if (!UUID.test(user.id)) return null;
  return queryOne<SessionUser>(getDb(), "select id, email from users where id = $1 and email = $2", [user.id, user.email]);
}

/**
 * Who is signed in, for Server Components and Route Handlers. Returns null
 * when signed out or when auth isn't configured (no AUTH_SECRET), so pages
 * redirect to /login instead of crashing.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const firebase = await readFirebaseSession();
    if (firebase) return await currentDatabaseUser(firebase);
    const session = await getServerSession(authOptions);
    const user = session?.user as { id?: string; email?: string | null } | undefined;
    if (!user?.id || !user.email) return null;
    return await currentDatabaseUser({ id: user.id, email: user.email });
  } catch (error) {
    console.error("[auth] reading the session failed", error instanceof Error ? error.message : error);
    return null;
  }
}
