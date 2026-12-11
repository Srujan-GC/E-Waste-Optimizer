import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { getPrisma } from "./prisma.ts";
import { ensureServerEnvLoaded, getGoogleOAuthConfigStatus } from "./envServer.ts";
import {
  extractUserProfileFields,
  normalizeAppRole,
  sanitizeRedirectPath,
  type NormalizedProfile,
} from "./authRules.ts";

export const SESSION_COOKIE_NAME = "ewaste_session";
export const OAUTH_NONCE_COOKIE_NAME = "ewaste_oauth_nonce";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_OAUTH_STATES = 500;

type OAuthStateRecord = {
  codeVerifier: string;
  nonceHash: string;
  nextPath: string;
  redirectUri: string;
  expiresAt: number;
};

const globalAuthStore = globalThis as unknown as {
  __ewasteAuthSecret?: Buffer;
  __ewasteOAuthStates?: Map<string, OAuthStateRecord>;
};

function getAuthSecret(): Buffer {
  ensureServerEnvLoaded();
  const configured = (process.env.AUTH_SECRET || "").trim();
  if (configured.length >= 16) {
    return crypto.createHash("sha256").update(configured).digest();
  }
  if (!globalAuthStore.__ewasteAuthSecret) {
    globalAuthStore.__ewasteAuthSecret = crypto.randomBytes(32);
  }
  return globalAuthStore.__ewasteAuthSecret;
}

function getOAuthStateStore(): Map<string, OAuthStateRecord> {
  if (!globalAuthStore.__ewasteOAuthStates) {
    globalAuthStore.__ewasteOAuthStates = new Map();
  }
  return globalAuthStore.__ewasteOAuthStates;
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(rawToken)
    .digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const expected = Buffer.from(hexDigest, "hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function isHttpsRequest(req: Request): boolean {
  return (
    req.protocol === "https" ||
    String(req.get("x-forwarded-proto") || "")
      .toLowerCase()
      .includes("https")
  );
}

export function getCookieOptions(req: Request, maxAge?: number) {
  const isHttps = isHttpsRequest(req);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    path: "/",
    ...(maxAge !== undefined ? { maxAge } : {}),
  };
}

export function resolveCanonicalBaseUrl(req: Request): string {
  ensureServerEnvLoaded();
  const appUrl = (process.env.APP_URL || process.env.AUTH_URL || "").trim().replace(/\/$/, "");
  if (appUrl) {
    return appUrl;
  }
  const proto = isHttpsRequest(req) ? "https" : "http";
  const host = req.get("x-forwarded-host") || req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function createDbSession(
  req: Request,
  res: Response,
  userId: string
): Promise<string> {
  const prisma = getPrisma();
  if (!prisma) {
    throw new Error("PostgreSQL database is not configured.");
  }

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const sessionTokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      sessionTokenHash,
      userId,
      expiresAt,
      userAgent: req.get("user-agent")?.slice(0, 250) ?? null,
      ipAddress: (req.ip || req.socket.remoteAddress || "").slice(0, 64) || null,
    },
  });

  res.cookie(SESSION_COOKIE_NAME, rawToken, getCookieOptions(req, SESSION_TTL_MS));
  return rawToken;
}

export async function revokeSessionFromRequest(req: Request, res: Response): Promise<void> {
  const rawToken = typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
    ? req.cookies[SESSION_COOKIE_NAME]
    : "";

  const prisma = getPrisma();
  if (rawToken && prisma) {
    try {
      await prisma.session.deleteMany({
        where: { sessionTokenHash: hashToken(rawToken) },
      });
    } catch {
      // ignore session cleanup error
    }
  }

  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(req));
}

