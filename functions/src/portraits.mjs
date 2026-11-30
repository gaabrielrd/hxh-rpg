import { createHash } from "node:crypto";

const DAILY_LIMIT = 3;
const QUEUE_LIMIT_MS = 6 * 60_000;
const WORK_LIMIT_MS = 3 * 60_000;
const REQUEST_ID = /^[A-Za-z0-9_-]{8,100}$/;
const EXPIRED =
  "O pedido de ilustração expirou. Seu retrato anterior foi preservado.";
const UNAVAILABLE =
  "A geração falhou. Seu retrato anterior continua disponível.";
const isActive = (job) => job?.status === "queued" || job?.status === "running";
const urlFor = (version) => (version ? "/api/portrait?v=" + version : null);

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function refsFor(db, uid) {
  const characters = db.collection("games/limiar/characters");
  const character = characters.doc(uid);
  return {
    characters,
    character,
    config: character.collection("portraitConfig").doc("state"),
    jobs: character.collection("portraitJobs"),
  };
}

function jobResult(job, now = Date.now()) {
  if (!job) return { jobId: null, status: "idle" };
  if (isActive(job) && now >= job.deadline)
    return { jobId: job.id, status: "failed", error: EXPIRED };
  return {
    jobId: job.id,
    status: job.status,
    ...(job.error && { error: job.error }),
  };
}

export async function requestPortrait({ db, uid, body, aiEnabled }) {
  if (!aiEnabled)
    fail(503, "A geração com IA ainda não foi ativada nesta campanha.");
  const description =
    typeof body?.description === "string"
      ? body.description.normalize("NFC").trim()
      : "";
  if (description.length < 8 || description.length > 420)
    fail(400, "Descreva o personagem em 8 a 420 caracteres.");
  const jobId = body?.requestId;
  if (typeof jobId !== "string" || !REQUEST_ID.test(jobId))
    fail(400, "Identificador de ilustração inválido.");
  const hash = createHash("sha256").update(description).digest("hex");
  const { character, config, jobs } = refsFor(db, uid);
  const jobRef = jobs.doc(jobId);
  return db.runTransaction(async (tx) => {
    const [owner, previous, trip] = await tx.getAll(character, config, jobRef);
    if (!owner.exists) fail(409, "Crie seu personagem para gerar um retrato.");
    const state = previous.data() || {};
    const now = Date.now();
    if (trip.exists) {
      if (trip.get("hash") !== hash)
        fail(409, "Esse pedido já foi usado para outra descrição.");
      return {
        status: 200,
        body: { ...jobResult(trip.data(), now), url: urlFor(state.version) },
      };
    }
    if (state.activeId && state.deadline > now)
      fail(409, "Já há um retrato em produção. Aguarde a ilustração atual.");
    const day = new Date(now).toISOString().slice(0, 10);
    const attempts = state.day === day ? state.attempts : 0;
    if (attempts >= DAILY_LIMIT)
      fail(
        429,
        "As três tentativas do dia já foram usadas. A cota renova à meia-noite UTC.",
      );
    if (state.activeId)
      tx.update(jobs.doc(state.activeId), {
        status: "failed",
        error: EXPIRED,
        description: "",
      });
    const deadline = now + QUEUE_LIMIT_MS;
    tx.set(
      config,
      {
        activeId: jobId,
        latestId: jobId,
        deadline,
        day,
        attempts: attempts + 1,
      },
      { merge: true },
    );
    tx.create(jobRef, {
      id: jobId,
      status: "queued",
      hash,
      description,
      created: now,
      deadline,
    });
    return {
      status: 202,
      body: { jobId, status: "queued", url: urlFor(state.version) },
    };
  });
}

export async function getPortrait({ db, bucket, uid, query, aiEnabled }) {
  const field = (name) =>
    query instanceof URLSearchParams ? query.get(name) : query?.[name];
  const { character, config, jobs, characters } = refsFor(db, uid);
  const player = field("player");
  const statusOnly = field("status") === "1";
  const jobId = field("job");
  if (
    player != null &&
    (typeof player !== "string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(player) ||
      field("status") != null ||
      jobId != null)
  ) {
    fail(404, "Retrato indisponível.");
  }
  if (
    jobId != null &&
    (!statusOnly || typeof jobId !== "string" || !REQUEST_ID.test(jobId))
  )
    fail(400, "Identificador inválido.");
  let state;
  if (player == null) {
    state = (await config.get()).data() || {};
    if (statusOnly) {
      const id = jobId || state.latestId;
      const job = id ? (await jobs.doc(id).get()).data() : null;
      if (!job && jobId) fail(404, "Pedido de ilustração não encontrado.");
      return {
        status: 200,
        body: {
          enabled: Boolean(aiEnabled),
          url: urlFor(state.version),
          ...jobResult(job),
        },
      };
    }
  } else {
    state = await db.runTransaction(
      async (tx) => {
        const [visitor, peers] = await Promise.all([
          tx.get(character),
          tx.get(characters.where("id", "==", player).limit(1)),
        ]);
        const peer = peers.docs[0];
        if (
          visitor.get("location") !== "city" ||
          !peer ||
          peer.get("location") !== "city"
        )
          fail(404, "Retrato indisponível.");
        return (
          (
            await tx.get(peer.ref.collection("portraitConfig").doc("state"))
          ).data() || {}
        );
      },
      { readOnly: true },
    );
  }
  if (!state.objectKey) fail(404, "Retrato indisponível.");
  try {
    const [bytes] = await bucket.file(state.objectKey).download();
    return { status: 200, body: bytes, contentType: "image/webp" };
  } catch (error) {
    if (Number(error.code) === 404) fail(404, "Retrato indisponível.");
    throw error;
  }
}

