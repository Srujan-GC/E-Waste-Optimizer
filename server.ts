import fs from "node:fs";
import path from "node:path";
import express, { type Request } from "express";
import cookieParser from "cookie-parser";
import {
  ensureServerEnvLoaded,
  getDatabaseConfigStatus,
  getGoogleOAuthConfigStatus,
} from "./src/lib/envServer.ts";
import { getPrisma, probeDatabaseConnection } from "./src/lib/prisma.ts";
import { checkRateLimit } from "./src/lib/rateLimit.ts";
import {
  SESSION_COOKIE_NAME,
  buildGoogleAuthorizeUrl,
  createDbSession,
  getAuthenticatedProfile,
  handleGoogleOAuthCallback,
  hashPassword,
  probeGoogleOAuthConfig,
  requireAdmin,
  requireAuth,
  revokeSessionFromRequest,
  verifyPassword,
  type AuthenticatedRequest,
} from "./src/lib/authServer.ts";
import {
  evaluatePasswordStrength,
  extractUserProfileFields,
  isAllowedMutationOrigin,
  isValidEmail,
} from "./src/lib/authRules.ts";

ensureServerEnvLoaded();

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const PUBLIC_DATA_DIR = path.resolve(import.meta.dirname, "public", "data");

function isTrustedOrigin(req: Request): boolean {
  const allowedOrigins = new Set<string>();
  for (const candidate of [process.env.APP_URL, process.env.AUTH_URL]) {
    const raw = (candidate || "").trim();
    if (!raw) continue;
    try {
      allowedOrigins.add(new URL(raw).origin);
    } catch {
      // ignore malformed configured base URL
    }
  }
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.get("host")?.trim();
  if (host) {
    const proto = String(req.get("x-forwarded-proto") || req.protocol || "http")
      .split(",")[0]
      ?.trim()
      .toLowerCase();
    allowedOrigins.add(`${proto === "https" ? "https" : "http"}://${host}`);
  }

  return isAllowedMutationOrigin({
    originHeader: req.get("origin"),
    hasSessionCookie: Boolean(req.cookies?.[SESSION_COOKIE_NAME]),
    allowedOrigins,
  });
}

