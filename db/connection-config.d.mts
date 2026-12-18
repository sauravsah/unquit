export function selectDatabaseConnection(
  env: Readonly<Record<string, string | undefined>>,
  options?: { migrate?: boolean },
): { source: string; connectionString: string } | null;
