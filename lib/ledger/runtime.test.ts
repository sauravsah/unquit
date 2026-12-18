import { describe, expect, it, vi } from "vitest";
import type { Db } from "@/lib/db/core";

vi.mock("server-only", () => ({}));
const { createFounderMailer } = await import("./runtime");
const { createEmailClient } = await import("@/lib/email");

const message = { subject: "Receipt", html: "<p>Receipt</p>", text: "Receipt", idempotencyKey: "receipt/save_1" };
const db: Db = {
  async query<T>(sql: string) {
    return (sql.includes("from accounts")
      ? [{ owner_user_id: "user_1" }]
      : [{ email: "founder@example.test" }]) as T[];
  },
};

describe("founder mail delivery", () => {
  it("returns false for a log-only send with no API key", async () => {
    const fetch = vi.fn();
    const client = createEmailClient({ apiKey: "", fetch, log: () => {} });
    expect(await createFounderMailer(db, client).toFounder("account_1", message)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns true only when the provider accepts the email", async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ id: "email_1" }) }));
    const client = createEmailClient({ apiKey: "test-key", fetch });
    expect(await createFounderMailer(db, client).toFounder("account_1", message)).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("returns false when there is no owner address", async () => {
    const fetch = vi.fn();
    const client = createEmailClient({ apiKey: "test-key", fetch });
    const emptyDb: Db = { async query() { return []; } };
    expect(await createFounderMailer(emptyDb, client).toFounder("missing_account", message)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