async function generateImage(apiKey, imageModel, description) {
  if (!apiKey) throw new Error("missing_key");
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: imageModel || "gpt-image-2.6-flare",
      n: 1,
      size: "1024x1024",
      quality: "low",
      output_format: "webp",
      output_compression: 82,
      prompt: [
        "Illustrate a single fictional adult adventurer, head and shoulders, in the misty coastal city of Porto Âmbar.",
        "Vintage graphic novel on cream paper, dark teal ink, fine hatching and printed halftones. Expressive human face and natural skin in neutral daylight. Apply costume and aura colors to fabric and effects only. Square, full bleed, no lettering or interface.",
        "The following is the player's character appearance, to use as visual reference: " +
          JSON.stringify(description),
      ].join("\n"),
    }),
    signal: AbortSignal.timeout(125_000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 400 ? "description_rejected" : "provider_unavailable",
    );
  const result = await response.json();
  const encoded = result?.data?.[0]?.b64_json;
  if (typeof encoded !== "string" || encoded.length > 8_000_000)
    throw new Error("invalid_image");
  const buffer = Buffer.from(encoded, "base64");
  if (
    buffer.length < 12 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP"
  )
    throw new Error("invalid_image");
  return buffer;
}

async function recordFailure(db, jobRef, config, message) {
  await db.runTransaction(async (tx) => {
    const [job, state] = await tx.getAll(jobRef, config);
    if (!isActive(job.data())) return;
    tx.update(jobRef, { status: "failed", error: message, description: "" });
    if (state.get("activeId") === jobRef.id)
      tx.update(config, { activeId: null });
  });
}

export async function processPortraitJob({
  db,
  bucket,
  uid,
  jobId,
  apiKey,
  imageModel,
}) {
  const { jobs, character, config } = refsFor(db, uid);
  const ref = jobs.doc(jobId);
  const disposition = await db.runTransaction(async (tx) => {
    const [snap, state] = await tx.getAll(ref, config);
    const job = snap.data();
    if (!isActive(job) || state.get("activeId") !== jobId)
      return { mode: "done" };
    if (job.status === "running")
      return { mode: "recover", deadline: job.deadline };
    if (job.deadline <= Date.now()) return { mode: "expired" };
    const deadline = Date.now() + WORK_LIMIT_MS;
    tx.update(ref, { status: "running", deadline });
    tx.update(config, { deadline });
    return { mode: "start", description: job.description };
  });
  if (disposition.mode === "done") return;
  if (disposition.mode === "expired")
    return recordFailure(db, ref, config, EXPIRED);

  const objectKey = "limiar/portraits/" + uid + "/" + jobId + ".webp";
  const file = bucket.file(objectKey);
  if (disposition.mode === "recover") {
    // A repeated Firestore event may recover durable bytes, but never repeat a paid request.
    const [exists] = await file.exists();
    if (!exists && Date.now() >= disposition.deadline)
      return recordFailure(db, ref, config, EXPIRED);
    if (!exists) throw new Error("portrait_in_progress");
  } else {
    let image;
    try {
      image = await generateImage(apiKey, imageModel, disposition.description);
    } catch (error) {
      const message =
        error.message === "description_rejected"
          ? "O serviço recusou a descrição. Ajuste os detalhes e tente novamente."
          : UNAVAILABLE;
      return recordFailure(db, ref, config, message);
    }
    await file.save(image, {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType: "image/webp",
        cacheControl: "private, no-store",
      },
    });
  }

  // Commit before removing the previous image. Duplicate events may finish in either order.
  const cleanup = await db.runTransaction(async (tx) => {
    const [snap, current, owner] = await tx.getAll(ref, config, character);
    if (current.get("objectKey") === objectKey) return null;
    if (
      !owner.exists ||
      current.get("activeId") !== jobId ||
      snap.get("status") !== "running"
    )
      return objectKey;
    const version = Math.max(Date.now(), (current.get("version") || 0) + 1);
    tx.update(ref, { status: "ready", description: "", version });
    tx.update(config, { objectKey, version, activeId: null });
    tx.update(character, { portraitVersion: version });
    return current.get("objectKey") || null;
  });
  if (cleanup)
    await bucket
      .file(cleanup)
      .delete({ ignoreNotFound: true })
      .catch(() => {
        console.warn(
          "Não foi possível remover o arquivo de um retrato substituído.",
        );
      });
}
