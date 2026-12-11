import { PrismaClient } from "@prisma/client";
import { buildRuntimeDatabaseUrl, isTransientPrismaConnectionError } from "./authRules.ts";
import { ensureServerEnvLoaded, getDatabaseConfigStatus } from "./envServer.ts";

ensureServerEnvLoaded();

function delayMs(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export async function withPrismaRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= maxRetries || !isTransientPrismaConnectionError(error)) {
        throw error;
      }
      attempt += 1;
      await delayMs(attempt === 1 ? 150 : 400);
    }
  }
}

function createResilientPrismaClient() {
  const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);
  const baseClient = new PrismaClient({
    ...(runtimeUrl ? { datasourceUrl: runtimeUrl } : {}),
    log: [
      { emit: "event", level: "error" },
      { emit: "stdout", level: "warn" },
    ],
  });

  baseClient.$on("error", (event) => {
    if (isTransientPrismaConnectionError(event.message)) {
      // Idle Neon/PgBouncer TLS sockets reset after compute suspension or pool idle eviction;
      // the query extension automatically retries on a fresh connection without noisy stderr crashes.
      return;
    }
    console.error("[prisma]", event.message);
  });

  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          return withPrismaRetry(() => query(args));
        },
      },
    },
  });
}

type ResilientPrismaClient = ReturnType<typeof createResilientPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prismaClient?: ResilientPrismaClient;
};

const EXPECTED_TABLES = [
  "users",
  "accounts",
  "sessions",
  "verification_tokens",
  "corporations",
  "wards",
  "ewaste_bins",
  "bin_fill_readings",
  "collection_centres",
  "authorized_recyclers",
  "dwcc_centres",
  "proposed_collection_points",
  "pickup_requests",
  "bin_reports",
  "rewards",
  "user_rewards",
  "reward_transactions",
  "location_sources",
  "data_import_logs",
  "admin_audit_logs",
];

export function getPrisma(): ResilientPrismaClient | null {
  const status = getDatabaseConfigStatus();
  if (!status.configured) {
    return null;
  }

  if (!globalForPrisma.prismaClient) {
    globalForPrisma.prismaClient = createResilientPrismaClient();
  }

  return globalForPrisma.prismaClient;
}

export async function probeDatabaseConnection() {
  const status = getDatabaseConfigStatus();
  if (!status.configured) {
    return {
      configured: false,
      connected: false,
      status: status.status,
      isNeon: false,
      sslConfigured: false,
      isPooled: false,
      message: status.message,
      serverVersion: null as string | null,
      tablesReady: false,
      missingTables: EXPECTED_TABLES,
      appliedMigrations: [] as string[],
      counts: null as Record<string, number> | null,
    };
  }

  const prisma = getPrisma();
  if (!prisma) {
    return {
      configured: false,
      connected: false,
      status: "missing" as const,
      isNeon: Boolean(status.isNeon),
      sslConfigured: Boolean(status.sslConfigured),
      isPooled: Boolean(status.isPooled),
      message: "PostgreSQL client unavailable.",
      serverVersion: null,
      tablesReady: false,
      missingTables: EXPECTED_TABLES,
      appliedMigrations: [] as string[],
      counts: null,
    };
  }

  try {
    const versionRows = await withPrismaRetry(
      () => prisma.$queryRaw<Array<{ version: string }>>`SELECT version() AS version`
    );
    const serverVersion = versionRows[0]?.version ?? "PostgreSQL";

    const tableRows = await withPrismaRetry(
      () => prisma.$queryRaw<Array<{ table_name: string }>>`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      `
    );
    const existingTables = new Set(tableRows.map((r) => r.table_name));
    const missingTables = EXPECTED_TABLES.filter((t) => !existingTables.has(t));

    let appliedMigrations: string[] = [];
    if (existingTables.has("_prisma_migrations")) {
      const migrationRows = await withPrismaRetry(
        () => prisma.$queryRaw<Array<{ migration_name: string }>>`
          SELECT migration_name
          FROM "_prisma_migrations"
          WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
          ORDER BY started_at ASC
        `
      );
      appliedMigrations = migrationRows.map((m) => m.migration_name);
    }

    if (missingTables.length > 0) {
      return {
        configured: true,
        connected: true,
        status: "needs_migration" as const,
        isNeon: Boolean(status.isNeon),
        sslConfigured: Boolean(status.sslConfigured),
        isPooled: Boolean(status.isPooled),
        message: `Connected to PostgreSQL, but ${missingTables.length} schema tables are missing. Run \`npm run db:migrate\`.`,
        serverVersion,
        tablesReady: false,
        missingTables,
        appliedMigrations,
        counts: null,
      };
    }

    const [
      corporations,
      wards,
      bins,
      fillReadings,
      centres,
      recyclers,
      dwccs,
      proposedPoints,
      locationSources,
      importLogs,
      users,
      pickups,
      reports,
    ] = await Promise.all([
      prisma.corporation.count(),
      prisma.ward.count(),
      prisma.ewasteBin.count(),
      prisma.binFillReading.count(),
      prisma.collectionCentre.count(),
      prisma.authorizedRecycler.count(),
      prisma.dwccCentre.count(),
      prisma.proposedCollectionPoint.count(),
      prisma.locationSource.count(),
      prisma.dataImportLog.count(),
      prisma.user.count(),
      prisma.pickupRequest.count(),
      prisma.binReport.count(),
    ]);

    return {
      configured: true,
      connected: true,
      status: "ready" as const,
      isNeon: Boolean(status.isNeon),
      sslConfigured: Boolean(status.sslConfigured),
      isPooled: Boolean(status.isPooled),
      message: status.isNeon
        ? "Live Neon PostgreSQL connection verified."
        : "Live PostgreSQL connection verified.",
      serverVersion,
      tablesReady: true,
      missingTables: [] as string[],
      appliedMigrations,
      counts: {
        corporations,
        wards,
        bins,
        fillReadings,
        centres,
        recyclers,
        dwccs,
        proposedPoints,
        locationSources,
        importLogs,
        users,
        pickups,
        reports,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not reach PostgreSQL database.";
    return {
      configured: true,
      connected: false,
      status: "unreachable" as const,
      isNeon: Boolean(status.isNeon),
      sslConfigured: Boolean(status.sslConfigured),
      isPooled: Boolean(status.isPooled),
      message:
        status.isNeon && !status.sslConfigured
          ? "Neon connection failed — ensure DATABASE_URL includes ?sslmode=require."
          : msg.includes("does not exist")
            ? "Connected to PostgreSQL, but schema tables are missing. Run `npm run db:migrate`."
            : "PostgreSQL connection failed. Check DATABASE_URL and ensure PostgreSQL/Neon is reachable.",
      serverVersion: null,
      tablesReady: false,
      missingTables: EXPECTED_TABLES,
      appliedMigrations: [] as string[],
      counts: null,
    };
  }
}
