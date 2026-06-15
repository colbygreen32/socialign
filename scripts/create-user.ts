import "dotenv/config";
import { closeDb } from "../server/db";
import { buildUser, getUserById, insertUser } from "../server/users";

async function main() {
  const [firstName, lastName, ipAddress] = process.argv.slice(2);

  if (!firstName || !lastName || !ipAddress) {
    throw new Error("Usage: npm run create:user -- <firstName> <lastName> <ipAddress>");
  }

  const user = buildUser({ firstName, lastName, ipAddress });
  const existing = await getUserById(user.id);
  await insertUser(user);

  console.log(
    existing
      ? `Updated user ${user.id} in ${process.env.MONGODB_DB ?? "socialign"}.users`
      : `Created user ${user.id} in ${process.env.MONGODB_DB ?? "socialign"}.users`
  );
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
