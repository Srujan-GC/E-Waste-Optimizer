import { PrismaClient } from "@prisma/client";
import { ensureServerEnvLoaded, getDatabaseConfigStatus } from "./envServer.ts";

ensureServerEnvLoaded();

const globalForPrisma = globalThis as unknown as {
  prismaClient?: PrismaClient;
};

export function getPrisma(): PrismaClient | null {
  const status = getDatabaseConfigStatus();
  if (!status.configured) {
    return null;
  }

  if (!globalForPrisma.prismaClient) {
    globalForPrisma.prismaClient = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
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
      message: status.message,
      serverVersion: null as string | null,
      tablesReady: false,
      counts: null as Record<string, number> | null,
    };
  }

  const prisma = getPrisma();
  if (!prisma) {
    return {
      configured: false,
      connected: false,
      status: "missing" as const,
      message: "PostgreSQL client unavailable.",
      serverVersion: null,
      tablesReady: false,
      counts: null,
    };
  }

  try {
    const versionRows = await prisma.$queryRaw<Array<{ version: string }>>`SELECT version() AS version`;
    const serverVersion = versionRows[0]?.version ?? "PostgreSQL";

    const [wards, bins, centres, recyclers, dwccs, proposedPoints, users, pickups, reports] =
      await Promise.all([
        prisma.ward.count(),
        prisma.ewasteBin.count(),
        prisma.collectionCentre.count(),
        prisma.authorizedRecycler.count(),
        prisma.dwccCentre.count(),
        prisma.proposedCollectionPoint.count(),
        prisma.user.count(),
        prisma.pickupRequest.count(),
        prisma.binReport.count(),
      ]);

    return {
      configured: true,
      connected: true,
      status: "ready" as const,
      message: "Live PostgreSQL connection verified.",
      serverVersion,
      tablesReady: true,
      counts: {
        wards,
        bins,
        centres,
        recyclers,
        dwccs,
        proposedPoints,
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
      message: msg.includes("does not exist")
        ? "Connected to PostgreSQL, but schema tables are missing. Run `npm run db:migrate`."
        : "PostgreSQL connection failed. Check DATABASE_URL and ensure PostgreSQL is running.",
      serverVersion: null,
      tablesReady: false,
      counts: null,
    };
  }
}
