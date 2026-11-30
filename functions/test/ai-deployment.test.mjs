import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const inspectManifest = `
  import { limiarApi, limiarRenderPortrait } from "./src/index.mjs";
  import { declaredParams } from "firebase-functions/params";
  console.log(JSON.stringify({
    bound: [limiarApi, limiarRenderPortrait].map(fn =>
      (fn.__endpoint.secretEnvironmentVariables ?? []).map(s => s.key)),
    declared: declaredParams.some(p => p.name === "LIMIAR_OPENAI_API_KEY"),
  }));
`;

test("o manifesto exige a chave da OpenAI somente quando a IA está habilitada", () => {
  const name = "LIMIAR_OPENAI_API_KEY";
  for (const flag of [undefined, "false", "true"]) {
    const env = { ...process.env };
    delete env[name];
    if (flag === undefined) delete env.LIMIAR_AI_ENABLED;
    else env.LIMIAR_AI_ENABLED = flag;
    const manifest = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", inspectManifest], { cwd, env, encoding: "utf8" }));
    assert.deepEqual(manifest, flag === "true"
      ? { bound: [[name], [name]], declared: true }
      : { bound: [[], []], declared: false });
  }
});
