import "dotenv/config";
import {
  CognitoIdentityProviderClient,
  CreateIdentityProviderCommand,
  DescribeUserPoolClientCommand,
  UpdateUserPoolClientCommand
} from "@aws-sdk/client-cognito-identity-provider";
import { readFileSync } from "node:fs";
import path from "node:path";

const region = process.env.COGNITO_REGION ?? "us-east-1";
const infraPath = path.resolve("infra/cognito.json");
const infra = JSON.parse(readFileSync(infraPath, "utf8")) as {
  userPoolId: string;
  clientId: string;
};

async function main() {
  const client = new CognitoIdentityProviderClient({ region });
  const providers: string[] = ["COGNITO"];

  const googleClientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (googleClientId && googleClientSecret) {
    await client.send(
      new CreateIdentityProviderCommand({
        UserPoolId: infra.userPoolId,
        ProviderName: "Google",
        ProviderType: "Google",
        ProviderDetails: {
          client_id: googleClientId,
          client_secret: googleClientSecret,
          authorize_scopes: "openid email profile"
        },
        AttributeMapping: {
          email: "email",
          given_name: "given_name",
          family_name: "family_name",
          username: "sub"
        }
      })
    );
    providers.push("Google");
    console.log("Configured Google identity provider.");
  } else {
    console.log("Skipping Google — set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET.");
  }

  const appleClientId = process.env.APPLE_SERVICES_ID?.trim();
  const appleTeamId = process.env.APPLE_TEAM_ID?.trim();
  const appleKeyId = process.env.APPLE_KEY_ID?.trim();
  const applePrivateKey = process.env.APPLE_PRIVATE_KEY?.trim();
  if (appleClientId && appleTeamId && appleKeyId && applePrivateKey) {
    await client.send(
      new CreateIdentityProviderCommand({
        UserPoolId: infra.userPoolId,
        ProviderName: "SignInWithApple",
        ProviderType: "SignInWithApple",
        ProviderDetails: {
          client_id: appleClientId,
          team_id: appleTeamId,
          key_id: appleKeyId,
          private_key: applePrivateKey,
          authorize_scopes: "email name"
        },
        AttributeMapping: {
          email: "email",
          given_name: "firstName",
          family_name: "lastName",
          username: "sub"
        }
      })
    );
    providers.push("SignInWithApple");
    console.log("Configured Apple identity provider.");
  } else {
    console.log("Skipping Apple — set APPLE_SERVICES_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY.");
  }

  if (!infra.clientId) {
    throw new Error("infra/cognito.json is missing clientId. Run npm run setup:cognito first.");
  }

  const current = await client.send(
    new DescribeUserPoolClientCommand({
      UserPoolId: infra.userPoolId,
      ClientId: infra.clientId
    })
  );

  await client.send(
    new UpdateUserPoolClientCommand({
      UserPoolId: infra.userPoolId,
      ClientId: infra.clientId,
      ClientName: current.UserPoolClient?.ClientName,
      RefreshTokenValidity: current.UserPoolClient?.RefreshTokenValidity,
      AccessTokenValidity: current.UserPoolClient?.AccessTokenValidity,
      IdTokenValidity: current.UserPoolClient?.IdTokenValidity,
      TokenValidityUnits: current.UserPoolClient?.TokenValidityUnits,
      ReadAttributes: current.UserPoolClient?.ReadAttributes,
      WriteAttributes: current.UserPoolClient?.WriteAttributes,
      ExplicitAuthFlows: current.UserPoolClient?.ExplicitAuthFlows,
      SupportedIdentityProviders: providers,
      CallbackURLs: current.UserPoolClient?.CallbackURLs,
      LogoutURLs: current.UserPoolClient?.LogoutURLs,
      AllowedOAuthFlows: current.UserPoolClient?.AllowedOAuthFlows,
      AllowedOAuthScopes: current.UserPoolClient?.AllowedOAuthScopes,
      AllowedOAuthFlowsUserPoolClient: current.UserPoolClient?.AllowedOAuthFlowsUserPoolClient,
      PreventUserExistenceErrors: current.UserPoolClient?.PreventUserExistenceErrors,
      EnableTokenRevocation: current.UserPoolClient?.EnableTokenRevocation,
      EnablePropagateAdditionalUserContextData: current.UserPoolClient?.EnablePropagateAdditionalUserContextData,
      AuthSessionValidity: current.UserPoolClient?.AuthSessionValidity
    })
  );

  console.log(`Updated app client providers: ${providers.join(", ")}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
