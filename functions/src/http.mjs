import { getState, play } from "./game.mjs";
import { getPortrait, requestPortrait } from "./portraits.mjs";

const routes = new Map([
  ["/api/state", ["GET"]],
  ["/api/play", ["POST"]],
  ["/api/portrait", ["GET", "POST"]],
]);

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function invitedUser(req, verifyToken, emails) {
  const token = /^Bearer ([^\s,]+)$/i.exec(req.get("Authorization") || "")?.[1];
  if (!token || token.length > 16_384)
    reject(401, "Entre com sua conta para jogar.");
  let user;
  try {
    user = await verifyToken(token);
  } catch (error) {
    if (
      [
        "auth/internal-error",
        "auth/network-request-failed",
        "app/network-error",
      ].includes(error?.code)
    ) {
      reject(503, "A autenticação está temporariamente indisponível.");
    }
    reject(401, "Sua sessão expirou ou é inválida. Entre novamente.");
  }
  const allowed = new Set(
    emails
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
  if (
    user?.email_verified !== true ||
    typeof user.email !== "string" ||
    !allowed.has(user.email.trim().toLowerCase())
  ) {
    reject(
      403,
      "Use uma conta com e-mail verificado e convidado para esta mesa.",
    );
  }
  if (
    typeof user.uid !== "string" ||
    !user.uid ||
    user.uid.length > 128 ||
    user.uid.includes("/") ||
    [".", ".."].includes(user.uid)
  ) {
    reject(401, "Identificador de sessão inválido.");
  }
  return user.uid;
}

function bodyFor(req) {
  if (!req.is("application/json")) reject(415, "Envie a ação no formato JSON.");
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
    reject(400, "Ação inválida.");
  if (
    (req.rawBody?.length ?? Buffer.byteLength(JSON.stringify(req.body))) > 8192
  )
    reject(413, "A ação é longa demais.");
  return req.body;
}

export function createHttpHandler({
  verifyToken,
  allowedEmails,
  database,
  storage,
  generationKey,
  textModel,
  readState = getState,
}) {
  return async (req, res) => {
    res.set({
      "Cache-Control": "private, no-store",
      Vary: "Authorization",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
    try {
      const url = new URL(req.originalUrl || req.url, "https://limiar.invalid");
      const methods = routes.get(url.pathname);
      if (!methods) reject(404, "Rota não encontrada.");
      if (!methods.includes(req.method)) {
        res.set("Allow", methods.join(", "));
        reject(405, "Método não permitido.");
      }
      const uid = await invitedUser(req, verifyToken, allowedEmails());
      const db = database();
      const apiKey = generationKey();
      const aiEnabled = Boolean(apiKey);
      if (url.pathname === "/api/state")
        return res.status(200).json(await readState({ db, uid, aiEnabled }));
      if (url.pathname === "/api/play")
        return res
          .status(200)
          .json(
            await play({
              db,
              uid,
              apiKey,
              textModel: textModel(),
              body: bodyFor(req),
            }),
          );
      const result =
        req.method === "POST"
          ? await requestPortrait({ db, uid, aiEnabled, body: bodyFor(req) })
          : await getPortrait({
              db,
              uid,
              aiEnabled,
              query: url.searchParams,
              bucket:
                url.searchParams.get("status") === "1" ? undefined : storage(),
            });
      if (result.contentType)
        return res
          .status(result.status)
          .type(result.contentType)
          .send(result.body);
      return res.status(result.status).json(result.body);
    } catch (error) {
      if (
        Number.isInteger(error?.status) &&
        error.status >= 400 &&
        error.status < 600
      )
        return res.status(error.status).json({ error: error.message });
      console.error(
        "Falha ao processar a requisição do Limiar",
        error?.name,
        error?.code,
      );
      return res
        .status(500)
        .json({
          error:
            "O jogo está indisponível. Confira o último estado salvo antes de tentar outra vez.",
        });
    }
  };
}
