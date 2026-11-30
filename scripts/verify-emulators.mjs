import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:5000",
  auth = "http://127.0.0.1:9099";
const json = { "content-type": "application/json" };
const project = "demo-limiar";
assert.ok(
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
  "Use firebase emulators:exec para o smoke test.",
);
assert.ok(
  process.env.FIRESTORE_EMULATOR_HOST,
  "O teste exige o emulador de Firestore.",
);
const getState = (token) =>
  fetch(base + "/api/state", {
    headers: token ? { authorization: "Bearer " + token } : {},
  });
const signup = async (email) => {
  const body = { email, password: "Emulator1234!", returnSecureToken: true };
  const r = await fetch(
    auth + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=localtest",
    { method: "POST", headers: json, body: JSON.stringify(body) },
  );
  assert.equal(r.status, 200);
  return { body, token: (await r.json()).idToken };
};
const verify = async (identity) => {
  const { token, body } = identity;
  const send = await fetch(
    auth +
      "/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=localtest",
    {
      method: "POST",
      headers: json,
      body: JSON.stringify({ requestType: "VERIFY_EMAIL", idToken: token }),
    },
  );
  assert.equal(send.status, 200);
  const codes = await (
    await fetch(auth + "/emulator/v1/projects/" + project + "/oobCodes")
  ).json();
  const oob = codes.oobCodes.find((code) => code.email === body.email);
  assert.ok(oob);
  const activate = await fetch(
    auth + "/identitytoolkit.googleapis.com/v1/accounts:update?key=localtest",
    {
      method: "POST",
      headers: json,
      body: JSON.stringify({ oobCode: oob.oobCode }),
    },
  );
  assert.equal(activate.status, 200);
  const login = await fetch(
    auth +
      "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=localtest",
    { method: "POST", headers: json, body: JSON.stringify(body) },
  );
  assert.equal(login.status, 200);
  return (await login.json()).idToken;
};
const html = await (await fetch(base)).text();
assert.match(html, /Limiar · Crônicas de Aura/);
assert.match(html, /<script type="module"/);
const anon = await getState();
assert.equal(anon.status, 401, await anon.text());
const member = await signup("fixture@example.invalid");
assert.equal((await getState(member.token)).status, 403);
const outsider = await verify(await signup("outside-fixture@example.invalid"));
assert.equal((await getState(outsider)).status, 403);
const friend = await verify(member);
const read = await getState(friend);
assert.equal(read.status, 200, await read.clone().text());
assert.equal((await read.json()).character, null);
const headers = { ...json, authorization: "Bearer " + friend, origin: base };
const play = async (command) => {
  const r = await fetch(base + "/api/play", {
    method: "POST",
    headers,
    body: JSON.stringify({ requestId: randomUUID(), ...command }),
  });
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
};
const created = await play({
  type: "create",
  name: "Roda Fixture",
  avatar: { seed: 120, color: "#9eadd0", portrait: 2, look: 2 },
  affinity: "Reforço",
});
assert.equal(created.character.avatar.look, 2);
const travel = await play({ type: "travel", location: "city" });
assert.equal(travel.character.location, "city");
const portrait = await fetch(base + "/api/portrait?status=1", { headers });
assert.equal(portrait.status, 200, await portrait.clone().text());
assert.equal((await portrait.json()).enabled, false);
const deniedImage = await fetch(base + "/api/portrait");
assert.equal(deniedImage.status, 401);
const blank = await fetch(base + "/api/state", {
  headers: { "oai-authenticated-user-id": member.body.email },
});
assert.equal(blank.status, 401);
console.log(
  "PASS Hosting SPA, API rewrite, anonymous / unverified / outsider denied, allowed verified sign-in, persistent character creation/look, city entry, authenticated private portrait status, spoofed headers rejected. No OpenAI call.",
);
