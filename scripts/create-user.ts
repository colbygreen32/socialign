import "dotenv/config";
import { closeDb } from "../apps/server/src/db";
import type { AuthClaims } from "../apps/server/src/auth";
import { getOrCreateUserFromAuth } from "../apps/server/src/users";

async function main() {
  const [firstName, lastName, email, cognitoSub] = process.argv.slice(2);

  if (!firstName || !lastName || !email || !cognitoSub) {
    throw new Error("Usage: npm run create:user -- <firstName> <lastName> <email> <cognitoSub>");
  }

  const auth: AuthClaims = {
    sub: cognitoSub,
    email,
    givenName: firstName,
    familyName: lastName
  };

  const user = await getOrCreateUserFromAuth(auth);
  console.log(JSON.stringify(user, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
