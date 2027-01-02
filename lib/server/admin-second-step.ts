import "server-only";
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { NextRequest } from "next/server";
import { adminAccount, digest, type AdminAccount } from "./admin-accounts";
import { adminIdentity, randomToken, sessionGeneration } from "./admin-auth";
import { advanceCounter, putAdminRecord, readAdminRecord, takeAdminRecord } from "./admin-store";

export const ADMIN_CHALLENGE_COOKIE = "stackchips_admin_challenge";
export const ADMIN_CHALLENGE_TTL_SECONDS = 120;

interface Credential {
  id: string;
  publicKey: string;
  counter: number;
}
interface Challenge {
  name: string;
  version: string;
  generation: string;
  challenge: string;
  purpose: "register" | "login" | "confirm";
  binding?: string;
}

export function actionBinding(sessionId: string, path: string, body: string) {
  return digest(JSON.stringify([sessionId, path, body]));
}

export async function consumeConfirmation(request: NextRequest) {
  const identity = adminIdentity(request);
  const token = request.headers.get("x-admin-confirmation");
  if (!identity || !token) return false;
  const binding = await takeAdminRecord<string>("admin:v2:confirmed:" + digest(token));
  return binding === actionBinding(identity.sessionId, request.nextUrl.pathname, await request.clone().text());
}

export async function beginPasskey(account: AdminAccount, origin: URL, purpose: Challenge["purpose"], binding?: string) {
  const credential = await readAdminRecord<Credential>(account.credentialKey);
  if (purpose === "register" ? credential : !credential) return null;
  const rpID = origin.hostname;
  const options = credential
    ? await generateAuthenticationOptions({
      rpID, userVerification: "required", allowCredentials: [{ id: credential.id }],
    })
    : await generateRegistrationOptions({
      rpID, rpName: "StackChips Admin", userName: account.name,
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
    });
  const token = randomToken();
  const state: Challenge = {
    name: account.name, version: account.version, generation: await sessionGeneration(),
    challenge: options.challenge, purpose, binding,
  };
  await putAdminRecord("admin:v2:challenge:" + digest(token), state, ADMIN_CHALLENGE_TTL_SECONDS);
  return { token, purpose, options };
}

export async function finishPasskey(request: NextRequest, origin: URL, response: Record<string, unknown>) {
  const token = request.cookies.get(ADMIN_CHALLENGE_COOKIE)?.value;
  if (!token) return null;
  const state = await takeAdminRecord<Challenge>("admin:v2:challenge:" + digest(token));
  if (!state || state.generation !== await sessionGeneration()) return null;
  const account = adminAccount(state.name);
  if (!account || state.version !== account.version) return null;
  const expected = {
    expectedOrigin: origin.origin, expectedRPID: origin.hostname,
    expectedChallenge: state.challenge, requireUserVerification: true,
  };
  if (state.purpose === "register") {
    const result = await verifyRegistrationResponse({
      ...expected, response: response as unknown as RegistrationResponseJSON,
    }).catch(() => null);
    if (!result?.verified || !result.registrationInfo.userVerified) return null;
    const { id, publicKey, counter } = result.registrationInfo.credential;
    // SET NX makes enrollment single-use even with concurrent setup attempts.
    const stored = await putAdminRecord(account.credentialKey, {
      id, publicKey: Buffer.from(publicKey).toString("base64url"), counter,
    }, undefined, true);
    // Require proof of possession in a separate sign-in before issuing any session.
    return stored ? { kind: "registered" as const, name: account.name } : null;
  }
  const credential = await readAdminRecord<Credential>(account.credentialKey);
  if (!credential || credential.id !== response.id) return null;
  const counterKey = account.credentialKey + ":counter:" + digest(credential.id);
  const counter = await readAdminRecord<number>(counterKey) ?? credential.counter;
  const result = await verifyAuthenticationResponse({
    ...expected, response: response as unknown as AuthenticationResponseJSON,
    credential: { id: credential.id, counter, publicKey: Buffer.from(credential.publicKey, "base64url") },
  }).catch(() => null);
  if (!result?.verified || !result.authenticationInfo.userVerified) return null;
  const { newCounter } = result.authenticationInfo;
  if (newCounter && !await advanceCounter(counterKey, newCounter)) return null;
  if (state.purpose === "confirm") {
    if (!state.binding) return null;
    const confirmation = randomToken();
    await putAdminRecord("admin:v2:confirmed:" + digest(confirmation), state.binding, 60);
    return { kind: "confirmed" as const, confirmation };
  }
  return { kind: "login" as const, name: account.name, generation: state.generation };
}
