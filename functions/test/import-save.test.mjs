import { databaseId } from "../src/resources.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { validateSave, restoreSave } from "../scripts/import-save.mjs";
import { getState } from "../src/game.mjs";

function sample() {
  return {
    format: "limiar-save-v1",
    character: {
      id: randomUUID(),
      name: "Íris",
      affinity: "Emissão",
      avatar: { seed: 120, portrait: 2, color: "#9EADD0" },
      attributes: { Corpo: 1, Agilidade: 1, Percepção: 2, Vontade: 0 },
      hp: 8,
      aura: 5,
      xp: 7,
      location: "adventure",
      node: "manifest",
      revision: 2,
      last_turn: 123456,
    },
    inventory: [
      { item: "ficha", quantity: 2 },
      { item: "cristal", quantity: 1 },
    ],
    journal: [
      {
        id: randomUUID(),
        revision: 1,
        title: "O cais",
        action: "Investigar o lacre",
        text: "O lacre se parte.",
        roll: {
          die: 13,
          bonus: 2,
          total: 15,
          dc: 10,
          success: true,
          attribute: "Percepção",
        },
        source: "authored",
        created: 123456,
      },
    ],
  };
}

test("Validate a legacy save offline, preserving historical portraits and journal rolls", () => {
  const input = sample();
  const save = validateSave(input);
  assert.equal(save.character.avatar.look, 0);
  assert.equal(save.character.avatar.color, "#9eadd0");
  assert.equal(save.character.inventory.ficha, 2);
  assert.equal(save.journal[0].roll.total, 15);
  assert.equal(
    validateSave({ ...input, inventory: input.inventory.toReversed() }).digest,
    save.digest,
  );
  assert.throws(
    () =>
      validateSave({ ...input, journal: [input.journal[0], input.journal[0]] }),
    /diário/,
  );
  assert.throws(
    () =>
      validateSave({
        ...input,
        inventory: [{ item: "imaginary", quantity: 1 }],
      }),
    /Item/,
  );
});

test(
  "Restore uses a verified UID, is idempotent and cannot overwrite a live character",
  { skip: !process.env.FIRESTORE_EMULATOR_HOST },
  async (t) => {
    const { initializeApp, deleteApp } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    const app = initializeApp(
      { projectId: "demo-limiar" },
      "import-test-" + randomUUID(),
    );
    const db = getFirestore(app, databaseId);
    t.after(async () => {
      await db.terminate();
      await deleteApp(app);
    });
    const email = "jogador@example.invalid",
      uid = randomUUID();
    const user = { uid, email, emailVerified: true, disabled: false };
    const auth = {
      getUserByEmail: async (address) => {
        assert.equal(address, email);
        return user;
      },
    };
    const raw = sample(),
      save = validateSave(raw);
    assert.equal(await restoreSave({ db, auth, email, save }), "restored");
    const loaded = await getState({ db, uid, aiEnabled: false });
    assert.equal(loaded.character.id, raw.character.id);
    assert.equal(loaded.character.avatar.look, 0);
    assert.equal(loaded.character.xp, 7);
    assert.equal(loaded.journal.length, 1);
    assert.equal(loaded.journal[0].action, "Investigar o lacre");
    const actor = db.doc("games/limiar").collection("characters").doc(uid);
    await actor.update({ revision: 3, xp: 12 });
    assert.equal(
      await restoreSave({ db, auth, email, save }),
      "already-imported",
    );
    assert.equal((await actor.get()).data().xp, 12);
    await assert.rejects(
      restoreSave({ db, auth, email, save: validateSave(sample()) }),
      /Já existe/,
    );
    user.uid = randomUUID();
    await assert.rejects(restoreSave({ db, auth, email, save }), /conflita/);
    user.emailVerified = false;
    await assert.rejects(
      restoreSave({ db, auth, email, save: validateSave(sample()) }),
      /verificado/,
    );
  },
);
