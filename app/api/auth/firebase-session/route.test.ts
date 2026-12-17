import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const auth = vi.hoisted(() => ({
  verifyFirebaseToken: vi.fn(), firebaseUser: vi.fn(), createFirebaseSession: vi.fn(),
}));
vi.mock("@/lib/auth/firebase", () => auth);

function post(body: unknown, origin = "https://app.example") {
  return POST(new Request("https://app.example/api/auth/firebase-session", {
    method: "POST", headers: { origin }, body: JSON.stringify(body),
  }));
}

describe("Firebase session creation", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example");
    auth.verifyFirebaseToken.mockResolvedValue({ sub: "abc", email: "a@example.com", email_verified: true });
    auth.firebaseUser.mockResolvedValue({ id: "one", email: "a@example.com" });
  });

  it("rejects null input before calling Firebase", async () => {
    expect((await post(null)).status).toBe(400);
    expect(auth.verifyFirebaseToken).not.toHaveBeenCalled();
  });

  it("distinguishes an origin rejection from an unverified email", async () => {
    const denied = await post({}, "https://other.example");
    expect(denied.status).toBe(403);
    expect((await denied.json()).code).toBeUndefined();
    auth.verifyFirebaseToken.mockResolvedValue({ email: "a@example.com", email_verified: false });
    const pending = await post({ idToken: "test" });
    expect(pending.status).toBe(403);
    expect((await pending.json()).code).toBe("EMAIL_UNVERIFIED");
    expect(auth.firebaseUser).not.toHaveBeenCalled();
  });

  it("keeps verification and database errors private", async () => {
    auth.verifyFirebaseToken.mockRejectedValueOnce(new Error("private details"));
    auth.firebaseUser.mockRejectedValueOnce(new Error("private details"));
    for (const status of [401, 503]) {
      const response = await post({ idToken: "test" });
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain("private details");
    }
    expect(auth.createFirebaseSession).not.toHaveBeenCalled();
  });

  it("starts a session for a verified user", async () => {
    const response = await post({ idToken: "test" });
    expect(response.status).toBe(200);
    expect(auth.createFirebaseSession).toHaveBeenCalledWith(await response.json());
  });
});
