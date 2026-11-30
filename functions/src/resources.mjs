// Dedicated Firestore database in the shared Firebase project, used by both the app and its importer.
export const databaseId = "hxh-rpg";

export function portraitBucketName(configuredName, defaultBucket) {
  const name = configuredName?.trim();
  if (
    !name ||
    !/^[a-z0-9][a-z0-9._-]+[a-z0-9]$/.test(name) ||
    name === defaultBucket
  ) {
    throw Object.assign(
      new Error(
        "Configure o bucket exclusivo da campanha em LIMIAR_STORAGE_BUCKET.",
      ),
      { status: 503 },
    );
  }
  return name;
}
