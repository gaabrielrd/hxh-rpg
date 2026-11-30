// Offline validation by default. With --apply, the Firebase Admin SDK verifies
// the destination account and creates the entire character in one transaction.
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { databaseId } from "../src/resources.mjs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { affinities, items, world } from "../src/world.mjs";

const attributes = ["Corpo", "Agilidade", "Percepção", "Vontade"];
const required = (condition, message) => {
  if (!condition) throw new Error(message);
};
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value >= min && value <= max;
const validId = (value) =>
  typeof value === "string" &&
  /^[a-zA-Z0-9_-]{1,100}$/.test(value) &&
  !/^__.*__$/.test(value);
const has = (object, key) =>
  typeof key === "string" && Object.hasOwn(object, key);
const string = (value, min, max) =>
  typeof value === "string" && value.length >= min && value.length <= max;

function validateRoll(roll) {
  if (roll === null) return null;
  required(
    record(roll) &&
      attributes.includes(roll.attribute) &&
      integer(roll.die, 1, 20) &&
      integer(roll.bonus) &&
      integer(roll.dc) &&
      roll.total === roll.bonus + roll.die &&
      roll.success === roll.total >= roll.dc,
    "Rolagem inválida no diário.",
  );
  const { attribute, die, bonus, dc, total, success } = roll;
  return { attribute, die, bonus, dc, total, success };
}

export function validateSave(input) {
  required(
    record(input) && input.format === "limiar-save-v1",
    "Formato esperado: limiar-save-v1.",
  );
  const c = input.character;
  required(
    record(c) &&
      validId(c.id) &&
      string(c.name, 2, 32) &&
      has(affinities, c.affinity),
    "Identidade ou afinidade inválida.",
  );
  required(
    has(world, c.node) && ["city", "adventure"].includes(c.location),
    "Local ou cena desconhecida no save.",
  );
  required(
    [c.hp, c.aura, c.xp, c.revision, c.last_turn].every((n) => integer(n)),
    "Vida, aura, XP, revisão ou data inválida.",
  );
  const a = c.avatar;
  required(
    record(a) &&
      integer(a.seed, 0, 999999) &&
      integer(a.portrait, 0, 3) &&
      (a.look === undefined || integer(a.look, 0, 2)) &&
      typeof a.color === "string" &&
      /^#[a-f0-9]{6}$/i.test(a.color),
    "Retrato inválido.",
  );
  required(
    record(c.attributes) && attributes.every((k) => integer(c.attributes[k])),
    "Atributos inválidos.",
  );
  required(
    Array.isArray(input.inventory) && Array.isArray(input.journal),
    "Informe as listas inventory e journal.",
  );
  // One transaction creates the sheet, mapping, receipt, and each journal entry.
  required(
    input.journal.length <= 497,
    "O diário ultrapassa o limite de uma restauração atômica (497 entradas).",
  );

  const inventory = {};
  for (const entry of input.inventory) {
    required(
      record(entry) &&
        has(items, entry.item) &&
        !has(inventory, entry.item) &&
        integer(entry.quantity),
      "Item inválido ou repetido.",
    );
    inventory[entry.item] = entry.quantity;
  }
  const ids = new Set();
  const revisions = new Set();
  const journal = input.journal
    .map((entry) => {
      required(
        record(entry) &&
          validId(entry.id) &&
          !ids.has(entry.id) &&
          integer(entry.revision, 1, c.revision) &&
          !revisions.has(entry.revision),
        "Identificador ou revisão repetida ou inválida no diário.",
      );
      required(
        string(entry.title, 1, 500) &&
          string(entry.action, 1, 500) &&
          string(entry.text, 1, 4000) &&
          integer(entry.created, 0, 8640000000000000) &&
          ["ai", "authored", "authored-fallback"].includes(entry.source),
        "Entrada de diário inválida.",
      );
      ids.add(entry.id);
      revisions.add(entry.revision);
      const { id, revision, title, action, text, source, created } = entry;
      return {
        id,
        revision,
        title,
        action,
        text,
        roll: validateRoll(entry.roll),
        source,
        created,
      };
    })
    .sort((x, y) => x.revision - y.revision);
  const character = {
    id: c.id,
    name: c.name,
    affinity: c.affinity,
    avatar: {
      seed: a.seed,
      portrait: a.portrait,
      color: a.color.toLowerCase(),
      look: a.look ?? 0,
    },
    attributes: Object.fromEntries(attributes.map((k) => [k, c.attributes[k]])),
    inventory: Object.fromEntries(
      Object.entries(inventory).sort(([x], [y]) => x.localeCompare(y, "en")),
    ),
    hp: c.hp,
    aura: c.aura,
    xp: c.xp,
    node: c.node,
    location: c.location,
    revision: c.revision,
    lastTurn: c.last_turn,
    lastPostAt: 0,
    portraitVersion: 0,
  };
  const digest = createHash("sha256")
    .update(JSON.stringify({ character, journal }))
    .digest("hex");
  return { character, journal, digest };
}

