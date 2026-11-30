import { test } from "node:test";
import assert from "node:assert/strict";
import { provision } from "./provision-timekeeper.mjs";

const project = "timekeeper-d9a0a";
const number = "123456789012";
const siteId = "hxh-rpg-" + number;
const bucket = project + "-hxh-rpg-portraits";

function fixture() {
  const state = { apps: [], site: null, database: null, buckets: [], link: null };
  const writes = [];
  const rc = { targets: { [project]: { hosting: { writer: ["existing-site"] } } } };
  async function request(raw, { method = "GET", body } = {}) {
    const url = new URL(raw);
    const path = url.pathname;
    if (method !== "GET") writes.push(method + " " + path);
    if (url.hostname === "firebase.googleapis.com") {
      if (path.endsWith("/webApps")) {
        if (method === "GET") return { apps: state.apps };
        const data = { ...body, appId: "1:" + number + ":web:fixture" };
        state.apps.push(data);
        return { done: true, response: data };
      }
      assert.ok(path.endsWith("/projects/" + project));
      return { projectId: project, projectNumber: number };
    }
    if (url.hostname === "firebasehosting.googleapis.com") {
      if (method === "GET") return state.site;
      state.site = { ...body, defaultUrl: "https://" + siteId + ".web.app" };
      return state.site;
    }
    if (url.hostname === "firestore.googleapis.com") {
      if (method === "GET") return state.database;
      assert.equal(url.searchParams.get("databaseId"), "hxh-rpg");
      state.database = body;
      return { done: true, response: body };
    }
    if (url.hostname === "storage.googleapis.com") {
      if (method === "GET") return { items: state.buckets };
      if (method === "PATCH") {
        assert.equal(path, "/storage/v1/b/" + bucket);
        assert.equal(url.searchParams.get("ifMetagenerationMatch"), state.buckets[0].metageneration);
        Object.assign(state.buckets[0], body);
        return state.buckets[0];
      }
      state.buckets.push({ ...body, projectNumber: number });
      return body;
    }
    assert.equal(url.hostname, "firebasestorage.googleapis.com");
    if (method === "POST") state.link = { name: "projects/" + number + "/buckets/" + bucket };
    return state.link;
  }
  const run = (apply) => provision({ project, apply, request, rc, saveTargets: async () => {}, report() {} });
  return { run, state, rc, writes };
}

test("inventário e repetição preservam recursos do projeto", async () => {
  const { run, rc, state, writes } = fixture();
  await run(false);
  assert.equal(writes.length, 0);
  await run(true);
  assert.equal(writes.length, 5);
  assert.equal(state.site.appId, state.apps[0].appId);
  assert.equal(state.database.locationId, "southamerica-east1");
  assert.equal(state.buckets[0].iamConfiguration.publicAccessPrevention, "enforced");
  assert.deepEqual(rc.targets[project], { hosting: { writer: ["existing-site"], limiar: [siteId] }, storage: { limiar: [bucket] } });
  await run(true);
  assert.equal(writes.length, 5);
});

test("conflitos de alvo e de recurso interrompem antes de alterar a nuvem", async () => {
  for (const configure of [
    ({ rc }) => { rc.targets[project].storage = { limiar: [project + ".appspot.com"] }; },
    ({ state }) => { state.site = { appId: "outro-app" }; },
    ({ state }) => { state.database = { locationId: "nam5", type: "FIRESTORE_NATIVE" }; },
    ({ state }) => { state.buckets = [{ name: bucket, projectNumber: number, location: "southamerica-east1" }]; },
  ]) {
    const env = fixture();
    configure(env);
    await assert.rejects(env.run(true));
    assert.equal(env.writes.length, 0);
  }
});

test("ajusta somente o bucket existente já vinculado ao app do jogo", async () => {
  const { state, run, writes } = fixture();
  await run(true);
  const existing = state.buckets[0];
  existing.iamConfiguration.publicAccessPrevention = "inherited";
  existing.iamConfiguration.uniformBucketLevelAccess.enabled = false;
  existing.metageneration = "9";
  const before = writes.length;
  await run(false);
  assert.equal(writes.length, before);
  await run(true);
  assert.equal(writes.length, before + 1);
  assert.equal(writes.at(-1), "PATCH /storage/v1/b/" + bucket);
  assert.equal(existing.iamConfiguration.publicAccessPrevention, "enforced");
  assert.ok(existing.iamConfiguration.uniformBucketLevelAccess.enabled);
  await run(true);
  assert.equal(writes.length, before + 1);
});
