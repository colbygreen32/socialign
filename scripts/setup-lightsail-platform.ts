import { config } from "dotenv";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

config();

interface PlatformConfig {
  awsProfile: string;
  awsAccountId: string;
  region: string;
  availabilityZone: string;
  instanceName: string;
  staticIpName: string;
  keyPairName: string;
  bundleId: string;
  blueprintId: string;
  platformPath: string;
  ecrRepository: string;
  githubDeployRoleName: string;
  githubRepository?: string;
  socialignApiDomain: string;
}

interface PlatformState {
  instanceName: string;
  staticIpName: string;
  staticIpAddress?: string;
  ecrRepositoryUri?: string;
  githubDeployRoleArn?: string;
  sshPrivateKeyPath: string;
  sshPublicKeyPath: string;
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const configPath = path.resolve(repoRoot, "infra/lightsail-platform.json");
const statePath = path.resolve(repoRoot, "infra/lightsail-platform.state.json");
const sshDir = path.resolve(repoRoot, "infra/lightsail-platform/.ssh");
const bootstrapPath = path.resolve(repoRoot, "infra/lightsail-platform/instance-bootstrap.sh");

const platformConfig = JSON.parse(readFileSync(configPath, "utf8")) as PlatformConfig;

delete process.env.AWS_ACCESS_KEY_ID;
delete process.env.AWS_SECRET_ACCESS_KEY;
process.env.AWS_PROFILE = process.env.LIGHTSAIL_AWS_PROFILE ?? platformConfig.awsProfile;
process.env.AWS_REGION = platformConfig.region;

function awsJson(command: string) {
  const output = execSync(`aws ${command} --output json`, {
    encoding: "utf8",
    env: process.env
  });
  return JSON.parse(output) as Record<string, unknown>;
}

function aws(command: string) {
  execSync(`aws ${command}`, {
    encoding: "utf8",
    env: process.env,
    stdio: "inherit"
  });
}

function awsQuiet(command: string) {
  execSync(`aws ${command}`, {
    encoding: "utf8",
    env: process.env,
    stdio: "pipe"
  });
}

function loadState(): PlatformState | undefined {
  if (!existsSync(statePath)) {
    return undefined;
  }
  return JSON.parse(readFileSync(statePath, "utf8")) as PlatformState;
}

function saveState(state: PlatformState) {
  writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
}

function ensureSshKeyPair() {
  mkdirSync(sshDir, { recursive: true });
  const privateKeyPath = path.join(sshDir, platformConfig.keyPairName);
  const publicKeyPath = `${privateKeyPath}.pub`;

  if (!existsSync(privateKeyPath)) {
    execSync(`ssh-keygen -t rsa -b 4096 -f ${JSON.stringify(privateKeyPath)} -N "" -C ${platformConfig.keyPairName}`, {
      stdio: "inherit"
    });
  }

  try {
    awsJson(`lightsail get-key-pair --key-pair-name ${platformConfig.keyPairName}`);
  } catch {
    const publicKey = readFileSync(publicKeyPath, "utf8").trim();
    const escapedPublicKey = publicKey.replace(/'/g, "'\\''");
    aws(`lightsail import-key-pair --key-pair-name ${platformConfig.keyPairName} --public-key-base64 '${escapedPublicKey}'`);
  }

  return { privateKeyPath, publicKeyPath };
}

function ensureEcrRepository() {
  try {
    const existing = awsJson(`ecr describe-repositories --repository-names ${platformConfig.ecrRepository}`);
    const repo = (existing.repositories as Array<{ repositoryUri: string }>)[0];
    return repo.repositoryUri;
  } catch {
    const created = awsJson(
      `ecr create-repository --repository-name ${platformConfig.ecrRepository} --image-scanning-configuration scanOnPush=true`
    );
    const repo = (created.repository as { repositoryUri: string }).repositoryUri;
    return repo;
  }
}

function ensureInstance() {
  try {
    awsJson(`lightsail get-instance --instance-name ${platformConfig.instanceName}`);
    return;
  } catch {
    const userData = readFileSync(bootstrapPath, "utf8");
    const userDataFile = path.join(sshDir, "instance-user-data.sh");
    writeFileSync(userDataFile, userData);
    aws(
      `lightsail create-instances --instance-names ${platformConfig.instanceName} --availability-zone ${platformConfig.availabilityZone} --blueprint-id ${platformConfig.blueprintId} --bundle-id ${platformConfig.bundleId} --key-pair-name ${platformConfig.keyPairName} --user-data file://${userDataFile}`
    );
  }
}

function waitForInstanceRunning() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const instance = awsJson(`lightsail get-instance --instance-name ${platformConfig.instanceName}`);
    const state = (instance.instance as { state?: { name?: string } }).state?.name;
    if (state === "running") {
      return;
    }
    execSync("sleep 10");
  }
  throw new Error(`Timed out waiting for Lightsail instance ${platformConfig.instanceName} to start.`);
}

