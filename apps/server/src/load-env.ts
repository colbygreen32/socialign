import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverSrcDir = path.dirname(fileURLToPath(import.meta.url));
const repoRootEnv = path.resolve(serverSrcDir, "../../../.env");
const serverEnv = path.resolve(serverSrcDir, "../.env");

config({ path: repoRootEnv });
config({ path: serverEnv });
