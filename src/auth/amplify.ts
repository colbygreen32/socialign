import { Amplify } from "aws-amplify";

const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID;
const userPoolClientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
const domain = import.meta.env.VITE_COGNITO_DOMAIN;

export function configureAmplify() {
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
            redirectSignIn: [`${window.location.origin}/auth/callback`],
            redirectSignOut: [`${window.location.origin}/login`],
            responseType: "code"
          },
          email: true
        }
      }
    }
  });
}

export function isAuthConfigured() {
  return Boolean(userPoolId && userPoolClientId && domain);
}
