import { test } from "node:test";
import assert from "node:assert/strict";
import { createHttpHandler } from "../src/http.mjs";

const owner = {
  uid: "player-a",
  email: "Player@example.com",
  email_verified: true,
};
const invited = "other@example.com, PLAYER@EXAMPLE.COM";

function stateRequest({
  authorization,
  user,
  emails = invited,
  method = "GET",
  path = "/api/state",
  body,
  size,
} = {}) {
  let stateReads = 0;
  const handler = createHttpHandler({
    verifyToken: async (token) => {
      if (token !== "valid-local-token" || !user)
        throw Object.assign(new Error("invalid"), {
          code: "auth/argument-error",
        });
      return user;
    },
    allowedEmails: () => emails,
    database: () => ({}),
    storage: () => {
      throw new Error("unexpected storage request");
    },
    generationKey: () => "",
    textModel: () => "test-model",
    readState: async ({ uid, aiEnabled }) => {
      stateReads += 1;
      return { uid, ai: aiEnabled };
    },
  });
  const req = {
    method,
    originalUrl: path,
    body,
    rawBody: size == null ? undefined : Buffer.alloc(size),
    get: (name) => (name === "Authorization" ? authorization : undefined),
    is: (type) => type === "application/json",
  };
  const response = {
    headers: {},
    set(key, value) {
      Object.assign(
        this.headers,
        typeof key === "object" ? key : { [key]: value },
      );
      return this;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return handler(req, response).then(() => ({ ...response, stateReads }));
}

test("authenticated invited player receives their state through the Hosting path", async () => {
  const result = await stateRequest({
    authorization: "Bearer valid-local-token",
    user: owner,
  });
  assert.equal(result.code, 200);
  assert.equal(result.stateReads, 1);
  assert.deepEqual(result.body, { uid: "player-a", ai: false });
  assert.equal(result.headers["Cache-Control"], "private, no-store");
  assert.equal(result.headers.Vary, "Authorization");
});

test("login and invite checks run before any state is read", async () => {
  for (const [input, status] of [
    [{}, 401],
    [{ authorization: "Bearer expired-token", user: owner }, 401],
    [
      {
        authorization: "Bearer valid-local-token",
        user: { ...owner, email_verified: false },
      },
      403,
    ],
    [
      {
        authorization: "Bearer valid-local-token",
        user: { ...owner, email: "other@uninvited.example" },
      },
      403,
    ],
    [
      { authorization: "Bearer valid-local-token", user: owner, emails: "" },
      403,
    ],
  ]) {
    const result = await stateRequest(input);
    assert.equal(result.code, status);
    assert.equal(result.stateReads, 0);
    assert.equal(result.headers["Cache-Control"], "private, no-store");
  }
});

test("functions reject unknown paths, wrong methods and oversized mutations", async () => {
  const request = { authorization: "Bearer valid-local-token", user: owner };
  assert.equal(
    (await stateRequest({ ...request, path: "/api/absent" })).code,
    404,
  );
  const wrongMethod = await stateRequest({ ...request, path: "/api/play" });
  assert.equal(wrongMethod.code, 405);
  assert.equal(wrongMethod.headers.Allow, "POST");
  const large = await stateRequest({
    ...request,
    path: "/api/play",
    method: "POST",
    body: {},
    size: 8193,
  });
  assert.equal(large.code, 413);
});