export async function restoreSave({ db, auth, email, save }) {
  const account = await auth.getUserByEmail(email);
  required(
    !account.disabled &&
      account.emailVerified &&
      account.email?.toLowerCase() === email.toLowerCase(),
    "A conta Firebase precisa ter o e-mail de destino verificado e estar ativa.",
  );
  const { uid } = account;
  const { character, journal, digest } = save;
  const game = db.doc("games/limiar");
  const actor = game.collection("characters").doc(uid);
  const identity = game.collection("identities").doc(character.id);
  const receipt = game.collection("imports").doc(character.id);
  return db.runTransaction(async (tx) => {
    const [sheet, mapping, imported] = await tx.getAll(
      actor,
      identity,
      receipt,
    );
    if (imported.exists) {
      const earlier = imported.data();
      required(
        earlier.digest === digest &&
          earlier.uid === uid &&
          sheet.data()?.id === character.id &&
          mapping.data()?.uid === uid,
        "O histórico de importação conflita com o arquivo, a ficha ou o destino.",
      );
      return "already-imported";
    }
    required(
      !sheet.exists && !mapping.exists,
      "Já existe uma ficha para este usuário ou este ID público já está em uso. A restauração foi interrompida.",
    );
    const existingJournal = await tx.get(actor.collection("journal").limit(1));
    required(
      existingJournal.empty,
      "Já existe um diário associado ao destino. A restauração foi interrompida.",
    );
    tx.create(actor, character);
    tx.create(identity, { uid });
    tx.create(receipt, {
      uid,
      digest,
      format: "limiar-save-v1",
      created: Date.now(),
    });
    for (const { id, ...entry } of journal)
      tx.create(actor.collection("journal").doc(id), entry);
    return "restored";
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      file: { type: "string" },
      email: { type: "string" },
      project: { type: "string" },
      apply: { type: "boolean", default: false },
    },
  });
  required(
    values.file &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email ?? "") &&
      /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(values.project ?? ""),
    "Uso: node functions/scripts/import-save.mjs --file save.json --email conta@exemplo.com --project project-id [--apply]",
  );
  required(
    (await stat(values.file)).size <= 9_000_000,
    "Arquivo de save acima de 9 MB.",
  );
  const save = validateSave(JSON.parse(await readFile(values.file, "utf8")));
  console.log(
    `Projeto ${values.project}; Firestore ${databaseId}; conta ${values.email}; revisão ${save.character.revision}; ${Object.keys(save.character.inventory).length} tipos de item; ${save.journal.length} entradas no diário.`,
  );
  if (!values.apply) {
    console.log(
      "Simulação local concluída. Para verificar a conta no Firebase e gravar os dados, use --apply.",
    );
    return;
  }
  const { applicationDefault, initializeApp, deleteApp } =
    await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const { getFirestore } = await import("firebase-admin/firestore");
  required(
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ===
      Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST),
    "Ao usar emuladores, configure o Auth e o Firestore juntos para evitar misturar ambientes.",
  );
  const app = initializeApp({
    projectId: values.project,
    credential: applicationDefault(),
  });
  try {
    const result = await restoreSave({
      db: getFirestore(app, databaseId),
      auth: getAuth(app),
      save,
      email: values.email,
    });
    console.log(
      result === "restored"
        ? "Ficha e diário restaurados."
        : "Esta ficha já foi restaurada a partir deste save.",
    );
  } finally {
    await deleteApp(app);
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