function ensureStaticIp() {
  try {
    awsJson(`lightsail get-static-ip --static-ip-name ${platformConfig.staticIpName}`);
  } catch {
    aws(`lightsail allocate-static-ip --static-ip-name ${platformConfig.staticIpName}`);
  }

  const staticIp = awsJson(`lightsail get-static-ip --static-ip-name ${platformConfig.staticIpName}`);
  const attachedTo = (staticIp.staticIp as { attachedTo?: string | null }).attachedTo;
  if (attachedTo !== platformConfig.instanceName) {
    aws(
      `lightsail attach-static-ip --static-ip-name ${platformConfig.staticIpName} --instance-name ${platformConfig.instanceName}`
    );
  }

  const refreshed = awsJson(`lightsail get-static-ip --static-ip-name ${platformConfig.staticIpName}`);
  return (refreshed.staticIp as { ipAddress: string }).ipAddress;
}

function openPlatformPorts() {
  for (const port of [22, 80, 443]) {
    try {
      awsQuiet(
        `lightsail open-instance-public-ports --instance-name ${platformConfig.instanceName} --port-info fromPort=${port},toPort=${port},protocol=tcp`
      );
    } catch {
      // Port may already be open.
    }
  }
}

function ensureGithubDeployRole(repositoryUri: string) {
  if (!platformConfig.githubRepository) {
    return undefined;
  }

  const roleName = platformConfig.githubDeployRoleName;
  const accountId = platformConfig.awsAccountId;
  const oidcArn = `arn:aws:iam::${accountId}:oidc-provider/token.actions.githubusercontent.com`;

  try {
    awsJson(`iam get-open-id-connect-provider --open-id-connect-provider-arn ${oidcArn}`);
  } catch {
    aws(
      `iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com --thumbprint-list 6938fd4d98bab03fa02195ae5485c0a00644d50e`
    );
  }

  const trustPolicy = {
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { Federated: oidcArn },
        Action: "sts:AssumeRoleWithWebIdentity",
        Condition: {
          StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
          StringLike: {
            "token.actions.githubusercontent.com:sub": `repo:${platformConfig.githubRepository}:ref:refs/heads/main`
          }
        }
      }
    ]
  };

  const permissionPolicy = {
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: ["ecr:GetAuthorizationToken"],
        Resource: "*"
      },
      {
        Effect: "Allow",
        Action: [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:CompleteLayerUpload",
          "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart"
        ],
        Resource: `arn:aws:ecr:${platformConfig.region}:${accountId}:repository/${platformConfig.ecrRepository}`
      }
    ]
  };

  try {
    awsJson(`iam get-role --role-name ${roleName}`);
  } catch {
    aws(
      `iam create-role --role-name ${roleName} --assume-role-policy-document '${JSON.stringify(trustPolicy)}'`
    );
  }

  aws(
    `iam put-role-policy --role-name ${roleName} --policy-name ${roleName}-ecr --policy-document '${JSON.stringify(permissionPolicy)}'`
  );

  return `arn:aws:iam::${accountId}:role/${roleName}`;
}

async function main() {
  const identity = awsJson("sts get-caller-identity");
  const accountId = String(identity.Account);
  if (accountId !== platformConfig.awsAccountId) {
    throw new Error(
      `Expected AWS account ${platformConfig.awsAccountId}, but profile resolved to ${accountId}.`
    );
  }

  console.log(`Using AWS account ${accountId} (${process.env.AWS_PROFILE}) in ${platformConfig.region}.`);

  const { privateKeyPath, publicKeyPath } = ensureSshKeyPair();
  const ecrRepositoryUri = ensureEcrRepository();
  ensureInstance();
  waitForInstanceRunning();
  const staticIpAddress = ensureStaticIp();
  openPlatformPorts();
  const githubDeployRoleArn = ensureGithubDeployRole(ecrRepositoryUri);

  const state: PlatformState = {
    instanceName: platformConfig.instanceName,
    staticIpName: platformConfig.staticIpName,
    staticIpAddress,
    ecrRepositoryUri,
    githubDeployRoleArn,
    sshPrivateKeyPath: privateKeyPath,
    sshPublicKeyPath: publicKeyPath
  };
  saveState(state);

  console.log("\nLightsail platform ready.");
  console.log(`  Instance: ${platformConfig.instanceName}`);
  console.log(`  Static IP: ${staticIpAddress}`);
  console.log(`  ECR repo: ${ecrRepositoryUri}`);
  if (githubDeployRoleArn) {
    console.log(`  GitHub deploy role: ${githubDeployRoleArn}`);
  }
  console.log(`  SSH key: ${privateKeyPath}`);
  console.log("\nNext steps:");
  console.log("  1. Point api DNS (e.g. api.socialign.app) at the static IP.");
  console.log("  2. Add the Lightsail static IP to your DigitalOcean MongoDB trusted sources.");
  console.log("  3. Configure GitHub secrets:");
  console.log("       LIGHTSAIL_HOST");
  console.log("       LIGHTSAIL_SSH_PRIVATE_KEY  (contents of the private key file above)");
  console.log("       SOCIALIGN_PRODUCTION_ENV   (apps/socialign.env contents)");
  if (githubDeployRoleArn) {
    console.log("       AWS_DEPLOY_ROLE_ARN");
  }
  console.log("  4. Push to main to trigger .github/workflows/deploy-socialign-api.yml");
  console.log(`  5. Set EXPO_PUBLIC_API_BASE_URL=https://${platformConfig.socialignApiDomain}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
