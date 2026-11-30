import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { defineSecret, defineString } from "firebase-functions/params";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { createHttpHandler } from "./http.mjs";
import { processPortraitJob } from "./portraits.mjs";
import { databaseId, portraitBucketName } from "./resources.mjs";

const app = initializeApp();
const region = "southamerica-east1";
// Firebase CLI supplies the project dotenv during manifest discovery and at runtime.
const apiKey = process.env.LIMIAR_AI_ENABLED === "true"
  ? defineSecret("LIMIAR_OPENAI_API_KEY")
  : undefined;
const generationSecrets = apiKey ? [apiKey] : [];
const emails = defineString("LIMIAR_ALLOWED_EMAILS", {
  description: "E-mails convidados, separados por vírgula.",
  default: "",
});
const textModel = defineString("LIMIAR_OPENAI_TEXT_MODEL", {
  default: "gpt-6-luna",
});
const imageModel = defineString("LIMIAR_OPENAI_IMAGE_MODEL", {
  default: "gpt-image-2.6-flare",
});

const storageBucket = defineString("LIMIAR_STORAGE_BUCKET", {
  description: "Nome do bucket exclusivo do RPG, sem o prefixo gs://.",
});
function portraitStorage() {
  return getStorage(app).bucket(
    portraitBucketName(storageBucket.value(), app.options.storageBucket),
  );
}

// Importing local fixtures and running the emulator suite must never use a live AI key.
function generationKey() {
  if (
    !apiKey ||
    process.env.FUNCTIONS_EMULATOR === "true" ||
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  )
    return "";
  return apiKey.value();
}

export const limiarApi = onRequest(
  {
    region,
    timeoutSeconds: 60,
    maxInstances: 5,
    memory: "256MiB",
    invoker: "public",
    secrets: generationSecrets,
    cors: false,
  },
  createHttpHandler({
    verifyToken: (token) => getAuth(app).verifyIdToken(token, true),
    database: () => getFirestore(app, databaseId),
    storage: portraitStorage,
    generationKey,
    allowedEmails: () => emails.value(),
    textModel: () => textModel.value(),
  }),
);

export const limiarRenderPortrait = onDocumentCreated(
  {
    document: "games/limiar/characters/{uid}/portraitJobs/{jobId}",
    database: databaseId,
    region,
    timeoutSeconds: 240,
    memory: "512MiB",
    maxInstances: 3,
    retry: true,
    secrets: generationSecrets,
  },
  async (event) => {
    await processPortraitJob({
      db: getFirestore(app, databaseId),
      bucket: portraitStorage(),
      uid: event.params.uid,
      jobId: event.params.jobId,
      apiKey: generationKey(),
      imageModel: imageModel.value(),
    });
  },
);
