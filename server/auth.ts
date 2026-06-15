import type { NextFunction, Request, Response } from "express";
import { CognitoJwtVerifier } from "aws-jwt-verify";
import type { CognitoIdTokenPayload } from "aws-jwt-verify/jwt-model";

export interface AuthClaims {
  sub: string;
  email: string;
  givenName: string;
  familyName: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthClaims;
    }
  }
}

let verifier: ReturnType<typeof CognitoJwtVerifier.create> | undefined;

function getVerifier() {
  const userPoolId = process.env.COGNITO_USER_POOL_ID?.trim();
  const clientId = process.env.COGNITO_CLIENT_ID?.trim();

  if (!userPoolId || !clientId) {
    throw new Error("Missing COGNITO_USER_POOL_ID or COGNITO_CLIENT_ID.");
  }

  if (!verifier) {
    verifier = CognitoJwtVerifier.create({
      userPoolId,
      tokenUse: "id",
      clientId
    });
  }

  return verifier;
}

export function claimsFromPayload(payload: CognitoIdTokenPayload): AuthClaims {
  return {
    sub: payload.sub,
    email: typeof payload.email === "string" ? payload.email : "",
    givenName: typeof payload.given_name === "string" ? payload.given_name : "",
    familyName: typeof payload.family_name === "string" ? payload.family_name : ""
  };
}

export async function verifyAuthToken(token: string): Promise<AuthClaims> {
  const payload = await getVerifier().verify(token);
  return claimsFromPayload(payload as CognitoIdTokenPayload);
}

function readBearerToken(req: Request) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return undefined;
  }

  const token = header.slice("Bearer ".length).trim();
  return token || undefined;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = readBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }

    req.auth = await verifyAuthToken(token);
    return next();
  } catch (error) {
    console.error(error);
    return res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}
