import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { getPrisma } from "./prisma.ts";
import { ensureServerEnvLoaded, getGoogleOAuthConfigStatus } from "./envServer.ts";
import {
  classifyGoogleTokenError,
  extractUserProfileFields,
  normalizeAppRole,
  normalizeOAuthEnvValue,
  sanitizeRedirectPath,
  validateGoogleIdTokenClaims,
  type NormalizedProfile,
} from "./authRules.ts";

export const SESSION_COOKIE_NAME = "ewaste_session";
export const OAUTH_NONCE_COOKIE_NAME = "ewaste_oauth_nonce";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_JWKS_TTL_MS = 60 * 60 * 1000;

type GoogleJwk = crypto.JsonWebKey & {
  kid?: string;
  alg?: string;
  use?: string;
};

const globalAuthStore = globalThis as unknown as {
  __ewasteAuthSecret?: Buffer;
  __googleJwksCache?: { keys: GoogleJwk[]; fetchedAt: number };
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
  const appUrl = (process.env.APP_URL || "").trim().replace(/\/$/, "");
  if (appUrl) {
    return appUrl;
  }
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost && !forwardedHost.startsWith("localhost")) {
    const proto = isHttpsRequest(req) ? "https" : "http";
    return `${proto}://${forwardedHost}`;
  }
  const authUrl = (process.env.AUTH_URL || "").trim().replace(/\/$/, "");
  if (authUrl) {
    return authUrl;
  }
  const proto = isHttpsRequest(req) ? "https" : "http";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

async function getGoogleJwksKeys(forceRefresh = false): Promise<GoogleJwk[]> {
  const cached = globalAuthStore.__googleJwksCache;
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < GOOGLE_JWKS_TTL_MS) {
    return cached.keys;
  }
  const resp = await fetch(GOOGLE_JWKS_URL);
  if (!resp.ok) {
    throw new Error("Could not fetch Google OAuth public keys.");
  }
  const body = (await resp.json().catch(() => ({}))) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  if (keys.length === 0) {
    throw new Error("Google OAuth public key set is empty.");
  }
  globalAuthStore.__googleJwksCache = { keys, fetchedAt: Date.now() };
  return keys;
}

async function verifyGoogleIdToken(
  idToken: string,
  expectedClientId: string,
  expectedNonce: string
) {
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Google ID token.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  if (!headerB64 || !payloadB64 || !signatureB64) {
    throw new Error("Malformed Google ID token segments.");
  }

  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Google ID token algorithm or missing key ID.");
  }

  let keys = await getGoogleJwksKeys(false);
  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    keys = await getGoogleJwksKeys(true);
    matchingKey = keys.find((k) => k.kid === header.kid);
  }
  if (!matchingKey) {
    throw new Error("Signing key for Google ID token was not found.");
  }

  const publicKey = crypto.createPublicKey({ key: matchingKey, format: "jwk" });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  const signature = Buffer.from(signatureB64, "base64url");
  const signatureValid = crypto.verify("RSA-SHA256", signingInput, publicKey, signature);
  if (!signatureValid) {
    throw new Error("Google ID token signature verification failed.");
  }

  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
  const validation = validateGoogleIdTokenClaims(payload, {
    expectedClientId,
    expectedNonce,
  });
  if (!validation.ok) {
    throw new Error(validation.reason);
  }
  return validation;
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

