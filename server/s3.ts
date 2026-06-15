import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const defaultBucket = "socialign-assets-142517506420";
const defaultRegion = "us-east-1";

let client: S3Client | undefined;

function getS3Client() {
  if (!client) {
    client = new S3Client({ region: process.env.AWS_REGION ?? defaultRegion });
  }
  return client;
}

export function getScenarioAssetsBaseUrl() {
  return (
    process.env.SCENARIO_ASSETS_BASE_URL ??
    `https://${getScenarioBucket()}.s3.${process.env.AWS_REGION ?? defaultRegion}.amazonaws.com`
  );
}

export function getScenarioBucket() {
  return process.env.SCENARIO_S3_BUCKET ?? defaultBucket;
}

export function scenarioImageKey(scenarioId: string) {
  return `scenarios/${scenarioId}.png`;
}

export function scenarioImageUrl(scenarioId: string) {
  return `${getScenarioAssetsBaseUrl()}/${scenarioImageKey(scenarioId)}`;
}

export async function uploadScenarioImage(scenarioId: string, image: Buffer) {
  const command = new PutObjectCommand({
    Bucket: getScenarioBucket(),
    Key: scenarioImageKey(scenarioId),
    Body: image,
    ContentType: "image/png"
  });

  await getS3Client().send(command);
  return scenarioImageUrl(scenarioId);
}

export async function deleteScenarioImage(scenarioId: string) {
  const command = new DeleteObjectCommand({
    Bucket: getScenarioBucket(),
    Key: scenarioImageKey(scenarioId)
  });

  await getS3Client().send(command);
}
