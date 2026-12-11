#!/usr/bin/env tsx
/**
 * Secure Admin Promotion CLI (Server-side only)
 *
 * Usage:
 *   npx tsx scripts/create-admin.ts <user-email> --confirm-promote
 *
 * Requires DATABASE_URL in .env.local and the target user must have already signed in
 * via Google OAuth (or registered) so their User row exists in PostgreSQL.
 */
import { PrismaClient } from "@prisma/client";
import { buildRuntimeDatabaseUrl } from "../src/lib/authRules.ts";
import { ensureServerEnvLoaded, getDatabaseConfigStatus } from "../src/lib/envServer.ts";

async function main() {
  ensureServerEnvLoaded();
  const dbStatus = getDatabaseConfigStatus();
  if (!dbStatus.configured) {
    console.error(`[create-admin] ${dbStatus.message}`);
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const emailArg = args.find((a) => !a.startsWith("--"));
  const confirmed = args.includes("--confirm-promote");

  if (!emailArg || !confirmed) {
    console.error("Usage: npx tsx scripts/create-admin.ts <user-email> --confirm-promote");
    console.error("Both an email address and --confirm-promote flag are required.");
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();
  const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);
  const prisma = new PrismaClient(runtimeUrl ? { datasourceUrl: runtimeUrl } : undefined);

  try {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, role: true },
    });

    if (!existing) {
      console.error(`[create-admin] No user found in PostgreSQL with email "${email}".`);
      console.error("Sign in once via Google SSO first, then re-run this promotion command.");
      process.exit(1);
    }

    if (existing.role === "ADMIN") {
      console.log(`[create-admin] User ${existing.email} (${existing.name}) is already an ADMIN.`);
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: existing.id },
        data: { role: "ADMIN" },
        select: { id: true, email: true, name: true, role: true },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: user.id,
          action: "PROMOTE_ADMIN_CLI",
          targetType: "User",
          targetId: user.id,
          details: { email: user.email, previousRole: existing.role, newRole: "ADMIN" },
        },
      });

      return user;
    });

    console.log(`[create-admin] Promoted ${updated.email} (${updated.name}) to role ADMIN.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[create-admin] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
