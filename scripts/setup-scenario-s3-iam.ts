import { config } from "dotenv";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

config();

const awsProfile = process.env.SCENARIO_AWS_PROFILE ?? process.env.AWS_PROFILE ?? "socialign";
delete process.env.AWS_ACCESS_KEY_ID;
delete process.env.AWS_SECRET_ACCESS_KEY;
process.env.AWS_PROFILE = awsProfile;

const region = process.env.AWS_REGION ?? "us-east-1";
const userName = "socialign-scenario-uploader";
const policyName = "SocialignScenarioUpload";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const policyPath = path.resolve(scriptDir, "../infra/scenario-uploader-iam.json");

function aws(command: string) {
  execSync(`aws ${command} --region ${region}`, {
    encoding: "utf8",
    env: process.env,
    stdio: "inherit"
  });
}

async function main() {
  const policyDocument = readFileSync(policyPath, "utf8").trim();
  aws(
    `iam put-user-policy --user-name ${userName} --policy-name ${policyName} --policy-document '${policyDocument}'`
  );
  console.log(`Updated inline policy ${policyName} on ${userName}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