export async function getAuthenticatedProfile(req: Request): Promise<NormalizedProfile | null> {
  const rawToken =
    typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? req.cookies[SESSION_COOKIE_NAME].trim()
      : "";
  if (!rawToken) return null;

  const prisma = getPrisma();
  if (!prisma) return null;

  const session = await prisma.session.findUnique({
    where: { sessionTokenHash: hashToken(rawToken) },
    include: { user: true },
  });

  if (!session || session.expiresAt.getTime() <= Date.now() || !session.user) {
    if (session) {
      prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  return extractUserProfileFields(session.user);
}

export type AuthenticatedRequest = Request & {
  authUser?: NormalizedProfile;
};

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrisma();
  if (!prisma) {
    res.status(503).json({
      error: "PostgreSQL database is not configured. Set DATABASE_URL in .env.local and run migrations.",
    });
    return;
  }
  const user = await getAuthenticatedProfile(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  req.authUser = user;
  next();
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const prisma = getPrisma();
  if (!prisma) {
    res.status(503).json({
      error: "PostgreSQL database is not configured. Set DATABASE_URL in .env.local and run migrations.",
    });
    return;
  }
  const user = await getAuthenticatedProfile(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  if (normalizeAppRole(user.role) !== "ADMIN") {
    res.status(403).json({ error: "Administrator privileges required." });
    return;
  }
  req.authUser = user;
  next();
}

export function buildGoogleAuthorizeUrl(req: Request, res: Response, nextPathInput?: string): {
  url: string;
  redirectUri: string;
} {
  ensureServerEnvLoaded();
  const oauthStatus = getGoogleOAuthConfigStatus();
  if (!oauthStatus.configured) {
    throw new Error(oauthStatus.message);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const baseUrl = resolveCanonicalBaseUrl(req);
  const redirectUri = `${baseUrl}/api/auth/callback/google`;
  const nextPath = sanitizeRedirectPath(nextPathInput, "/dashboard");

  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");

  const store = getOAuthStateStore();
  const now = Date.now();
  if (store.size >= MAX_OAUTH_STATES) {
    for (const [k, v] of store.entries()) {
      if (v.expiresAt <= now) store.delete(k);
    }
  }
  store.set(state, {
    codeVerifier,
    nonceHash,
    nextPath,
    redirectUri,
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });

  res.cookie(OAUTH_NONCE_COOKIE_NAME, nonce, getCookieOptions(req, OAUTH_STATE_TTL_MS));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    access_type: "offline",
  });

  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri,
  };
}

function renderOAuthCallbackHtml(options: {
  ok: boolean;
  message: string;
  redirectTo?: string;
  role?: string;
}): string {
  const safePayload = JSON.stringify({
    type: options.ok ? "OAUTH_AUTH_SUCCESS" : "OAUTH_AUTH_ERROR",
    message: options.message,
    redirectTo: options.redirectTo || "/dashboard",
    role: options.role || "RESIDENT",
  }).replace(/</g, "\\u003c");

  const safeRedirect = JSON.stringify(options.redirectTo || "/dashboard").replace(/</g, "\\u003c");
  const safeErrorRedirect = JSON.stringify(
    `/login?error=${encodeURIComponent(options.message)}`
  ).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>E-Waste Finder Authentication</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #07120e; color: #ecf5f0; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .box { max-width: 420px; padding: 28px; border-radius: 16px; border: 1px solid rgba(110,231,183,0.22); background: rgba(11,26,20,0.9); text-align: center; }
    p { color: #a7c0b3; font-size: 14px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="box">
    <h2>${options.ok ? "Signed in to E-Waste Finder" : "Sign-in did not complete"}</h2>
    <p id="status">${options.ok ? "Completing session setup..." : options.message.replace(/</g, "&lt;")}</p>
  </div>
  <script>
    (function () {
      var payload = ${safePayload};
      try {
        if (window.opener && window.opener !== window) {
          window.opener.postMessage(payload, window.location.origin);
          window.close();
          return;
        }
      } catch (e) {}
      window.location.replace(${options.ok ? safeRedirect : safeErrorRedirect});
    })();
  </script>
</body>
</html>`;
}

export async function handleGoogleOAuthCallback(req: Request, res: Response): Promise<void> {
  const oauthError = typeof req.query.error === "string" ? req.query.error : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const nonceCookie =
    typeof req.cookies?.[OAUTH_NONCE_COOKIE_NAME] === "string"
      ? req.cookies[OAUTH_NONCE_COOKIE_NAME]
      : "";

  res.clearCookie(OAUTH_NONCE_COOKIE_NAME, getCookieOptions(req));

  if (oauthError) {
    res
      .status(400)
      .type("html")
      .send(renderOAuthCallbackHtml({ ok: false, message: oauthError }));
    return;
  }

  const store = getOAuthStateStore();
  const stateRecord = state ? store.get(state) : undefined;
  if (state) store.delete(state);

  if (!stateRecord || stateRecord.expiresAt <= Date.now()) {
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "OAuth state expired or invalid. Please start Google sign-in again.",
      })
    );
    return;
  }

  const incomingNonceHash = nonceCookie
    ? crypto.createHash("sha256").update(nonceCookie).digest("hex")
    : "";
  if (
    !incomingNonceHash ||
    incomingNonceHash.length !== stateRecord.nonceHash.length ||
    !crypto.timingSafeEqual(
      Buffer.from(incomingNonceHash, "utf8"),
      Buffer.from(stateRecord.nonceHash, "utf8")
    )
  ) {
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "Browser verification failed for Google sign-in. Please allow cookies and retry.",
      })
    );
    return;
  }

  if (!code) {
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "Missing authorization code from Google.",
      })
    );
    return;
  }

  const prisma = getPrisma();
  const oauthStatus = getGoogleOAuthConfigStatus();
  if (!prisma || !oauthStatus.configured) {
    res.status(500).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: !prisma
          ? "PostgreSQL database is not configured on the server."
          : oauthStatus.message,
      })
    );
    return;
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: stateRecord.redirectUri,
        grant_type: "authorization_code",
        code_verifier: stateRecord.codeVerifier,
      }).toString(),
    });

    if (!tokenResponse.ok) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Google token exchange failed. Check Authorized Redirect URI in Google Cloud Console.",
        })
      );
      return;
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      token_type?: string;
      scope?: string;
      id_token?: string;
    };

    if (!tokenData.access_token) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Google did not return an access token.",
        })
      );
      return;
    }

    const userinfoResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userinfoResponse.ok) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Could not retrieve verified profile from Google.",
        })
      );
      return;
    }

    const googleUser = (await userinfoResponse.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const email = String(googleUser.email || "").trim().toLowerCase();
    const providerAccountId = String(googleUser.sub || "").trim();
    if (!email || !providerAccountId || googleUser.email_verified === false) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Google account must have a verified email address.",
        })
      );
      return;
    }

    const dbUser = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email } });
      const user = existing
        ? await tx.user.update({
            where: { id: existing.id },
            data: {
              name: existing.name.trim() || String(googleUser.name || email.split("@")[0]),
              image: googleUser.picture || existing.image,
              emailVerified: existing.emailVerified || new Date(),
              provider: "google",
            },
          })
        : await tx.user.create({
            data: {
              email,
              name: String(googleUser.name || email.split("@")[0]).trim(),
              image: googleUser.picture || null,
              emailVerified: new Date(),
              role: "RESIDENT",
              wardName: "Bengaluru",
              ecoPoints: 0,
              provider: "google",
            },
          });

      const expiresAt = tokenData.expires_in
        ? Math.floor(Date.now() / 1000) + Number(tokenData.expires_in)
        : null;

      await tx.account.upsert({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId,
          },
        },
        update: {
          userId: user.id,
          accessToken: tokenData.access_token ?? null,
          refreshToken: tokenData.refresh_token ?? null,
          expiresAt,
          tokenType: tokenData.token_type ?? null,
          scope: tokenData.scope ?? null,
          idToken: tokenData.id_token ?? null,
        },
        create: {
          userId: user.id,
          type: "oauth",
          provider: "google",
          providerAccountId,
          accessToken: tokenData.access_token ?? null,
          refreshToken: tokenData.refresh_token ?? null,
          expiresAt,
          tokenType: tokenData.token_type ?? null,
          scope: tokenData.scope ?? null,
          idToken: tokenData.id_token ?? null,
        },
      });

      return user;
    });

    await createDbSession(req, res, dbUser.id);
    const finalDest =
      dbUser.role === "ADMIN" && stateRecord.nextPath === "/dashboard"
        ? "/admin"
        : stateRecord.nextPath;

    res.status(200).type("html").send(
      renderOAuthCallbackHtml({
        ok: true,
        message: "Signed in successfully.",
        redirectTo: finalDest,
        role: dbUser.role,
      })
    );
  } catch {
    res.status(500).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "Internal error completing Google sign-in.",
      })
    );
  }
}
