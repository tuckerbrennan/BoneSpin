// Checks BapStack Games sign-ins (Cognito ID tokens from the shared player pool).
// Set COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID to require sign-in for online play.
import { CognitoJwtVerifier } from "aws-jwt-verify";

export function makeAuth({ userPoolId = process.env.COGNITO_USER_POOL_ID, clientId = process.env.COGNITO_CLIENT_ID } = {}) {
  if (!userPoolId || !clientId) return null;
  const verifier = CognitoJwtVerifier.create({ userPoolId, clientId, tokenUse: "id" });
  verifier.hydrate().catch((e) => console.error("Couldn't load the sign-in keys yet:", e.message));
  return async (idToken) => {
    const p = await verifier.verify(idToken);
    if (p.email_verified === false) throw new Error("email not verified");
    return { sub: p.sub, email: String(p.email || "") };
  };
}