function getClientIp(req: Request): string {
  const forwarded = req.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function readJsonAsset<T>(filename: string, fallback: T): T {
  try {
    const filePath = path.join(PUBLIC_DATA_DIR, filename);
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function sanitizeImageDataUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return null;
  }
  if (trimmed.length > 2_200_000) {
    return null;
  }
  return trimmed;
}

function dbUnavailableMessage(): string {
  return (
    getDatabaseConfigStatus().message +
    " Configure DATABASE_URL in .env.local and run `npm run db:migrate && npm run db:import`."
  );
}

function serializeWardRow(row: {
  id: number;
  wardNumber: number;
  wardName: string;
  corporation: string;
  zone: string | null;
  division: string | null;
  subdivision: string | null;
  assemblyConstituency: string | null;
  population: number | null;
  area: string | null;
  centroidLatitude: number;
  centroidLongitude: number;
  boundaryGeojson: unknown;
  source: string;
  sourceUrl: string;
  lastUpdated: Date;
  bins: Array<{ fillLevel: number | null; verificationStatus: string }>;
  _count: {
    collectionCentres: number;
    recyclers: number;
    dwccCentres: number;
    proposedPoints: number;
  };
}) {
  const activeBins = row.bins.filter((b) => b.verificationStatus !== "HISTORICAL");
  const historicalBins = row.bins.filter((b) => b.verificationStatus === "HISTORICAL").length;
  const measured = activeBins.filter((b) => b.fillLevel != null && Number.isFinite(b.fillLevel));
  const avgFill =
    measured.length > 0
      ? Math.round(measured.reduce((sum, b) => sum + (b.fillLevel ?? 0), 0) / measured.length)
      : null;

  return {
    id: row.id,
    wardNumber: row.wardNumber,
    name: row.wardName,
    corporation: row.corporation,
    area: row.area || [row.zone, row.division, row.subdivision].filter(Boolean).join(" · "),
    zone: row.zone || undefined,
    division: row.division || undefined,
    subdivision: row.subdivision || undefined,
    assemblyConstituency: row.assemblyConstituency || undefined,
    population: row.population ?? null,
    centroidLat: row.centroidLatitude,
    centroidLng: row.centroidLongitude,
    boundaryGeojson: row.boundaryGeojson,
    source: row.source,
    sourceUrl: row.sourceUrl,
    lastUpdated: row.lastUpdated.toISOString(),
    bins: activeBins.length,
    historicalBins,
    fill: avgFill,
    centres: row._count.collectionCentres,
    recyclersCount: row._count.recyclers,
    dwccCount: row._count.dwccCentres,
    proposedCount: row._count.proposedPoints,
    hasVerifiedPublicBin: activeBins.some((b) => b.verificationStatus === "VERIFIED"),
  };
}

function serializeBinRow(b: {
  id: string;
  binCode: string | null;
  binName: string;
  wardId: number | null;
  wardNumber: number | null;
  wardName: string;
  corporation: string | null;
  address: string;
  locality: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  fillLevel: number | null;
  status: string;
  operationalStatus: string;
  verificationStatus: string;
  category: string;
  wasteTypes: string;
  installationDate: Date | null;
  measurementType: string | null;
  sensorId: string | null;
  measuredAt: Date | null;
  dataSource: string;
  sourceUrl: string | null;
  lastVerified: Date | null;
  confidence: string;
  notes: string | null;
  dedupHash: string | null;
  lastUpdated: Date;
  updatedBy: string;
}) {
  return {
    id: b.id,
    binCode: b.binCode,
    name: b.binName,
    wardId: b.wardId,
    wardNumber: b.wardNumber,
    wardName: b.wardName,
    corporation: b.corporation,
    address: b.address,
    locality: b.locality,
    pincode: b.pincode,
    lat: b.latitude,
    lng: b.longitude,
    fill: b.fillLevel,
    status: b.status,
    operationalStatus: b.operationalStatus,
    verificationStatus: b.verificationStatus,
    category: b.category,
    wasteTypes: b.wasteTypes,
    installationDate: b.installationDate ? b.installationDate.toISOString().slice(0, 10) : null,
    measurementType: b.measurementType,
    sensorId: b.sensorId,
    measuredAt: b.measuredAt ? b.measuredAt.toISOString() : null,
    dataSource: b.dataSource,
    sourceUrl: b.sourceUrl,
    lastVerified: b.lastVerified ? b.lastVerified.toISOString() : null,
    confidence: b.confidence,
    notes: b.notes,
    dedupHash: b.dedupHash || undefined,
    lastUpdated: b.lastUpdated.toISOString(),
    updatedBy: b.updatedBy,
  };
}

function serializeCentreRow(c: {
  id: string;
  centreName: string;
  address: string;
  locality: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  district: string | null;
  corporation: string | null;
  wardId: number | null;
  wardNumber: number | null;
  wardName: string | null;
  contactNumber: string | null;
  email: string | null;
  centreType: string;
  verificationStatus: string;
  operationalStatus: string;
  coordinateSource: string;
  source: string;
  sourceUrl: string | null;
  lastVerified: Date | null;
  confidence: string;
  notes: string | null;
  dedupHash: string;
}) {
  const verified =
    c.verificationStatus === "VERIFIED" ||
    c.verificationStatus === "verified_government" ||
    c.verificationStatus === "verified_cpcb";

  return {
    id: c.id,
    name: c.centreName,
    address: c.address,
    locality: c.locality,
    pincode: c.pincode,
    lat: c.latitude,
    lng: c.longitude,
    district: c.district,
    corporation: c.corporation,
    wardId: c.wardId,
    wardNumber: c.wardNumber,
    wardName: c.wardName,
    contactNumber: c.contactNumber,
    email: c.email,
    type: c.centreType,
    verified,
    verificationStatus: c.verificationStatus,
    operationalStatus: c.operationalStatus,
    facilityRole:
      c.verificationStatus === "unverified_listing" ? "unverified_business" : "collection_centre",
    coordinateSource: c.coordinateSource,
    source: c.source,
    sourceUrl: c.sourceUrl || undefined,
    lastVerified: c.lastVerified ? c.lastVerified.toISOString() : null,
    confidence: c.confidence,
    notes: c.notes,
    dedupHash: c.dedupHash,
  };
}

function serializeRecyclerRow(r: {
  id: string;
  recyclerCode: string | null;
  recyclerName: string;
  registeredAddress: string;
  locality: string | null;
  pincode: string | null;
  district: string | null;
  state: string;
  latitude: number | null;
  longitude: number | null;
  wardId: number | null;
  wardNumber: number | null;
  wardName: string | null;
  corporation: string | null;
  authorizationNumber: string | null;
  installedCapacityMta: number | null;
  contactNumber: string | null;
  email: string | null;
  registrationStatus: string;
  verificationStatus: string;
  authorizationSource: string;
  coordinateSource: string;
  sourceUrl: string;
  lastVerified: Date | null;
  confidence: string;
  dedupHash: string;
}) {
  return {
    id: r.id,
    recyclerCode: r.recyclerCode,
    recyclerName: r.recyclerName,
    registeredAddress: r.registeredAddress,
    locality: r.locality,
    pincode: r.pincode,
    district: r.district,
    state: r.state,
    latitude: r.latitude,
    longitude: r.longitude,
    wardId: r.wardId,
    wardNumber: r.wardNumber,
    wardName: r.wardName,
    corporation: r.corporation,
    authorizationNumber: r.authorizationNumber,
    installedCapacityMta: r.installedCapacityMta,
    contactNumber: r.contactNumber,
    email: r.email,
    registrationStatus: r.registrationStatus,
    verificationStatus: r.verificationStatus,
    authorizationSource: r.authorizationSource,
    coordinateSource: r.coordinateSource,
    sourceUrl: r.sourceUrl,
    lastVerified: r.lastVerified ? r.lastVerified.toISOString() : null,
    confidence: r.confidence,
    dedupHash: r.dedupHash,
  };
}

function serializeDwccRow(d: {
  id: string;
  dwccCode: string | null;
  centreName: string;
  address: string;
  locality: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  wardId: number | null;
  wardNumber: number | null;
  wardName: string | null;
  corporation: string | null;
  constituency: string | null;
  acceptsEwaste: boolean;
  ewasteRoutingNote: string | null;
  operationalStatus: string;
  verificationStatus: string;
  operatorName: string | null;
  contactNumber: string | null;
  dataSource: string;
  sourceUrl: string | null;
  lastVerified: Date | null;
  confidence: string;
  notes: string | null;
  dedupHash: string;
}) {
  return {
    id: d.id,
    dwccCode: d.dwccCode || d.id,
    name: d.centreName,
    address: d.address,
    locality: d.locality,
    pincode: d.pincode,
    lat: d.latitude,
    lng: d.longitude,
    wardId: d.wardId,
    wardNumber: d.wardNumber,
    wardName: d.wardName,
    corporation: d.corporation,
    constituency: d.constituency,
    acceptsEwaste: d.acceptsEwaste,
    ewasteRoutingNote: d.ewasteRoutingNote,
    operationalStatus: d.operationalStatus,
    verificationStatus: d.verificationStatus,
    operatorName: d.operatorName,
    contactNumber: d.contactNumber,
    dataSource: d.dataSource,
    sourceUrl: d.sourceUrl,
    lastVerified: d.lastVerified ? d.lastVerified.toISOString() : null,
    confidence: d.confidence,
    notes: d.notes,
    dedupHash: d.dedupHash,
  };
}

async function createServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(cookieParser());
  app.use(express.json({ limit: "3mb" }));

  // Origin CSRF guard for mutating API routes
  app.use("/api", (req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !isTrustedOrigin(req)) {
      res.status(403).json({ error: "Origin mismatch rejected." });
      return;
    }
    next();
  });

  // Rate limits for auth & mutation endpoints
  app.use("/api/auth", (req, res, next) => {
    if (req.path === "/me") {
      next();
      return;
    }
    const ip = getClientIp(req);
    const result = checkRateLimit(`auth:${ip}`, 40, 60_000);
    if (!result.allowed) {
      res.status(429).json({ error: "Too many authentication requests. Please wait a minute." });
      return;
    }
    next();
  });

  // ---------- HEALTH & DATABASE CHECK ----------

  app.get("/api/health", (_req, res) => {
    const db = getDatabaseConfigStatus();
    const oauth = getGoogleOAuthConfigStatus();
    const authConfigured = db.configured;
    const authMessage = !db.configured
      ? `${db.message} Add DATABASE_URL in .env.local and run PostgreSQL migrations to activate accounts and bookings.`
      : !oauth.configured
        ? `PostgreSQL ready. ${oauth.message}`
        : "PostgreSQL and Google OAuth configured.";

    res.json({
      ok: true,
      dbConfigured: db.configured,
      dbStatus: db.status,
      dbMessage: db.message,
      googleOAuthConfigured: oauth.configured,
      oauthStatus: oauth.status,
      oauthMessage: oauth.message,
      authConfigured,
      authMessage,
    });
  });

  app.get("/api/db/check", async (_req, res) => {
    const report = await probeDatabaseConnection();
    const httpStatus = !report.configured ? 503 : report.connected ? 200 : 502;
    res.status(httpStatus).json(report);
  });

  // ---------- AUTHENTICATION & GOOGLE OAUTH 2.0 ----------

  app.get("/api/auth/oauth-check", async (req, res) => {
    try {
      const report = await probeGoogleOAuthConfig(req);
      res.json(report);
    } catch {
      res.status(500).json({ error: "Could not probe Google OAuth token endpoint." });
    }
  });

  app.get("/api/auth/url", async (req, res) => {
    const dbStatus = getDatabaseConfigStatus();
    if (!dbStatus.configured) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const nextParam = typeof req.query.next === "string" ? req.query.next : "/dashboard";
      const { url } = await buildGoogleAuthorizeUrl(req, res, nextParam);
      res.json({ url });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : "Google OAuth credentials are not configured.",
      });
    }
  });

  app.get(["/api/auth/callback/google", "/api/auth/callback/google/"], async (req, res) => {
    await handleGoogleOAuthCallback(req, res);
  });

  app.post("/api/auth/register", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const wardName =
      typeof req.body?.wardName === "string" && req.body.wardName.trim()
        ? req.body.wardName.trim()
        : "Bengaluru";
    const corporation =
      typeof req.body?.corporation === "string" && req.body.corporation.trim()
        ? req.body.corporation.trim()
        : null;

    if (fullName.length < 2) {
      res.status(400).json({ error: "Full name must be at least 2 characters." });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    const strength = evaluatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({
        error: "Password must be at least 8 characters and include an uppercase letter and a number.",
      });
      return;
    }

    try {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        res.status(409).json({
          error: "An account with this email already exists. Try signing in or use Google SSO.",
        });
        return;
      }

      const matchedWard = await prisma.ward.findFirst({
        where: { wardName: { equals: wardName, mode: "insensitive" } },
      });

      const passwordHash = await hashPassword(password);
      // Role is ALWAYS forced to RESIDENT during self-registration
      const created = await prisma.user.create({
        data: {
          name: fullName,
          email,
          passwordHash,
          role: "RESIDENT",
          wardName: matchedWard?.wardName || wardName,
          wardNumber: matchedWard?.wardNumber ?? null,
          corporation: matchedWard?.corporation ?? corporation,
          ecoPoints: 0,
          provider: "credentials",
          emailVerified: new Date(),
        },
      });

      await createDbSession(req, res, created.id);
      const profile = extractUserProfileFields(created);
      res.status(201).json({
        user: profile,
        requiresEmailVerification: false,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Could not complete registration.",
      });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: "Valid email and password are required." });
      return;
    }

    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }
      if (!user.passwordHash) {
        res.status(401).json({
          error: "This account uses Google Sign-In. Click 'Continue with Google' to sign in.",
        });
        return;
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      await createDbSession(req, res, user.id);
      res.json({ user: extractUserProfileFields(user) });
    } catch {
      res.status(500).json({ error: "Authentication failed." });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    res.status(501).json({
      error:
        "Password reset emails require an outbound SMTP relay. Sign in with Google SSO or ask an administrator to assist if you cannot access your password.",
    });
  });

  app.post("/api/auth/password", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({
        error: "Password must be at least 8 characters and include an uppercase letter and a number.",
      });
      return;
    }

    try {
      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({
        where: { id: req.authUser.id },
        data: { passwordHash },
      });
      res.json({ updated: true });
    } catch {
      res.status(500).json({ error: "Failed to update password." });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      await revokeSessionFromRequest(req, res);
      res.json({ signedOut: true });
    } catch {
      res.status(500).json({ error: "Failed to clear server session." });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    const dbStatus = getDatabaseConfigStatus();
    if (!dbStatus.configured) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const user = await getAuthenticatedProfile(req);
      if (!user) {
        res.status(401).json({ error: "Not authenticated." });
        return;
      }
      res.json({ user });
    } catch {
      res.status(500).json({ error: "Failed to verify current session." });
    }
  });

  app.patch("/api/profile", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
    const phoneNumber = typeof req.body?.phoneNumber === "string" ? req.body.phoneNumber.trim() : "";
    const wardName =
      typeof req.body?.wardName === "string" && req.body.wardName.trim()
        ? req.body.wardName.trim()
        : "Bengaluru";
    const corporation =
      typeof req.body?.corporation === "string" && req.body.corporation.trim()
        ? req.body.corporation.trim()
        : null;
    const wardNumber =
      req.body?.wardNumber != null && Number.isFinite(Number(req.body.wardNumber))
        ? Number(req.body.wardNumber)
        : null;

    if (fullName.length < 2) {
      res.status(400).json({ error: "Full name must be at least 2 characters." });
      return;
    }

    try {
      // Strictly whitelist user-editable fields; role & ecoPoints can NEVER be edited by client
      const updated = await prisma.user.update({
        where: { id: req.authUser.id },
        data: {
          name: fullName,
          phoneNumber,
          wardName,
          wardNumber,
          corporation,
        },
      });
      res.json({ user: extractUserProfileFields(updated) });
    } catch {
      res.status(500).json({ error: "Could not update profile." });
    }
  });

  app.post("/api/account/delete", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const confirmation =
      typeof req.body?.confirmation === "string" ? req.body.confirmation.trim() : "";
    if (confirmation !== "DELETE MY ACCOUNT") {
      res.status(400).json({ error: 'Type "DELETE MY ACCOUNT" to confirm account deletion.' });
      return;
    }
    try {
      await prisma.user.delete({ where: { id: req.authUser.id } });
      await revokeSessionFromRequest(req, res);
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: "Failed to delete account." });
    }
  });

  // ---------- PUBLIC BENGALURU GIS READ ENDPOINTS ----------

  app.get("/api/wards", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.ward.findMany({
          orderBy: { wardNumber: "asc" },
          include: {
            bins: { select: { fillLevel: true, verificationStatus: true } },
            _count: {
              select: {
                collectionCentres: true,
                recyclers: true,
                dwccCentres: true,
                proposedPoints: true,
              },
            },
          },
        });
        if (rows.length > 0) {
          res.json(rows.map(serializeWardRow));
          return;
        }
      } catch {
        // Fallback cleanly if PostgreSQL tables aren't migrated/seeded yet
      }
    }
    res.json(readJsonAsset("gba-wards-2025.json", []));
  });

  app.get("/api/bins", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.ewasteBin.findMany({
          orderBy: { createdAt: "asc" },
        });
        if (rows.length > 0) {
          res.json(rows.map(serializeBinRow));
          return;
        }
      } catch {
        // Fallback to real static dataset
      }
    }
    res.json(readJsonAsset("real-ewaste-bins.json", []));
  });

  app.get("/api/bins/:id/readings", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.json([]);
      return;
    }
    try {
      const readings = await prisma.binFillReading.findMany({
        where: { binId: String(req.params.id) },
        orderBy: { measuredAt: "desc" },
        take: 50,
      });
      res.json(
        readings.map((r) => ({
          id: r.id,
          binId: r.binId,
          binCode: r.binCode,
          fillPercentage: r.fillPercentage,
          measurementType: r.measurementType,
          sensorId: r.sensorId,
          measuredAt: r.measuredAt.toISOString(),
          dataSource: r.dataSource,
          verifiedBy: r.verifiedBy,
          verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
          confidence: r.confidence,
          notes: r.notes,
        }))
      );
    } catch {
      res.json([]);
    }
  });

  app.get("/api/centres", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.collectionCentre.findMany({
          orderBy: { centreName: "asc" },
        });
        if (rows.length > 0) {
          res.json(rows.map(serializeCentreRow));
          return;
        }
      } catch {
        // Fallback to static verified JSON
      }
    }
    res.json(readJsonAsset("kspcb-collection-centres.json", []));
  });

  app.get("/api/recyclers", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.authorizedRecycler.findMany({
          orderBy: { recyclerName: "asc" },
        });
        if (rows.length > 0) {
          res.json(rows.map(serializeRecyclerRow));
          return;
        }
      } catch {
        // Fallback to static verified JSON
      }
    }
    res.json(readJsonAsset("cpcb-recyclers-ka.json", []));
  });

  app.get("/api/dwccs", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.dwccCentre.findMany({
          orderBy: { centreName: "asc" },
        });
        if (rows.length > 0) {
          res.json(rows.map(serializeDwccRow));
          return;
        }
      } catch {
        // Fallback to static verified JSON
      }
    }
    res.json(readJsonAsset("dwcc-centres.json", []));
  });

  app.get("/api/proposed-points", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.proposedCollectionPoint.findMany({
          orderBy: { createdAt: "desc" },
        });
        if (rows.length > 0) {
          res.json(
            rows.map((p) => ({
              id: p.id,
              proposalCode: p.proposalCode || p.id,
              pointName: p.pointName,
              proposedAddress: p.proposedAddress || "",
              locality: p.locality,
              pincode: p.pincode,
              lat: p.latitude,
              lng: p.longitude,
              wardId: p.wardId,
              wardNumber: p.wardNumber,
              wardName: p.wardName,
              corporation: p.corporation,
              category: p.category,
              rationale: p.rationale || "",
              status: p.status,
              dataSource: p.dataSource,
              sourceUrl: p.sourceUrl,
              proposedBy: p.proposedBy,
              createdAt: p.createdAt.toISOString(),
            }))
          );
          return;
        }
      } catch {
        // Fallback
      }
    }
    res.json(readJsonAsset("proposed-collection-points.json", []));
  });

  app.get("/api/location-sources", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.locationSource.findMany({
          orderBy: { sourceName: "asc" },
        });
        if (rows.length > 0) {
          res.json(
            rows.map((s) => ({
              id: s.id,
              sourceKey: s.sourceKey,
              sourceName: s.sourceName,
              publisher: s.publisher,
              sourceType: s.sourceType,
              sourceUrl: s.sourceUrl || "",
              accessStatus: s.accessStatus,
              recordsCount: s.recordsCount,
              verificationNotes: s.verificationNotes || "",
              lastCheckedAt: s.lastCheckedAt.toISOString(),
            }))
          );
          return;
        }
      } catch {
        // Fallback
      }
    }
    res.json(readJsonAsset("location-sources.json", []));
  });

  app.get("/api/import-logs", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.dataImportLog.findMany({
          orderBy: { importDate: "desc" },
          take: 50,
        });
        if (rows.length > 0) {
          res.json(
            rows.map((d) => ({
              id: d.id,
              datasetName: d.datasetName,
              sourceUrl: d.sourceUrl || "",
              importDate: d.importDate.toISOString(),
              recordsImported: d.recordsImported,
              recordsUpdated: d.recordsUpdated,
              recordsRejected: d.recordsRejected,
              recordsDuplicate: d.recordsDuplicate,
              importStatus: d.importStatus,
              errorDetails: d.errorDetails,
            }))
          );
          return;
        }
      } catch {
        // Fallback
      }
    }
    res.json(readJsonAsset("import-audit.json", []));
  });

  app.get("/api/stats", async (_req, res) => {
    const prisma = getPrisma();
    if (prisma) {
      try {
        const [wards, bins, centres, recyclers, completedPickups] = await Promise.all([
          prisma.ward.count(),
          prisma.ewasteBin.count(),
          prisma.collectionCentre.count(),
          prisma.authorizedRecycler.count(),
          prisma.pickupRequest.count({ where: { status: "completed" } }),
        ]);
        if (wards > 0) {
          res.json({ wards, bins, centres, recyclers, completedPickups });
          return;
        }
      } catch {
        // Fallback cleanly to official counts from static JSON
      }
    }
    res.json({
      wards: readJsonAsset<unknown[]>("gba-wards-2025.json", []).length,
      bins: readJsonAsset<unknown[]>("real-ewaste-bins.json", []).length,
      centres: readJsonAsset<unknown[]>("kspcb-collection-centres.json", []).length,
      recyclers: readJsonAsset<unknown[]>("cpcb-recyclers-ka.json", []).length,
      completedPickups: 0,
    });
  });

  app.get("/api/rewards/leaderboard", async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.json([]);
      return;
    }
    try {
      const topUsers = await prisma.user.findMany({
        where: { ecoPoints: { gt: 0 } },
        orderBy: [{ ecoPoints: "desc" }, { updatedAt: "asc" }],
        take: 25,
        select: { name: true, wardName: true, ecoPoints: true },
      });
      res.json(
        topUsers.map((u) => ({
          resident: u.name || "Bengaluru Resident",
          ward: u.wardName || "Bengaluru",
          points: u.ecoPoints,
        }))
      );
    } catch {
      res.json([]);
    }
  });

  app.get("/api/rewards/catalog", async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.json([]);
      return;
    }
    try {
      const items = await prisma.rewardCatalog.findMany({
        where: { active: true },
        orderBy: { pointsCost: "asc" },
      });
      res.json(items);
    } catch {
      res.json([]);
    }
  });

  // ---------- USER / RESIDENT OPERATIONS ----------

  app.get("/api/rewards", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const txs = await prisma.rewardTransaction.findMany({
        where: { userId: req.authUser.id },
        orderBy: { createdAt: "desc" },
      });
      res.json(
        txs.map((t) => ({
          id: t.id,
          points: t.points,
          reason: t.reason,
          verified: t.verified,
          createdAt: t.createdAt.toISOString(),
        }))
      );
    } catch {
      res.status(500).json({ error: "Failed to load reward transactions." });
    }
  });

  app.post("/api/rewards/redeem", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const rewardId = typeof req.body?.rewardId === "string" ? req.body.rewardId.trim() : "";
    if (!rewardId) {
      res.status(400).json({ error: "rewardId is required." });
      return;
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const reward = await tx.rewardCatalog.findUnique({ where: { id: rewardId } });
        if (!reward || !reward.active) {
          throw new Error("Selected reward milestone is not available.");
        }
        const user = await tx.user.findUnique({ where: { id: req.authUser!.id } });
        if (!user || user.ecoPoints < reward.pointsCost) {
          throw new Error("Insufficient eco points to redeem this reward.");
        }
        await tx.user.update({
          where: { id: user.id },
          data: { ecoPoints: { decrement: reward.pointsCost } },
        });
        await tx.rewardTransaction.create({
          data: {
            userId: user.id,
            points: -reward.pointsCost,
            reason: `Redeemed: ${reward.title}`,
            referenceType: "reward_redemption",
            referenceId: reward.id,
            verified: true,
          },
        });
        return tx.userReward.create({
          data: {
            userId: user.id,
            rewardId: reward.id,
            pointsSpent: reward.pointsCost,
            status: "claimed",
          },
        });
      });
      res.status(201).json({ redemption: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Could not redeem reward." });
    }
  });

  app.get("/api/pickups", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const whereClause = req.authUser.role === "ADMIN" ? {} : { userId: req.authUser.id };
      const rows = await prisma.pickupRequest.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
      });
      res.json(
        rows.map((row) => ({
          id: row.id,
          userId: row.userId,
          userEmail: row.userEmail || undefined,
          residentName: row.residentName,
          phone: row.phone,
          address: row.address,
          lat: row.latitude,
          lng: row.longitude,
          wardId: row.wardId,
          wardName: row.wardName,
          corporation: row.corporation,
          wasteCategory: row.wasteCategory,
          preferredDate: row.preferredDate || "",
          preferredTimeSlot: row.preferredTimeSlot || undefined,
          notes: row.notes,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        }))
      );
    } catch {
      res.status(500).json({ error: "Failed to fetch pickup requests." });
    }
  });

  app.post("/api/pickups", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const rate = checkRateLimit(`pickup:${getClientIp(req)}`, 20, 60_000);
    if (!rate.allowed) {
      res.status(429).json({ error: "Too many pickup requests. Please try again shortly." });
      return;
    }

    const authUser = await getAuthenticatedProfile(req);
    const residentName =
      typeof req.body?.residentName === "string" ? req.body.residentName.trim() : "";
    const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
    const address = typeof req.body?.address === "string" ? req.body.address.trim() : "";
    const wardName = typeof req.body?.wardName === "string" ? req.body.wardName.trim() : "";
    const corporation =
      typeof req.body?.corporation === "string" ? req.body.corporation.trim() : null;
    const wasteCategory =
      typeof req.body?.wasteCategory === "string" && req.body.wasteCategory.trim()
        ? req.body.wasteCategory.trim()
        : "Small electronics";
    const preferredDate =
      typeof req.body?.preferredDate === "string" ? req.body.preferredDate.trim() : "";
    const preferredTimeSlot =
      typeof req.body?.preferredTimeSlot === "string" ? req.body.preferredTimeSlot.trim() : "";
    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
    const lat = req.body?.lat != null ? Number(req.body.lat) : null;
    const lng = req.body?.lng != null ? Number(req.body.lng) : null;

    if (residentName.length < 2 || phone.length < 6 || address.length < 5 || !wardName) {
      res.status(400).json({ error: "Resident name, phone, address, and ward name are required." });
      return;
    }

    if (
      (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
      (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180))
    ) {
      res.status(400).json({ error: "Invalid GPS coordinates provided." });
      return;
    }

    try {
      const matchedWard = await prisma.ward.findFirst({
        where: { wardName: { equals: wardName, mode: "insensitive" } },
      });

      const created = await prisma.pickupRequest.create({
        data: {
          userId: authUser?.id ?? null,
          userEmail: authUser?.email ?? null,
          residentName,
          phone,
          address,
          latitude: lat,
          longitude: lng,
          wardId: matchedWard?.id ?? null,
          wardName: matchedWard?.wardName || wardName,
          corporation: matchedWard?.corporation ?? corporation,
          wasteCategory,
          preferredDate: preferredDate || null,
          preferredTimeSlot: preferredTimeSlot || null,
          notes,
          status: "pending",
        },
      });

      res.status(201).json({
        id: created.id,
        message: "Pickup request confirmed and saved to PostgreSQL.",
      });
    } catch {
      res.status(500).json({ error: "Could not save pickup request to PostgreSQL." });
    }
  });

  app.get("/api/reports", requireAuth, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const whereClause = req.authUser.role === "ADMIN" ? {} : { userId: req.authUser.id };
      const rows = await prisma.binReport.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
      });
      res.json(
        rows.map((row) => ({
          id: row.id,
          userId: row.userId,
          reporterEmail: row.reporterEmail || undefined,
          binId: row.binId,
          wardName: row.wardName,
          binLocation: row.binLocation,
          reportedFill: row.reportedFill,
          wasteType: row.wasteType,
          notes: row.notes,
          photoDataUrl: row.photoUrl,
          reviewStatus: row.reviewStatus,
          createdAt: row.createdAt.toISOString(),
        }))
      );
    } catch {
      res.status(500).json({ error: "Failed to fetch bin reports." });
    }
  });

  app.post("/api/reports", async (req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const rate = checkRateLimit(`report:${getClientIp(req)}`, 20, 60_000);
    if (!rate.allowed) {
      res.status(429).json({ error: "Too many bin reports submitted. Please try again shortly." });
      return;
    }

    const authUser = await getAuthenticatedProfile(req);
    const rawBinId = typeof req.body?.binId === "string" && req.body.binId.trim() ? req.body.binId.trim() : null;
    const wardName = typeof req.body?.wardName === "string" ? req.body.wardName.trim() : "";
    const binLocation = typeof req.body?.binLocation === "string" ? req.body.binLocation.trim() : "";
    const reportedFill = Number(req.body?.reportedFill);
    const wasteType =
      typeof req.body?.wasteType === "string" && req.body.wasteType.trim()
        ? req.body.wasteType.trim()
        : "Mixed e-waste";
    const notes = typeof req.body?.notes === "string" ? req.body.notes.trim() : "";
    const photoUrl = sanitizeImageDataUrl(req.body?.photoDataUrl);

    if (!wardName || !binLocation || !Number.isFinite(reportedFill) || reportedFill < 0 || reportedFill > 100) {
      res.status(400).json({ error: "Ward name, bin location, and valid fill percentage (0-100) are required." });
      return;
    }

    try {
      let validBinId: string | null = null;
      if (rawBinId) {
        const exists = await prisma.ewasteBin.findUnique({ where: { id: rawBinId }, select: { id: true } });
        validBinId = exists?.id ?? null;
      }

      const created = await prisma.binReport.create({
        data: {
          userId: authUser?.id ?? null,
          reporterEmail: authUser?.email ?? null,
          binId: validBinId,
          wardName,
          binLocation,
          reportedFill: Math.round(reportedFill),
          wasteType,
          photoUrl,
          notes,
          reviewStatus: "pending",
        },
      });

      res.status(201).json({
        id: created.id,
        message: "Bin report saved to PostgreSQL for administrator verification.",
      });
    } catch {
      res.status(500).json({ error: "Could not save bin report to PostgreSQL." });
    }
  });

  // ---------- ADMINISTRATOR OPERATIONS (STRICT RBAC + AUDIT LOGS) ----------

  app.get("/api/admin/status", requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({
      authorized: true,
      role: "ADMIN",
      userId: req.authUser?.id,
    });
  });

  app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const [
        totalUsers,
        adminUsers,
        totalBins,
        binsNeedingPickup,
        pendingReports,
        totalReports,
        totalPickups,
        pendingPickups,
        scheduledPickups,
        completedPickups,
        cancelledPickups,
        totalCentres,
        verifiedCentres,
        totalRecyclers,
        totalWards,
        totalDwccs,
        totalAuditLogs,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: "ADMIN" } }),
        prisma.ewasteBin.count(),
        prisma.ewasteBin.count({
          where: {
            OR: [{ status: "needs_pickup" }, { fillLevel: { gte: 80 } }],
          },
        }),
        prisma.binReport.count({ where: { reviewStatus: "pending" } }),
        prisma.binReport.count(),
        prisma.pickupRequest.count(),
        prisma.pickupRequest.count({ where: { status: "pending" } }),
        prisma.pickupRequest.count({ where: { status: "scheduled" } }),
        prisma.pickupRequest.count({ where: { status: "completed" } }),
        prisma.pickupRequest.count({ where: { status: "cancelled" } }),
        prisma.collectionCentre.count(),
        prisma.collectionCentre.count({
          where: {
            verificationStatus: {
              in: ["VERIFIED", "verified_government", "verified_cpcb"],
            },
          },
        }),
        prisma.authorizedRecycler.count(),
        prisma.ward.count(),
        prisma.dwccCentre.count(),
        prisma.adminAuditLog.count(),
      ]);

      res.json({
        totalUsers,
        adminUsers,
        totalBins,
        binsNeedingPickup,
        pendingReports,
        totalReports,
        totalPickups,
        pendingPickups,
        scheduledPickups,
        completedPickups,
        cancelledPickups,
        totalCentres,
        verifiedCentres,
        totalRecyclers,
        totalWards,
        totalDwccs,
        totalAuditLogs,
      });
    } catch {
      res.status(500).json({ error: "Failed to load admin overview metrics." });
    }
  });

  app.get("/api/admin/users", requireAdmin, async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const users = await prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          wardName: true,
          corporation: true,
          ecoPoints: true,
          provider: true,
          emailVerified: true,
          createdAt: true,
          _count: {
            select: {
              pickupRequests: true,
              binReports: true,
            },
          },
        },
      });
      res.json(
        users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          wardName: u.wardName,
          corporation: u.corporation,
          ecoPoints: u.ecoPoints,
          provider: u.provider,
          emailVerified: Boolean(u.emailVerified),
          pickupsCount: u._count.pickupRequests,
          reportsCount: u._count.binReports,
          createdAt: u.createdAt.toISOString(),
        }))
      );
    } catch {
      res.status(500).json({ error: "Failed to load registered users." });
    }
  });

  app.get("/api/admin/audit-logs", requireAdmin, async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    try {
      const logs = await prisma.adminAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 150,
        include: {
          adminUser: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      });
      res.json(
        logs.map((log) => ({
          id: log.id,
          adminUserId: log.adminUserId,
          adminName: log.adminUser?.name || "System / CLI",
          adminEmail: log.adminUser?.email || null,
          action: log.action,
          targetType: log.targetType,
          targetId: log.targetId,
          details: log.details,
          createdAt: log.createdAt.toISOString(),
        }))
      );
    } catch {
      res.status(500).json({ error: "Failed to load admin audit logs." });
    }
  });

  app.get("/api/admin/reports", requireAdmin, async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const rows = await prisma.binReport.findMany({ orderBy: { createdAt: "desc" } });
    res.json(
      rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        reporterEmail: row.reporterEmail || undefined,
        binId: row.binId,
        wardName: row.wardName,
        binLocation: row.binLocation,
        reportedFill: row.reportedFill,
        wasteType: row.wasteType,
        notes: row.notes,
        photoDataUrl: row.photoUrl,
        reviewStatus: row.reviewStatus,
        createdAt: row.createdAt.toISOString(),
      }))
    );
  });

  app.get("/api/admin/pickups", requireAdmin, async (_req, res) => {
    const prisma = getPrisma();
    if (!prisma) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const rows = await prisma.pickupRequest.findMany({ orderBy: { createdAt: "desc" } });
    res.json(
      rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        userEmail: row.userEmail || undefined,
        residentName: row.residentName,
        phone: row.phone,
        address: row.address,
        lat: row.latitude,
        lng: row.longitude,
        wardId: row.wardId,
        wardName: row.wardName,
        corporation: row.corporation,
        wasteCategory: row.wasteCategory,
        preferredDate: row.preferredDate || "",
        preferredTimeSlot: row.preferredTimeSlot || undefined,
        notes: row.notes,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      }))
    );
  });

  app.post("/api/admin/wards", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const corporation =
      typeof req.body?.corporation === "string" ? req.body.corporation.trim() : "";
    const area = typeof req.body?.area === "string" ? req.body.area.trim() : "";
    const wardNumber =
      req.body?.wardNumber != null && Number.isFinite(Number(req.body.wardNumber))
        ? Number(req.body.wardNumber)
        : Math.floor(1000 + (Date.now() % 9000));

    if (!name || !corporation) {
      res.status(400).json({ error: "Ward name and corporation are required." });
      return;
    }

    try {
      const corpRow = await prisma.corporation.findFirst({
        where: { name: { equals: corporation, mode: "insensitive" } },
      });
      const created = await prisma.ward.create({
        data: {
          wardNumber,
          wardName: name,
          corporationId: corpRow?.id ?? null,
          corporation,
          area: area || corporation,
          centroidLatitude: 12.9716,
          centroidLongitude: 77.5946,
          boundaryGeojson: { type: "Point", coordinates: [77.5946, 12.9716] },
          source: "Administrator Manual Entry",
        },
        include: {
          bins: { select: { fillLevel: true, verificationStatus: true } },
          _count: {
            select: {
              collectionCentres: true,
              recyclers: true,
              dwccCentres: true,
              proposedPoints: true,
            },
          },
        },
      });
      await prisma.adminAuditLog.create({
        data: {
          adminUserId: req.authUser.id,
          action: "CREATE_WARD",
          targetType: "ward",
          targetId: String(created.id),
          details: { wardName: name, corporation },
        },
      });
      res.status(201).json(serializeWardRow(created));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "Could not create ward." });
    }
  });

  app.delete("/api/admin/wards/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: "Invalid ward id." });
      return;
    }
    try {
      await prisma.ward.delete({ where: { id } });
      await prisma.adminAuditLog.create({
        data: {
          adminUserId: req.authUser.id,
          action: "DELETE_WARD",
          targetType: "ward",
          targetId: String(id),
        },
      });
      res.status(204).send();
    } catch {
      res.status(404).json({ error: "Ward not found or cannot be deleted." });
    }
  });

  app.post("/api/bins", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const wardName = typeof req.body?.wardName === "string" ? req.body.wardName.trim() : "";
    const address = typeof req.body?.address === "string" ? req.body.address.trim() : "";
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const fill = req.body?.fill != null ? Number(req.body.fill) : null;
    const status = typeof req.body?.status === "string" ? req.body.status : "active";
    const wasteTypes =
      typeof req.body?.wasteTypes === "string" && req.body.wasteTypes.trim()
        ? req.body.wasteTypes.trim()
        : "Mixed household e-waste";

    if (!name || !wardName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: "Bin name, ward name, and valid coordinates are required." });
      return;
    }

    const matchedWard = await prisma.ward.findFirst({
      where: { wardName: { equals: wardName, mode: "insensitive" } },
    });

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const bin = await tx.ewasteBin.create({
        data: {
          binCode: `ADMIN-BIN-${Date.now()}`,
          binName: name,
          wardId: matchedWard?.id ?? null,
          wardNumber: matchedWard?.wardNumber ?? null,
          wardName: matchedWard?.wardName || wardName,
          corporation: matchedWard?.corporation ?? null,
          address: address || wardName,
          latitude: lat,
          longitude: lng,
          fillLevel: fill != null ? Math.round(fill) : null,
          status,
          operationalStatus: status === "maintenance" ? "maintenance" : "operational",
          verificationStatus: "VERIFIED",
          wasteTypes,
          measurementType: fill != null ? "admin_inspection" : null,
          measuredAt: fill != null ? now : null,
          dataSource: "Admin Map Entry",
          lastVerified: now,
          confidence: "high",
          updatedBy: req.authUser!.fullName,
        },
      });
      if (fill != null) {
        await tx.binFillReading.create({
          data: {
            binId: bin.id,
            binCode: bin.binCode,
            fillPercentage: Math.round(fill),
            measurementType: "admin_inspection",
            measuredAt: now,
            dataSource: "Admin Map Entry",
            verifiedBy: req.authUser!.fullName,
            verifiedAt: now,
            confidence: "high",
          },
        });
      }
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.authUser!.id,
          action: "CREATE_BIN",
          targetType: "ewaste_bin",
          targetId: bin.id,
          details: { name, wardName, lat, lng },
        },
      });
      return bin;
    });

    res.status(201).json(serializeBinRow(created));
  });

  app.patch("/api/bins/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }

    const binId = String(req.params.id);
    const existing = await prisma.ewasteBin.findUnique({ where: { id: binId } });
    if (!existing) {
      res.status(404).json({ error: "Bin not found." });
      return;
    }

    const nextFill =
      req.body?.fill !== undefined
        ? req.body.fill != null
          ? Math.round(Number(req.body.fill))
          : null
        : existing.fillLevel;
    const nextStatus =
      typeof req.body?.status === "string"
        ? req.body.status
        : nextFill != null && nextFill >= 80
          ? "needs_pickup"
          : existing.status === "maintenance"
            ? "maintenance"
            : "active";
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.ewasteBin.update({
        where: { id: binId },
        data: {
          binName: typeof req.body?.name === "string" ? req.body.name.trim() : existing.binName,
          wardName: typeof req.body?.wardName === "string" ? req.body.wardName.trim() : existing.wardName,
          address: typeof req.body?.address === "string" ? req.body.address.trim() : existing.address,
          wasteTypes:
            typeof req.body?.wasteTypes === "string" ? req.body.wasteTypes.trim() : existing.wasteTypes,
          fillLevel: nextFill,
          status: nextStatus,
          operationalStatus: nextStatus === "maintenance" ? "maintenance" : "operational",
          measurementType: nextFill != null ? "admin_inspection" : existing.measurementType,
          measuredAt: nextFill != null ? now : existing.measuredAt,
          lastUpdated: now,
          updatedBy: req.authUser!.fullName,
        },
      });
      if (req.body?.fill !== undefined && nextFill != null) {
        await tx.binFillReading.create({
          data: {
            binId: row.id,
            binCode: row.binCode,
            fillPercentage: nextFill,
            measurementType: "admin_inspection",
            measuredAt: now,
            dataSource: "Admin Map Inspection",
            verifiedBy: req.authUser!.fullName,
            verifiedAt: now,
            confidence: "high",
          },
        });
      }
      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.authUser!.id,
          action: "UPDATE_BIN",
          targetType: "ewaste_bin",
          targetId: row.id,
          details: { fill: nextFill, status: nextStatus },
        },
      });
      return row;
    });

    res.json(serializeBinRow(updated));
  });

  app.delete("/api/bins/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const binId = String(req.params.id);
    try {
      await prisma.ewasteBin.delete({ where: { id: binId } });
      await prisma.adminAuditLog.create({
        data: {
          adminUserId: req.authUser.id,
          action: "DELETE_BIN",
          targetType: "ewaste_bin",
          targetId: binId,
        },
      });
      res.status(204).send();
    } catch {
      res.status(404).json({ error: "Bin not found." });
    }
  });

  app.post("/api/admin/centres", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const address = typeof req.body?.address === "string" ? req.body.address.trim() : "";
    const lat = req.body?.lat != null ? Number(req.body.lat) : null;
    const lng = req.body?.lng != null ? Number(req.body.lng) : null;
    const verified = Boolean(req.body?.verified);
    if (!name || !address) {
      res.status(400).json({ error: "Centre name and address are required." });
      return;
    }
    const created = await prisma.collectionCentre.create({
      data: {
        centreName: name,
        address,
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lng) ? lng : null,
        centreType:
          typeof req.body?.type === "string" && req.body.type.trim()
            ? req.body.type.trim()
            : "E-Waste Collection Centre",
        verificationStatus: verified ? "verified_government" : "pending_verification",
        source:
          typeof req.body?.source === "string" && req.body.source.trim()
            ? req.body.source.trim()
            : "Admin Manual Entry",
        lastVerified: verified ? new Date() : null,
        dedupHash: `admin-centre-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      },
    });
    await prisma.adminAuditLog.create({
      data: {
        adminUserId: req.authUser.id,
        action: "CREATE_CENTRE",
        targetType: "collection_centre",
        targetId: created.id,
        details: { name, verified },
      },
    });
    res.status(201).json(serializeCentreRow(created));
  });

  app.patch(
    "/api/admin/centres/:id/toggle-verified",
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      const prisma = getPrisma();
      if (!prisma || !req.authUser) {
        res.status(503).json({ error: dbUnavailableMessage() });
        return;
      }
      const id = String(req.params.id);
      const existing = await prisma.collectionCentre.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: "Collection centre not found." });
        return;
      }
      const currentlyVerified =
        existing.verificationStatus === "VERIFIED" ||
        existing.verificationStatus === "verified_government" ||
        existing.verificationStatus === "verified_cpcb";
      const nextVerified = !currentlyVerified;
      const updated = await prisma.collectionCentre.update({
        where: { id },
        data: {
          verificationStatus: nextVerified ? "verified_government" : "unverified_listing",
          lastVerified: nextVerified ? new Date() : null,
        },
      });
      await prisma.adminAuditLog.create({
        data: {
          adminUserId: req.authUser.id,
          action: "TOGGLE_CENTRE_VERIFIED",
          targetType: "collection_centre",
          targetId: id,
          details: { verified: nextVerified },
        },
      });
      res.json(serializeCentreRow(updated));
    }
  );

  app.delete("/api/admin/centres/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const id = String(req.params.id);
    try {
      await prisma.collectionCentre.delete({ where: { id } });
      await prisma.adminAuditLog.create({
        data: {
          adminUserId: req.authUser.id,
          action: "DELETE_CENTRE",
          targetType: "collection_centre",
          targetId: id,
        },
      });
      res.status(204).send();
    } catch {
      res.status(404).json({ error: "Collection centre not found." });
    }
  });

  app.patch("/api/admin/reports/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const id = String(req.params.id);
    const reviewStatus = req.body?.reviewStatus;
    const applyToBin = Boolean(req.body?.applyToBin);
    const rawDecision = typeof req.body?.decision === "string" ? req.body.decision.trim().toLowerCase() : "";
    const decision =
      reviewStatus === "verified"
        ? "approved"
        : rawDecision === "rejected"
          ? "rejected"
          : "resolved";

    if (!["pending", "verified", "resolved"].includes(reviewStatus)) {
      res.status(400).json({ error: "Invalid reviewStatus." });
      return;
    }

    const existing = await prisma.binReport.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Bin report not found." });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const report = await tx.binReport.update({
        where: { id },
        data: { reviewStatus },
      });

      if (reviewStatus === "verified" && existing.reviewStatus !== "verified" && existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { ecoPoints: { increment: 50 } },
        });
        await tx.rewardTransaction.create({
          data: {
            userId: existing.userId,
            points: 50,
            reason: `Verified bin report (${existing.wardName})`,
            referenceType: "bin_report",
            referenceId: existing.id,
            verified: true,
          },
        });
      }

      if (reviewStatus === "verified" && applyToBin && existing.binId) {
        const now = new Date();
        await tx.ewasteBin.update({
          where: { id: existing.binId },
          data: {
            fillLevel: existing.reportedFill,
            status: existing.reportedFill >= 80 ? "needs_pickup" : "active",
            measurementType: "resident_report",
            measuredAt: now,
            lastUpdated: now,
            updatedBy: `Admin (${req.authUser!.fullName})`,
          },
        });
        await tx.binFillReading.create({
          data: {
            binId: existing.binId,
            fillPercentage: existing.reportedFill,
            measurementType: "resident_report",
            measuredAt: now,
            dataSource: "Verified Community Report",
            verifiedBy: req.authUser!.fullName,
            verifiedAt: now,
            confidence: "high",
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.authUser!.id,
          action: decision === "rejected" ? "REJECT_BIN_REPORT" : "REVIEW_BIN_REPORT",
          targetType: "bin_report",
          targetId: id,
          details: {
            reviewStatus,
            decision,
            applyToBin: reviewStatus === "verified" && applyToBin,
            wardName: existing.wardName,
            binLocation: existing.binLocation,
          },
        },
      });

      return report;
    });

    res.json(updated);
  });

  app.patch("/api/admin/pickups/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const id = String(req.params.id);
    const status = req.body?.status;
    if (!["pending", "scheduled", "completed", "cancelled"].includes(status)) {
      res.status(400).json({ error: "Invalid pickup status." });
      return;
    }

    const existing = await prisma.pickupRequest.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Pickup request not found." });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.pickupRequest.update({
        where: { id },
        data: { status },
      });

      if (status === "completed" && existing.status !== "completed" && existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { ecoPoints: { increment: 100 } },
        });
        await tx.rewardTransaction.create({
          data: {
            userId: existing.userId,
            points: 100,
            reason: `Completed doorstep e-waste pickup (${existing.wardName})`,
            referenceType: "pickup_request",
            referenceId: existing.id,
            verified: true,
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId: req.authUser!.id,
          action: "UPDATE_PICKUP_STATUS",
          targetType: "pickup_request",
          targetId: id,
          details: { from: existing.status, to: status },
        },
      });

      return row;
    });

    res.json(updated);
  });

  app.post("/api/admin/import-logs", requireAdmin, async (req: AuthenticatedRequest, res) => {
    const prisma = getPrisma();
    if (!prisma || !req.authUser) {
      res.status(503).json({ error: dbUnavailableMessage() });
      return;
    }
    const datasetName = String(req.body?.datasetName || "GIS Dataset Import");
    const created = await prisma.dataImportLog.create({
      data: {
        datasetName,
        sourceUrl: req.body?.sourceUrl ? String(req.body.sourceUrl) : null,
        recordsImported: Number(req.body?.recordsImported || 0),
        recordsUpdated: Number(req.body?.recordsUpdated || 0),
        recordsRejected: Number(req.body?.recordsRejected || 0),
        recordsDuplicate: Number(req.body?.recordsDuplicate || 0),
        importStatus: String(req.body?.importStatus || "success"),
        errorDetails: req.body?.errorDetails ? String(req.body.errorDetails) : null,
      },
    });
    await prisma.adminAuditLog.create({
      data: {
        adminUserId: req.authUser.id,
        action: "IMPORT_GIS_DATASET",
        targetType: "data_import_log",
        targetId: created.id,
        details: {
          datasetName,
          recordsImported: created.recordsImported,
          importStatus: created.importStatus,
        },
      },
    });
    res.status(201).json(created);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, "dist");
    app.use(express.static(distDir));
    app.get("*splat", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`E-Waste Finder server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
