// Shared by the Next.js runtime and the standalone database migrator.
// No preview deployment may fall back to a production database variable.
const standard = ["DATABASE_URL", "POSTGRES_URL", "DATABASE_URL_UNPOOLED"];
const preview = ["UNQUIT_PREVIEW_DATABASE_URL", "UNQUIT_PREVIEW_DATABASE_URL_UNPOOLED"];

function identity(value) {
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || url.pathname === "/") return null;
    return [
      url.hostname.toLowerCase().replace(/-pooler(?=\.)/, ""),
      url.port || "5432",
      decodeURIComponent(url.pathname),
    ].join(":");
  } catch {
    return null;
  }
}

function first(env, keys) {
  for (const source of keys) {
    const connectionString = env[source]?.trim();
    if (connectionString) return { source, connectionString };
  }
  return null;
}

export function selectDatabaseConnection(env, { migrate = false } = {}) {
  if (env.VERCEL_ENV !== "preview") {
    return first(env, migrate
      ? ["DATABASE_URL_UNPOOLED", "DATABASE_URL", "POSTGRES_URL"]
      : standard);
  }

  const configured = preview.map((name) => first(env, [name])).filter(Boolean);
  if (!configured.length) return null;
  const identities = configured.map(({ connectionString }) => identity(connectionString));
  if (identities.some((id) => id === null)) {
    throw new Error("Invalid preview database URL.");
  }
  if (new Set(identities).size > 1) {
    throw new Error("Preview application and migration URLs must target the same database.");
  }
  const legacy = standard.map((name) => identity(env[name])).filter(Boolean);
  if (identities.some((id) => legacy.includes(id))) {
    throw new Error("Preview database must not match the existing shared database.");
  }
  return first(env, migrate ? [...preview].reverse() : preview);
}
