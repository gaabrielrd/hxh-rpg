import assert from "node:assert/strict";
import test from "node:test";
import { limiarApi, limiarRenderPortrait } from "../src/index.mjs";
import { databaseId, portraitBucketName } from "../src/resources.mjs";

test("the event trigger and both AI consumers use the campaign resources", () => {
  assert.equal(databaseId, "hxh-rpg");
  assert.equal(
    limiarRenderPortrait.__endpoint.eventTrigger.eventFilters.database,
    databaseId,
  );
  for (const fn of [limiarApi, limiarRenderPortrait]) {
    assert.deepEqual(
      fn.__endpoint.secretEnvironmentVariables.map(({ key }) => key),
      ["LIMIAR_OPENAI_API_KEY"],
    );
  }
});

test("portrait storage requires a dedicated bucket, distinct from the shared project's default", () => {
  const shared = "timekeeper.firebasestorage.app";
  for (const invalid of [
    undefined,
    "",
    shared,
    "gs://timekeeper-hxh-rpg",
    "timekeeper-hxh-rpg/path",
  ]) {
    assert.throws(() => portraitBucketName(invalid, shared), { status: 503 });
  }
  assert.equal(
    portraitBucketName("timekeeper-hxh-rpg", shared),
    "timekeeper-hxh-rpg",
  );
});

test(
  "campaign documents are isolated from documents with the same path in the default database",
  {
    skip: !process.env.FIRESTORE_EMULATOR_HOST,
  },
  async (t) => {
    const { initializeApp, deleteApp } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    const { randomUUID } = await import("node:crypto");
    const app = initializeApp(
      { projectId: "demo-limiar" },
      "isolation-test-" + randomUUID(),
    );
    const path = "games/limiar/characters/" + randomUUID();
    const game = getFirestore(app, databaseId);
    const shared = getFirestore(app);
    t.after(async () => {
      await game.doc(path).delete();
      await Promise.all([game.terminate(), shared.terminate()]);
      await deleteApp(app);
    });

    await game.doc(path).set({ name: "Peregrino" });
    assert.equal((await game.doc(path).get()).get("name"), "Peregrino");
    assert.equal((await shared.doc(path).get()).exists, false);
  },
);
