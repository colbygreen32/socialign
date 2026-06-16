import { Amplify } from "aws-amplify";
import { cognitoConfig } from "@/lib/config";

let configured = false;

export function configureAmplify() {
  if (configured) {
    return;
  }

  const { userPoolId, userPoolClientId, domain } = cognitoConfig;
  if (!userPoolId || !userPoolClientId || !domain) {
    throw new Error("Missing Cognito environment variables.");
  }

  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId,
        userPoolClientId,
        loginWith: {
          oauth: {
            domain,
            scopes: ["openid", "email", "profile"],
            redirectSignIn: ["socialign://auth/callback"],
            redirectSignOut: ["socialign://login"],
            responseType: "code"
          },
          email: true
        }
      }
    }
  });

  configured = true;
}