export async function buildGoogleAuthorizeUrl(
  req: Request,
  res: Response,
  nextPathInput?: string
): Promise<{
  url: string;
  redirectUri: string;
}> {
  ensureServerEnvLoaded();
  const oauthStatus = getGoogleOAuthConfigStatus();
  if (!oauthStatus.configured) {
    throw new Error(oauthStatus.message);
  }

  const clientId = normalizeOAuthEnvValue(process.env.GOOGLE_CLIENT_ID);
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
  const oidcNonce = crypto.randomBytes(24).toString("base64url");
  const nonceHash = crypto.createHash("sha256").update(nonce).digest("hex");
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS);

  const prisma = getPrisma();
  if (prisma) {
    try {
      await prisma.oAuthState.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      await prisma.oAuthState.upsert({
        where: { state },
        update: {
          codeVerifier,
          nonceHash,
          oidcNonce,
          nextPath,
          redirectUri,
          expiresAt,
        },
        create: {
          state,
          codeVerifier,
          nonceHash,
          oidcNonce,
          nextPath,
          redirectUri,
          expiresAt,
        },
      });
    } catch (err) {
      console.error("[oauth] stage=state_save_error", err instanceof Error ? err.message : String(err));
      throw new Error("Could not persist Google OAuth authorization state.", { cause: err });
    }
  } else {
    throw new Error("PostgreSQL database is not configured.");
  }

  res.cookie(OAUTH_NONCE_COOKIE_NAME, nonce, getCookieOptions(req, OAUTH_STATE_TTL_MS));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce: oidcNonce,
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
  <title>E-Waste Optimizer Authentication</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #07120e; color: #ecf5f0; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .box { max-width: 420px; padding: 28px; border-radius: 16px; border: 1px solid rgba(110,231,183,0.22); background: rgba(11,26,20,0.9); text-align: center; }
    p { color: #a7c0b3; font-size: 14px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="box">
    <h2>${options.ok ? "Signed in to E-Waste Optimizer" : "Sign-in did not complete"}</h2>
    <p id="status">${options.ok ? "Completing session setup..." : options.message.replace(/</g, "&lt;")}</p>
  </div>
  <script>
    (function () {
      var payload = ${safePayload};
      var sent = false;
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
          sent = true;
        }
      } catch (e) {}
      if (sent) {
        setTimeout(function () {
          window.close();
        }, 300);
      } else {
        window.location.replace(${options.ok ? safeRedirect : safeErrorRedirect});
      }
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

  const prisma = getPrisma();
  const oauthStatus = getGoogleOAuthConfigStatus();
  if (!prisma || !oauthStatus.configured) {
    console.error("[oauth] stage=db_or_oauth_unconfigured");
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

  if (oauthError) {
    console.error(`[oauth] stage=google_returned_error error=${oauthError}`);
    res
      .status(400)
      .type("html")
      .send(renderOAuthCallbackHtml({ ok: false, message: `Google sign-in reported error: ${oauthError}` }));
    return;
  }

  if (!state) {
    console.error("[oauth] stage=state_missing");
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "OAuth state parameter missing. Please start Google sign-in again.",
      })
    );
    return;
  }

  let stateRecord: {
    codeVerifier: string;
    nonceHash: string;
    oidcNonce: string;
    nextPath: string;
    redirectUri: string;
    expiresAt: Date;
  } | null = null;

  try {
    stateRecord = await prisma.$transaction(async (tx) => {
      const record = await tx.oAuthState.findUnique({
        where: { state },
      });
      if (!record) return null;
      await tx.oAuthState.delete({ where: { state } });
      if (record.expiresAt <= new Date()) {
        return null;
      }
      return record;
    });
  } catch (err) {
    console.error("[oauth] stage=state_consume_error", err instanceof Error ? err.message : String(err));
  }

  if (!stateRecord) {
    console.error("[oauth] stage=state_not_found_or_expired");
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "OAuth state expired, invalid, or already used. Please start Google sign-in again.",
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
    console.error("[oauth] stage=nonce_mismatch");
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "Browser verification failed for Google sign-in (cookie mismatch). Please allow cookies and retry in a standard browser window.",
      })
    );
    return;
  }

  if (!code) {
    console.error("[oauth] stage=code_missing");
    res.status(400).type("html").send(
      renderOAuthCallbackHtml({
        ok: false,
        message: "Missing authorization code from Google.",
      })
    );
    return;
  }

  const clientId = normalizeOAuthEnvValue(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = normalizeOAuthEnvValue(process.env.GOOGLE_CLIENT_SECRET);

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: stateRecord.redirectUri,
        grant_type: "authorization_code",
        code_verifier: stateRecord.codeVerifier,
      }).toString(),
    });

    const tokenPayload = (await tokenResponse.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      token_type?: string;
      scope?: string;
      id_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResponse.ok) {
      const classified = classifyGoogleTokenError({
        httpStatus: tokenResponse.status,
        error: tokenPayload.error,
        errorDescription: tokenPayload.error_description,
        redirectUri: stateRecord.redirectUri,
      });
      console.error("[oauth] Google token exchange failed:", {
        httpStatus: tokenResponse.status,
        googleError: classified.googleError,
        googleDescription: classified.googleDescription,
        redirectUri: stateRecord.redirectUri,
      });

      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: classified.userMessage,
        })
      );
      return;
    }

    const tokenData = tokenPayload;

    if (!tokenData.access_token || !tokenData.id_token) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Google did not return the required OAuth access and ID tokens.",
        })
      );
      return;
    }

    const verifiedIdToken = await verifyGoogleIdToken(
      tokenData.id_token,
      clientId,
      stateRecord.oidcNonce
    );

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

    const googleUser = (await userinfoResponse.json().catch(() => ({}))) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const email = String(googleUser.email || verifiedIdToken.email).trim().toLowerCase();
    const providerAccountId = String(googleUser.sub || verifiedIdToken.sub).trim();
    if (
      !email ||
      !providerAccountId ||
      googleUser.email_verified !== true ||
      providerAccountId !== verifiedIdToken.sub ||
      email !== verifiedIdToken.email
    ) {
      res.status(400).type("html").send(
        renderOAuthCallbackHtml({
          ok: false,
          message: "Google identity verification failed. Account must have a verified email.",
        })
      );
      return;
    }

    const resolvedName = String(
      googleUser.name || verifiedIdToken.name || email.split("@")[0]
    ).trim();
    const resolvedPicture = googleUser.picture || verifiedIdToken.picture || null;

    const dbUser = await prisma.$transaction(async (tx) => {
      const linkedAccount = await tx.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: "google",
            providerAccountId,
          },
        },
        include: { user: true },
      });

      const existing =
        linkedAccount?.user ??
        (await tx.user.findUnique({ where: { email } }));

      const user = existing
        ? await tx.user.update({
            where: { id: existing.id },
            data: {
              name: existing.name.trim() || resolvedName,
              image: resolvedPicture || existing.image,
              emailVerified: existing.emailVerified || new Date(),
              provider: "google",
            },
          })
        : await tx.user.create({
            data: {
              email,
              name: resolvedName,
              image: resolvedPicture,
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

export async function probeGoogleOAuthConfig(req: Request) {
  ensureServerEnvLoaded();
  const status = getGoogleOAuthConfigStatus();
  const baseUrl = resolveCanonicalBaseUrl(req);
  const redirectUri = `${baseUrl}/api/auth/callback/google`;

  if (!status.configured) {
    return {
      configured: false,
      redirectUri,
      clientIdValidFormat: false,
      clientSecretNonEmpty: false,
      hadQuotedEnv: false,
      tokenEndpointHttpStatus: null as number | null,
      googleError: null as string | null,
      googleErrorDescription: null as string | null,
      credentialsAcceptedByGoogle: false,
    };
  }

  const rawId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const rawSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const clientId = normalizeOAuthEnvValue(rawId);
  const clientSecret = normalizeOAuthEnvValue(rawSecret);

  const probeRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: "diagnostic_probe_code_not_real",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  const probeBody = (await probeRes.json().catch(() => ({}))) as {
    error?: string;
    error_description?: string;
  };
  const googleError = probeBody.error || `http_${probeRes.status}`;

  // When Google checks the code and responds `invalid_grant` (not `invalid_client`),
  // the client_id and client_secret pair has been authenticated cleanly by Google.
  return {
    configured: true,
    redirectUri,
    clientIdValidFormat: clientId.endsWith(".apps.googleusercontent.com"),
    clientSecretNonEmpty: clientSecret.length >= 12,
    hadQuotedEnv: clientId !== rawId || clientSecret !== rawSecret,
    tokenEndpointHttpStatus: probeRes.status,
    googleError,
    googleErrorDescription: probeBody.error_description || null,
    credentialsAcceptedByGoogle: googleError === "invalid_grant",
  };
}

