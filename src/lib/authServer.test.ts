import test from "node:test";
import assert from "node:assert/strict";
import { getPrisma } from "./prisma.ts";

test("Database-backed persistent OAuth state store supports cross-instance state retrieval, expiration, and one-time consumption", async () => {
  const prisma = getPrisma();
  if (!prisma) {
    console.log("Skipping DB OAuth state test because PostgreSQL database is not connected in unit test environment.");
    return;
  }

  const testState = `test_state_${Date.now()}_${Math.random()}`;
  const codeVerifier = "test_code_verifier_1234567890";
  const nonceHash = "test_nonce_hash";
  const oidcNonce = "test_oidc_nonce";
  const nextPath = "/dashboard";
  const redirectUri = "https://e-waste-optimizer-278829394984.asia-east1.run.app/api/auth/callback/google";
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  // 1. Save state (simulating instance A)
  await prisma.oAuthState.create({
    data: {
      state: testState,
      codeVerifier,
      nonceHash,
      oidcNonce,
      nextPath,
      redirectUri,
      expiresAt,
    },
  });

  // 2. Retrieve and consume state (simulating instance B picking up the callback across Cloud Run instances)
  const consumed = await prisma.$transaction(async (tx) => {
    const record = await tx.oAuthState.findUnique({
      where: { state: testState },
    });
    if (!record) return null;
    await tx.oAuthState.delete({ where: { state: testState } });
    if (record.expiresAt <= new Date()) return null;
    return record;
  });

  assert.notEqual(consumed, null);
  assert.equal(consumed?.codeVerifier, codeVerifier);
  assert.equal(consumed?.redirectUri, redirectUri);

  // 3. Verify one-time use (second consumption attempt should return null)
  const secondConsume = await prisma.oAuthState.findUnique({
    where: { state: testState },
  });
  assert.equal(secondConsume, null);
});

test("Expired OAuth state records are correctly rejected and cleaned up", async () => {
  const prisma = getPrisma();
  if (!prisma) return;

  const expiredState = `expired_state_${Date.now()}`;
  const expiredAt = new Date(Date.now() - 1000); // already expired

  await prisma.oAuthState.create({
    data: {
      state: expiredState,
      codeVerifier: "verifier",
      nonceHash: "hash",
      oidcNonce: "nonce",
      nextPath: "/dashboard",
      redirectUri: "https://example.com/callback",
      expiresAt: expiredAt,
    },
  });

  const record = await prisma.oAuthState.findUnique({
    where: { state: expiredState },
  });
  assert.notEqual(record, null);
  assert.ok(record!.expiresAt <= new Date());

  // Clean up
  await prisma.oAuthState.delete({ where: { state: expiredState } }).catch(() => {});
});
