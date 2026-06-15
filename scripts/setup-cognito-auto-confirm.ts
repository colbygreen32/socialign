import { config } from "dotenv";
import { CognitoIdentityProviderClient, DescribeUserPoolCommand, UpdateUserPoolCommand } from "@aws-sdk/client-cognito-identity-provider";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

config();

const awsProfile = process.env.COGNITO_AWS_PROFILE ?? process.env.AWS_PROFILE ?? "socialign";
delete process.env.AWS_ACCESS_KEY_ID;
delete process.env.AWS_SECRET_ACCESS_KEY;
process.env.AWS_PROFILE = awsProfile;

const region = process.env.COGNITO_REGION ?? "us-east-1";
const userPoolId = process.env.COGNITO_USER_POOL_ID ?? "us-east-1_dIajYyC81";
const functionName = "socialign-cognito-pre-signup";
const roleName = "socialign-cognito-pre-signup";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const lambdaSource = path.resolve(scriptDir, "../infra/lambda/cognito-pre-signup.mjs");
const zipPath = path.resolve(scriptDir, "../infra/lambda/cognito-pre-signup.zip");

function aws(command: string) {
  return execSync(`aws ${command} --region ${region} --output json`, {
    encoding: "utf8",
    env: process.env
  });
}

function awsText(command: string) {
  execSync(`aws ${command} --region ${region}`, {
    encoding: "utf8",
    env: process.env,
    stdio: "inherit"
  });
}

async function main() {
  const accountId = JSON.parse(aws("sts get-caller-identity")).Account as string;
  const roleArn = `arn:aws:iam::${accountId}:role/${roleName}`;

  try {
    aws(`iam get-role --role-name ${roleName}`);
  } catch {
    const trust = JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { Service: "lambda.amazonaws.com" },
          Action: "sts:AssumeRole"
        }
      ]
    });
    awsText(`iam create-role --role-name ${roleName} --assume-role-policy-document '${trust}'`);
    awsText(
      `iam attach-role-policy --role-name ${roleName} --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole`
    );
    console.log(`Created IAM role ${roleName}.`);
    await sleep(10_000);
  }

  execSync(`zip -j ${JSON.stringify(zipPath)} ${JSON.stringify(lambdaSource)}`, { stdio: "inherit" });

  let functionArn: string;
  try {
    const existing = JSON.parse(aws(`lambda get-function --function-name ${functionName}`));
    functionArn = existing.Configuration.FunctionArn as string;
    awsText(`lambda update-function-code --function-name ${functionName} --zip-file fileb://${zipPath}`);
    console.log(`Updated Lambda ${functionName}.`);
  } catch {
    const created = JSON.parse(
      aws(
        `lambda create-function --function-name ${functionName} --runtime nodejs20.x --handler cognito-pre-signup.handler --role ${roleArn} --zip-file fileb://${zipPath}`
      )
    );
    functionArn = created.FunctionArn as string;
    console.log(`Created Lambda ${functionName}.`);
  }

  try {
    aws(
      `lambda add-permission --function-name ${functionName} --statement-id cognito-pre-signup --action lambda:InvokeFunction --principal cognito-idp.amazonaws.com --source-arn arn:aws:cognito-idp:${region}:${accountId}:userpool/${userPoolId}`
    );
  } catch {
    // Permission already exists.
  }

  const client = new CognitoIdentityProviderClient({ region });
  const pool = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  const current = pool.UserPool;
  if (!current) {
    throw new Error(`User pool ${userPoolId} not found.`);
  }

  await client.send(
    new UpdateUserPoolCommand({
      UserPoolId: userPoolId,
      LambdaConfig: {
        ...current.LambdaConfig,
        PreSignUp: functionArn
      },
      AutoVerifiedAttributes: []
    })
  );

  const infraPath = path.resolve("infra/cognito.json");
  const infra = JSON.parse(readFileSync(infraPath, "utf8")) as Record<string, unknown>;
  infra.autoConfirmSignUp = true;
  infra.preSignUpLambdaArn = functionArn;
  writeFileSync(infraPath, `${JSON.stringify(infra, null, 2)}\n`);

  console.log(`User pool ${userPoolId} now auto-confirms new sign-ups (no email verification).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
