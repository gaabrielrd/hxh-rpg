import { execFileSync } from "node:child_process";
import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

const projectId = "timekeeper-d9a0a";
const location = "southamerica-east1";
const databaseId = "hxh-rpg";
const appName = "Limiar · Crônicas de Aura";
const bucketName = projectId + "-hxh-rpg-portraits";

const management = "https://firebase.googleapis.com/v1beta1/";
const firestore = "https://firestore.googleapis.com/v1/";
const hosting = "https://firebasehosting.googleapis.com/v1beta1/";
const storage = "https://storage.googleapis.com/storage/v1/";
const firebaseStorage = "https://firebasestorage.googleapis.com/v1beta/";

async function listPages(request, base, field) {
  let token = "";
  const items = [];
  do {
    const url = new URL(base);
    if (token) url.searchParams.set("pageToken", token);
    const result = await request(url.href);
    items.push(...(result[field] ?? []));
    token = result.nextPageToken;
  } while (token);
  return items;
}

async function waitForOperation(request, base, operation) {
  const deadline = Date.now() + 5 * 60_000;
  while (!operation.done && Date.now() < deadline) {
    await delay(1500);
    operation = await request(base + operation.name);
  }
  if (!operation.done) throw new Error("A operação ainda está em andamento. Consulte o console e execute o comando novamente.");
  if (operation.error) throw new Error(operation.error.message);
  return operation.response;
}

function validateTargets(rc, siteId) {
  const targets = rc.targets?.[projectId] ?? {};
  for (const [type, expected] of [["storage", bucketName], ["hosting", siteId]]) {
    const current = targets[type]?.limiar;
    if (current && (current.length !== 1 || current[0] !== expected)) {
      throw new Error("O destino local limiar/" + type + " já aponta para outro recurso. Confira .firebaserc.");
    }
  }
}

