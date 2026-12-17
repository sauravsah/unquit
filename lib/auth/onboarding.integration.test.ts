import { expect, it, vi } from "vitest";
import { createTestDb } from "@/lib/db/testing/pglite";
import { setDbForTesting } from "@/lib/db";
import { getOrCreateAccount } from "@/lib/accounts";
import { loadDashboardData } from "@/lib/dashboard";
import { firebaseUser, createFirebaseSession, readFirebaseSession, clearFirebaseSession } from "./firebase";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => {
  const jar = new Map<string, { value: string }>();
  return { cookies: () => ({
    set: (key: string, value: string) => jar.set(key, { value }),
    get: (key: string) => jar.get(key),
  }) };
});

it("opens a verified founder's empty dashboard and reuses the same workspace after sign-out", async () => {
  const db = await createTestDb();
  setDbForTesting(db);
  vi.stubEnv("AUTH_SECRET", "test-only-local-onboarding-secret");
  try {
    const identity = { sub: "test-user", email: "founder@example.com", email_verified: true };
    const user = await firebaseUser(identity);
    await createFirebaseSession(user);
    const session = await readFirebaseSession();
    expect(session).toEqual(user);
    const account = await getOrCreateAccount(db, session!);
    expect(await loadDashboardData(db, account.id)).toMatchObject({ savedCount: 0, pastDueCount: 0 });
    clearFirebaseSession();
    expect(await readFirebaseSession()).toBeNull();
    const returning = await firebaseUser(identity);
    await createFirebaseSession(returning);
    expect((await getOrCreateAccount(db, (await readFirebaseSession())!)).id).toBe(account.id);
    expect(await db.count("accounts")).toBe(1);
  } finally {
    clearFirebaseSession();
    setDbForTesting(null);
    vi.unstubAllEnvs();
    await db.pg.close();
  }
}, 60000);
