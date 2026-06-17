import { CopyObjectCommand, DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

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
  return `scenarios/images/${scenarioId}.png`;
}

export function scenarioOpeningAudioKey(scenarioId: string) {
  return `scenarios/audio/${scenarioId}.mp3`;
}

export const legacyScenarioImageKey = (scenarioId: string) => `scenarios/${scenarioId}.png`;

export const legacyScenarioOpeningAudioKey = (scenarioId: string) => `scenarios/${scenarioId}/opening.mp3`;

export function scenarioImageUrl(scenarioId: string) {
  return `${getScenarioAssetsBaseUrl()}/${scenarioImageKey(scenarioId)}`;
}

export function scenarioOpeningAudioUrl(scenarioId: string) {
  return `${getScenarioAssetsBaseUrl()}/${scenarioOpeningAudioKey(scenarioId)}`;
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

export async function uploadScenarioOpeningAudio(scenarioId: string, audio: Buffer) {
  const command = new PutObjectCommand({
    Bucket: getScenarioBucket(),
    Key: scenarioOpeningAudioKey(scenarioId),
    Body: audio,
    ContentType: "audio/mpeg"
  });

  await getS3Client().send(command);
  return scenarioOpeningAudioUrl(scenarioId);
}

export async function deleteScenarioOpeningAudio(scenarioId: string) {
  const command = new DeleteObjectCommand({
    Bucket: getScenarioBucket(),
    Key: scenarioOpeningAudioKey(scenarioId)
  });

  await getS3Client().send(command);
}

async function objectExists(key: string) {
  try {
    await getS3Client().send(
      new HeadObjectCommand({
        Bucket: getScenarioBucket(),
        Key: key
      })
    );
    return true;
  } catch {
    return false;
  }
}

export async function moveScenarioObject(sourceKey: string, destinationKey: string) {
  if (sourceKey === destinationKey) {
    return "skipped" as const;
  }

  if (!(await objectExists(sourceKey))) {
    return "missing" as const;
  }

  const bucket = getScenarioBucket();
  await getS3Client().send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${sourceKey}`,
      Key: destinationKey
    })
  );

  try {
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: sourceKey
      })
    );
    return "moved" as const;
  } catch {
    return "copied" as const;
  }
}

export async function deleteScenarioImage(scenarioId: string) {
  const command = new DeleteObjectCommand({
    Bucket: getScenarioBucket(),
    Key: scenarioImageKey(scenarioId)
  });

  await getS3Client().send(command);
}