export async function provision({ project, apply, request, rc, saveTargets, report = console.log }) {
  if (project !== projectId) throw new Error("Informe o projeto exato com --project " + projectId);
  const info = await request(management + "projects/" + project);
  if (info.projectId !== project || !/^\d+$/.test(info.projectNumber)) throw new Error("O Firebase retornou outro projeto.");
  const projectPath = "projects/" + info.projectNumber;
  const siteId = "hxh-rpg-" + info.projectNumber;
  validateTargets(rc, siteId);
  const appsURL = management + projectPath + "/webApps";
  const sitesURL = hosting + projectPath + "/sites";
  const dbURL = firestore + "projects/" + project + "/databases";
  const bucketURL = storage + "b?project=" + project;
  const bucketLink = firebaseStorage + projectPath + "/buckets/" + bucketName;

  const [apps, site, database, buckets] = await Promise.all([
    listPages(request, appsURL, "apps"),
    request(sitesURL + "/" + siteId, { optional: true }),
    request(dbURL + "/" + databaseId, { optional: true }),
    listPages(request, bucketURL, "items"),
  ]);
  const matches = apps.filter((app) => app.displayName === appName && app.state !== "DELETED");
  if (matches.length > 1) throw new Error("Há vários apps Web com o mesmo nome. Resolva a duplicidade no console.");
  let app = matches[0];
  if (site?.appId && site.appId !== app?.appId) throw new Error("O site solicitado já está associado a outro app.");
  if (site?.type === "DEFAULT_SITE") throw new Error("O alvo seria o site principal do projeto.");
  if (database && (database.locationId !== location || database.type !== "FIRESTORE_NATIVE" ||
      (database.databaseEdition && database.databaseEdition !== "STANDARD"))) {
    throw new Error("O banco hxh-rpg existente tem localização, edição ou modo incompatível.");
  }
  const bucket = buckets.find((item) => item.name === bucketName);
  if (bucket && (String(bucket.projectNumber) !== String(info.projectNumber) || bucket.location?.toLowerCase() !== location)) {
    throw new Error("O bucket existente pertence a outro projeto ou região.");
  }
  const linked = bucket ? await request(bucketLink, { optional: true }) : null;
  const expectedLink = projectPath + "/buckets/" + bucketName;
  if (linked && linked.name !== expectedLink) throw new Error("O vínculo do bucket pertence a outro recurso Firebase.");
  const privatePolicy = { publicAccessPrevention: "enforced", uniformBucketLevelAccess: { enabled: true } };
  const needsPrivatePolicy = !!bucket && (bucket.iamConfiguration?.publicAccessPrevention !== "enforced" ||
    !bucket.iamConfiguration?.uniformBucketLevelAccess?.enabled);
  if (needsPrivatePolicy && (!linked || !app?.appId || site?.appId !== app.appId || !/^\d+$/.test(bucket.metageneration ?? ""))) {
    throw new Error("Não foi possível confirmar os vínculos e a versão do bucket para ajustar sua política de acesso.");
  }
  const detail = { project, app: appName, appId: app?.appId, siteId, database: databaseId, bucket: bucketName, location };
  report(JSON.stringify({ ...detail, existentes: { app: !!app, site: !!site, banco: !!database, bucket: !!bucket, bucketFirebase: !!linked },
    ajustarPrivacidadeDoBucket: needsPrivatePolicy }, null, 2));
  if (!apply) return detail;

  if (!app) {
    const op = await request(appsURL, { method: "POST", body: { displayName: appName } });
    app = await waitForOperation(request, management, op);
    if (!app?.appId) throw new Error("Não foi possível verificar o app Web criado.");
  }
  if (!site) {
    await request(sitesURL + "?siteId=" + siteId, { method: "POST", body: { appId: app.appId } });
  } else if (!site.appId) {
    await request(sitesURL + "/" + siteId + "?updateMask=appId", { method: "PATCH", body: { appId: app.appId } });
  }
  if (!database) {
    const op = await request(dbURL + "?databaseId=" + databaseId, {
      method: "POST", body: { locationId: location, type: "FIRESTORE_NATIVE", databaseEdition: "STANDARD" },
    });
    await waitForOperation(request, firestore, op);
  }
  if (!bucket) {
    await request(bucketURL, {
      method: "POST",
      body: { name: bucketName, location, storageClass: "STANDARD", labels: { app: "hxh-rpg" },
        iamConfiguration: privatePolicy },
    });
  }
  if (needsPrivatePolicy) {
    const url = storage + "b/" + bucketName + "?ifMetagenerationMatch=" + encodeURIComponent(bucket.metageneration);
    const updated = await request(url, { method: "PATCH", body: { iamConfiguration: privatePolicy } });
    if (!updated.iamConfiguration?.uniformBucketLevelAccess?.enabled || updated.iamConfiguration.publicAccessPrevention !== "enforced") {
      throw new Error("O Storage não confirmou a política privada do bucket.");
    }
  }
  if (!linked) await request(bucketLink + ":addFirebase", { method: "POST", body: {} });

  const verifiedSite = await request(sitesURL + "/" + siteId);
  const verifiedLink = await request(bucketLink);
  if (verifiedSite.appId !== app.appId || !verifiedLink.name?.endsWith("/buckets/" + bucketName)) {
    throw new Error("Os vínculos ainda não foram confirmados. Consulte o console e repita o comando.");
  }
  rc.targets ??= {};
  const targets = rc.targets[project] ??= {};
  (targets.hosting ??= {}).limiar = [siteId];
  (targets.storage ??= {}).limiar = [bucketName];
  await saveTargets(rc);
  report("App " + app.appId + ", site " + siteId + " e bucket vinculados. URL de Hosting: " + verifiedSite.defaultUrl);
  return { ...detail, appId: app.appId };
}

async function main() {
  const { values } = parseArgs({ options: { project: { type: "string" }, apply: { type: "boolean", default: false } } });
  if (values.project !== projectId) throw new Error("Use --project " + projectId + " e, para criar os recursos, --apply.");
  const rcPath = fileURLToPath(new URL("../.firebaserc", import.meta.url));
  const rc = JSON.parse(await readFile(rcPath, "utf8"));
  const token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  async function request(url, { method = "GET", body, optional = false } = {}) {
    const res = await fetch(url, {
      method, redirect: "error", signal: AbortSignal.timeout(60_000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "x-goog-user-project": projectId },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (optional && res.status === 404) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(method + " " + new URL(url).pathname + " (" + res.status + "): " + (data.error?.message || res.statusText));
    return data;
  }
  await provision({
    project: values.project, apply: values.apply, request, rc,
    saveTargets: async (updated) => {
      const tmp = rcPath + "." + process.pid + ".tmp";
      await writeFile(tmp, JSON.stringify(updated, null, 2) + "\n", { flag: "wx" });
      await rename(tmp, rcPath);
    },
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
