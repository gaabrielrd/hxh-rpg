import { databaseId } from "../src/resources.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  getPortrait,
  processPortraitJob,
  requestPortrait,
} from "../src/portraits.mjs";

test("illustration orders require an enabled campaign, description and stable request ID", async () => {
  const uid = "test";
  await assert.rejects(requestPortrait({ uid, aiEnabled: false }), {
    status: 503,
  });
  await assert.rejects(
    requestPortrait({ uid, aiEnabled: true, body: { description: "a" } }),
    { status: 400 },
  );
  await assert.rejects(
    requestPortrait({
      uid,
      aiEnabled: true,
      body: { description: "Um viajante do porto" },
    }),
    { status: 400 },
  );
});

test(
  "async portrait jobs, retries, allowance and city-only visibility",
  {
    skip: !process.env.FIRESTORE_EMULATOR_HOST && "Requires Firestore emulator",
  },
  async (t) => {
    const { Firestore } = await import("@google-cloud/firestore");
    const db = new Firestore({
      projectId: process.env.GCLOUD_PROJECT || "demo-limiar",
      databaseId,
    });
    const uid = randomUUID();
    const visitor = randomUUID();
    const id = randomUUID();
    const characters = db.collection("games/limiar/characters");
    await Promise.all([
      characters.doc(uid).set({ id, location: "city", portraitVersion: 0 }),
      characters.doc(visitor).set({ id: randomUUID(), location: "adventure" }),
    ]);
    t.after(async () => {
      await Promise.all([
        db.recursiveDelete(characters.doc(uid)),
        db.recursiveDelete(characters.doc(visitor)),
      ]);
      await db.terminate();
    });

    const objects = new Map();
    const bucket = {
      file: (path) => ({
        exists: async () => [objects.has(path)],
        download: async () => [objects.get(path)],
        save: async (buffer) => {
          assert.ok(!objects.has(path));
          objects.set(path, buffer);
        },
        delete: async () => {
          objects.delete(path);
        },
      }),
    };
    const image = Buffer.from("RIFF0000WEBPtest");
    let shouldFail = false;
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    const provider = t.mock.method(
      globalThis,
      "fetch",
      async (url, options) => {
        assert.equal(url, "https://api.openai.com/v1/images/generations");
        assert.equal(options.headers.Authorization, "Bearer test-key");
        const payload = JSON.parse(options.body);
        assert.equal(payload.output_format, "webp");
        started.resolve();
        await release.promise;
        return shouldFail
          ? Response.json({ error: {} }, { status: 400 })
          : Response.json({ data: [{ b64_json: image.toString("base64") }] });
      },
    );
    const request = (requestId) =>
      requestPortrait({
        db,
        uid,
        aiEnabled: true,
        body: {
          requestId,
          description: "Cartógrafa de cabelo curto e capa azul.",
        },
      });
    const status = (job) =>
      getPortrait({
        db,
        bucket,
        uid,
        aiEnabled: true,
        query: { status: "1", ...(job && { job }) },
      });
    const run = (jobId) =>
      processPortraitJob({ db, bucket, uid, jobId, apiKey: "test-key" });
    const jobId = randomUUID();
    const [first, duplicate] = await Promise.all([
      request(jobId),
      request(jobId),
    ]);
    assert.deepEqual([first.status, duplicate.status].sort(), [200, 202]);
    assert.equal((await status()).body.status, "queued");
    await assert.rejects(request(randomUUID()), { status: 409 });
    const firstDelivery = run(jobId);
    await started.promise;
    await assert.rejects(run(jobId), /portrait_in_progress/);
    release.resolve();
    await firstDelivery;
    await run(jobId);
    assert.equal(provider.mock.callCount(), 1);
    assert.equal((await status(jobId)).body.status, "ready");
    const oldVersion = (await characters.doc(uid).get()).get("portraitVersion");
    const oldUrl = (await status(jobId)).body.url;
    assert.equal(oldUrl, "/api/portrait?v=" + oldVersion);
    const fromCity = () =>
      getPortrait({ db, bucket, uid: visitor, query: { player: id } });
    await assert.rejects(fromCity(), { status: 404 });
    await characters.doc(visitor).update({ location: "city" });
    assert.deepEqual((await fromCity()).body, image);
    await characters.doc(uid).update({ location: "adventure" });
    await assert.rejects(fromCity(), { status: 404 });
    assert.deepEqual(
      (await getPortrait({ db, bucket, uid, query: {} })).body,
      image,
    );

    shouldFail = true;
    const failedId = randomUUID();
    await request(failedId);
    await run(failedId);
    const failed = (await status(failedId)).body;
    assert.equal(failed.status, "failed");
    assert.equal(failed.url, oldUrl);
    assert.equal(
      (await characters.doc(uid).get()).get("portraitVersion"),
      oldVersion,
    );

    shouldFail = false;
    const last = randomUUID();
    await request(last);
    // Recover a worker crash between the Storage upload and the Firestore commit.
    await characters
      .doc(uid)
      .collection("portraitJobs")
      .doc(last)
      .update({ status: "running" });
    objects.set("limiar/portraits/" + uid + "/" + last + ".webp", image);
    const beforeRecovery = provider.mock.callCount();
    await run(last);
    assert.equal(provider.mock.callCount(), beforeRecovery);
    assert.ok(
      (await characters.doc(uid).get()).get("portraitVersion") > oldVersion,
    );
    assert.equal(objects.size, 1);
    await assert.rejects(request(randomUUID()), { status: 429 });
    assert.equal((await request(jobId)).status, 200);
  },
);
