import { config } from "dotenv";
import {
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  DescribeUserPoolClientCommand,
  ListUserPoolClientsCommand
} from "@aws-sdk/client-cognito-identity-provider";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

config();

// Prefer SSO admin profile over S3 IAM keys from .env (uploader lacks cognito-idp access).
const awsProfile = process.env.COGNITO_AWS_PROFILE ?? process.env.AWS_PROFILE ?? "socialign";
delete process.env.AWS_ACCESS_KEY_ID;
delete process.env.AWS_SECRET_ACCESS_KEY;
process.env.AWS_PROFILE = awsProfile;

const region = process.env.COGNITO_REGION ?? "us-east-1";
const userPoolId = process.env.COGNITO_USER_POOL_ID ?? "us-east-1_dIajYyC81";
const domain = process.env.VITE_COGNITO_DOMAIN ?? "socialign-auth.auth.us-east-1.amazoncognito.com";

function upsertEnvFile(envPath: string, entries: Record<string, string>) {
  const lines = readFileSync(envPath, "utf8").split("\n");
  const keys = new Set(Object.keys(entries));
  const updated = lines.map((line) => {
    const match = line.match(/^([A-Z0-9_]+)=/);
    if (!match || !keys.has(match[1])) return line;
    keys.delete(match[1]);
    return `${match[1]}=${entries[match[1]]}`;
  });
  for (const key of keys) {
    updated.push(`${key}=${entries[key]}`);
  }
  writeFileSync(envPath, `${updated.join("\n").replace(/\n*$/, "\n")}`);
}

async function main() {
  const client = new CognitoIdentityProviderClient({ region });
  const existing = await client.send(new ListUserPoolClientsCommand({ UserPoolId: userPoolId, MaxResults: 20 }));
  let clientId = existing.UserPoolClients?.find((entry) => entry.ClientName === "socialign-web")?.ClientId;

  if (!clientId) {
    const created = await client.send(
      new CreateUserPoolClientCommand({
        UserPoolId: userPoolId,
        ClientName: "socialign-web",
        GenerateSecret: false,
        ExplicitAuthFlows: ["ALLOW_USER_SRP_AUTH", "ALLOW_REFRESH_TOKEN_AUTH", "ALLOW_USER_PASSWORD_AUTH"],
        SupportedIdentityProviders: ["COGNITO"],
        CallbackURLs: ["http://localhost:5173/auth/callback"],
        LogoutURLs: ["http://localhost:5173/login"],
        AllowedOAuthFlows: ["code"],
        AllowedOAuthScopes: ["openid", "email", "profile"],
        AllowedOAuthFlowsUserPoolClient: true
      })
    );
    clientId = created.UserPoolClient?.ClientId;
  }

  if (!clientId) {
    throw new Error("Could not create or find Cognito app client.");
  }

  const detail = await client.send(new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }));
  const snapshot = {
    region,
    userPoolId,
    userPoolName: "socialign-users",
    clientId,
    clientName: detail.UserPoolClient?.ClientName ?? "socialign-web",
    domain,
    callbackUrls: detail.UserPoolClient?.CallbackURLs ?? [],
    logoutUrls: detail.UserPoolClient?.LogoutURLs ?? [],
    supportedIdentityProviders: detail.UserPoolClient?.SupportedIdentityProviders ?? ["COGNITO"]
  };

  const infraPath = path.resolve("infra/cognito.json");
  writeFileSync(infraPath, `${JSON.stringify(snapshot, null, 2)}\n`);

  const envEntries = {
    COGNITO_REGION: region,
    COGNITO_USER_POOL_ID: userPoolId,
    COGNITO_CLIENT_ID: clientId,
    VITE_COGNITO_USER_POOL_ID: userPoolId,
    VITE_COGNITO_CLIENT_ID: clientId,
    VITE_COGNITO_DOMAIN: domain
  };
  const envPath = path.resolve(".env");
  upsertEnvFile(envPath, envEntries);

  console.log(JSON.stringify(snapshot, null, 2));
  console.log(`\nUpdated ${infraPath} and ${envPath} (AWS profile: ${awsProfile}).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
