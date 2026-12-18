import { describe, expect, it, vi, afterEach } from "vitest";
import { selectDatabaseConnection } from "./connection-config.mjs";
import { serverEnv } from "@/lib/env";

const prod = "postgresql://app:secret@ep-main-pooler.example.test/neondb";
const prodDirect = "postgresql://app:other@ep-main.example.test/neondb";
const testPool = "postgresql://app:secret@ep-preview-pooler.example.test/neondb";
const testDirect = "postgresql://app:other@ep-preview.example.test/neondb";

describe("database environment selection", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("preserves existing production and local connection priorities", () => {
    const env = { DATABASE_URL: prod, DATABASE_URL_UNPOOLED: prodDirect };
    expect(selectDatabaseConnection(env)?.connectionString).toBe(prod);
    expect(selectDatabaseConnection(env, { migrate: true })?.connectionString).toBe(prodDirect);
    expect(selectDatabaseConnection({ ...env, VERCEL_ENV: "production", UNQUIT_PREVIEW_DATABASE_URL: testPool })?.connectionString).toBe(prod);
  });

  it("does not use shared variables even when all are configured in preview", () => {
    const env = { VERCEL_ENV: "preview", DATABASE_URL: prod, POSTGRES_URL: prod, DATABASE_URL_UNPOOLED: prodDirect };
    expect(selectDatabaseConnection(env)).toBeNull();
    expect(selectDatabaseConnection(env, { migrate: true })).toBeNull();
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("DATABASE_URL", prod);
    vi.stubEnv("UNQUIT_PREVIEW_DATABASE_URL", "");
    vi.stubEnv("UNQUIT_PREVIEW_DATABASE_URL_UNPOOLED", "");
    expect(() => serverEnv.databaseUrl()).toThrow("UNQUIT_PREVIEW_DATABASE_URL");
  });

  it("uses dedicated preview settings with the right connection for each job", () => {
    const env = {
      VERCEL_ENV: "preview",
      DATABASE_URL: prod,
      DATABASE_URL_UNPOOLED: prodDirect,
      UNQUIT_PREVIEW_DATABASE_URL: testPool,
      UNQUIT_PREVIEW_DATABASE_URL_UNPOOLED: testDirect,
    };
    expect(selectDatabaseConnection(env)?.connectionString).toBe(testPool);
    expect(selectDatabaseConnection(env, { migrate: true })?.connectionString).toBe(testDirect);
  });

  it("rejects a preview URL that points to the main database even with different credentials or pooling", () => {
    const env = { VERCEL_ENV: "preview", DATABASE_URL: prod, UNQUIT_PREVIEW_DATABASE_URL: prodDirect };
    expect(() => selectDatabaseConnection(env)).toThrow("must not match");
    expect(() => selectDatabaseConnection(env, { migrate: true })).toThrow("must not match");
  });

  it("rejects inconsistent or invalid preview database URLs", () => {
    expect(() => selectDatabaseConnection({
      VERCEL_ENV: "preview",
      UNQUIT_PREVIEW_DATABASE_URL: testPool,
      UNQUIT_PREVIEW_DATABASE_URL_UNPOOLED: prodDirect,
    })).toThrow("same database");
    expect(() => selectDatabaseConnection({
      VERCEL_ENV: "preview",
      UNQUIT_PREVIEW_DATABASE_URL: "not-a-url",
    })).toThrow("Invalid preview database URL");
  });

  it("always keeps payment operations in test mode on Vercel preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("UNQUIT_BETA_MODE", "false");
    expect(serverEnv.betaMode()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(serverEnv.betaMode()).toBe(false);
  });
});
