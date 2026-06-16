export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8787";

export const cognitoConfig = {
  userPoolId: process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID,
  userPoolClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID,
  domain: process.env.EXPO_PUBLIC_COGNITO_DOMAIN
};

export function isAuthConfigured() {
  return Boolean(cognitoConfig.userPoolId && cognitoConfig.userPoolClientId && cognitoConfig.domain);
}
