import { databaseId } from "../src/resources.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getState, play } from "../src/game.mjs";

const skip =
  !process.env.FIRESTORE_EMULATOR_HOST &&
  "Set FIRESTORE_EMULATOR_HOST using firebase emulators:exec.";
const projectId = "demo-limiar";
const avatar = { seed: 120, color: "#9eadd0", portrait: 2, look: 2 };

test(
  "Shared campaign, private journals, atomic trades, and narration retries",
  { skip },
  async (t) => {
    const { initializeApp, deleteApp } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    const app = initializeApp({ projectId }, "game-test-" + randomUUID());
    const db = getFirestore(app, databaseId);
    const game = db.doc("games/limiar");
    const owner = "owner-" + randomUUID();
    const peer = "peer-" + randomUUID();
    const outsider = "outsider-" + randomUUID();
    const state = (uid) => getState({ db, uid, aiEnabled: false });
    const submit = (uid, body, apiKey = "") =>
      play({ db, uid, body: { requestId: randomUUID(), ...body }, apiKey });
    t.after(async () => {
      await db.terminate();
      await deleteApp(app);
    });

    const ownerState = await submit(owner, {
      type: "create",
      name: "Roda",
      affinity: "Reforço",
      avatar,
    });
    const peerState = await submit(peer, {
      type: "create",
      name: "Iris",
      affinity: "Emissão",
      avatar,
    });
    const a = ownerState.character.id,
      b = peerState.character.id;
    assert.notEqual(a, owner);
    assert.equal(ownerState.character.avatar.look, 2);
    assert.equal(ownerState.character.revision, 0);
    assert.equal((await state(outsider)).character, null);

    const firstTurn = {
      type: "turn",
      choiceId: "mogging",
      revision: 0,
      requestId: randomUUID(),
    };
    const [first, replay] = await Promise.all([
      submit(owner, firstTurn),
      submit(owner, firstTurn),
    ]);
    assert.equal(first.character.revision, 1);
    assert.equal(replay.character.xp, first.character.xp);
    assert.equal(first.journal.length, 1);
    assert.equal(first.journal[0].action, "Mandar um mogging");
    assert.equal((await state(peer)).journal.length, 0);
    await assert.rejects(
      submit(owner, { type: "turn", choiceId: "a", revision: 0 }),
      { status: 409 },
    );

    const originalFetch = globalThis.fetch;
    let requests = 0,
      release,
      started;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const reached = new Promise((resolve) => {
      started = resolve;
    });
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses")
        return originalFetch(url, options);
      requests++;
      const payload = JSON.parse(options.body);
      assert.equal(payload.store, false);
      assert.equal(payload.text.format.type, "json_schema");
      assert.equal(payload.model, "gpt-6-luna");
      const input = JSON.parse(payload.input);
      assert.equal(input.history[0].action, "Mandar um mogging");
      started();
      await held;
      return Response.json({
        output: [
          {
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  choiceId: input.options[0].choiceId,
                  text: "O casco responde à sua voz.",
                }),
              },
            ],
          },
        ],
      });
    };
    try {
      const paid = {
        type: "turn",
        text: "Escutar a voz do cais",
        revision: 1,
        requestId: randomUUID(),
      };
      const inFlight = submit(owner, paid, "test-only");
      await Promise.race([
        reached,
        inFlight.then(() => assert.fail("Expected a narrator request")),
      ]);
      await assert.rejects(submit(owner, paid, "test-only"), { status: 409 });
      release();
      assert.equal((await inFlight).journal[0].source, "ai");
      assert.equal((await submit(owner, paid, "test-only")).journal.length, 2);
      assert.equal(requests, 1);
      const quotaRef = game
        .collection("characters")
        .doc(owner)
        .collection("system")
        .doc("narration");
      await quotaRef.set({
        times: Array.from(
          { length: 40 },
          (_, i) => Date.now() - (i + 1) * 60000,
        ),
      });
      await assert.rejects(
        submit(
          owner,
          { type: "turn", text: "Olhar outra vez", revision: 2 },
          "test-only",
        ),
        { status: 429 },
      );
      const fallback = await submit(
        owner,
        { type: "turn", choiceId: "a", revision: 2 },
        "test-only",
      );
      assert.equal(fallback.journal[0].source, "authored-fallback");
      assert.equal(requests, 1);
    } finally {
      release();
      globalThis.fetch = originalFetch;
    }

    await submit(owner, { type: "travel", location: "city" });
    const atCity = await submit(peer, { type: "travel", location: "city" });
    const view = atCity.players.find((player) => player.id === a);
    assert.equal(view.avatar.look, 2);
    assert.equal(JSON.stringify(view).includes(owner), false);
    assert.equal(view.attributes, undefined);
    const message = "Um guizo sob a ponte " + randomUUID();
    await submit(owner, { type: "post", text: message });
    assert.ok((await state(peer)).posts.some((post) => post.text === message));
    await assert.rejects(
      submit(owner, { type: "post", text: "Segunda pista" }),
      { status: 429 },
    );
    const offer = { type: "offer", to: b, give: "cobre", want: "cristal" };
    const proposal = await submit(owner, offer);
    const offerId = proposal.offers.find((item) => item.to === b).id;
    await assert.rejects(submit(owner, offer), { status: 409 });
    await assert.rejects(submit(owner, { type: "accept", id: offerId }), {
      status: 403,
    });

    const accepted = await Promise.allSettled([
      submit(peer, { type: "accept", id: offerId }),
      submit(peer, { type: "accept", id: offerId }),
    ]);
    assert.equal(
      accepted.filter((result) => result.status === "fulfilled").length,
      1,
    );
    const afterA = await state(owner),
      afterB = await state(peer);
    assert.equal(
      afterA.character.items.find((item) => item.id === "cristal").quantity,
      1,
    );
    assert.equal(
      afterB.character.items.find((item) => item.id === "cobre").quantity,
      1,
    );
    assert.equal(
      afterA.character.items.some((item) => item.id === "cobre"),
      false,
    );
    assert.equal(
      afterB.character.items.some((item) => item.id === "cristal"),
      false,
    );
    assert.equal(
      afterA.offers.find((o) => o.id === offerId).status,
      "accepted",
    );
    assert.equal(afterB.journal.length, 0);
    assert.equal((await state(outsider)).posts.length, 0);
  },
);
