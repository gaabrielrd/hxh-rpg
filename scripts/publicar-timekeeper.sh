#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

project=timekeeper-d9a0a
env_file="functions/.env.$project"
secret=LIMIAR_OPENAI_API_KEY
targets='firestore:hxh-rpg,storage:limiar,functions:limiar:limiarApi,functions:limiar:limiarRenderPortrait,hosting:limiar'
firebase_cli() { npx --yes --package firebase-tools@15.37.0 firebase "$@" --project "$project"; }

if [[ ! -t 0 ]]; then
  echo 'Execute o script em um terminal interativo para configurar os convidados com privacidade.' >&2
  exit 1
fi
command -v gcloud >/dev/null || { echo 'Abra o Google Cloud Shell ou instale a Google Cloud CLI.' >&2; exit 1; }
node_ok() { node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 22 || (major === 22 && minor >= 12) ? 0 : 1)' 2>/dev/null; }
if ! node_ok; then
  nvm_script="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  [[ -f "$nvm_script" ]] || { echo 'O Limiar exige Node.js 22.12 ou mais recente.' >&2; exit 1; }
  set +u
  # shellcheck source=/dev/null
  source "$nvm_script"
  nvm install 22
  nvm use 22
  set -u
fi

read_setting() {
  node --input-type=module - "$env_file" "$1" <<'JS'
import fs from "node:fs";
import { parseEnv } from "node:util";
const [path, key] = process.argv.slice(2);
const env = fs.existsSync(path) ? parseEnv(fs.readFileSync(path, "utf8")) : {};
if (Object.hasOwn(env, "LIMIAR_OPENAI_API_KEY")) throw Error("Retire a chave do arquivo dotenv e use o Secret Manager.");
process.stdout.write(env[key] ?? "");
JS
}

echo 'Publicação do Limiar no timekeeper-d9a0a. O Cloud Shell pode solicitar autorização para acessar o projeto.'
node scripts/provision-timekeeper.mjs --project "$project" --apply
invites=$(read_setting LIMIAR_ALLOWED_EMAILS)
if [[ -z "$invites" || "$invites" == 'jogador@example.com' ]]; then
  read -r -p 'E-mail verificado que poderá jogar (para vários, separe por vírgula): ' invites
else
  read -r -p 'Convidados já configurados. Enter mantém a lista; para alterá-la, informe os e-mails: ' new_invites
  invites=${new_invites:-$invites}
fi
enabled=$(read_setting LIMIAR_AI_ENABLED)
if [[ "$enabled" == 'true' ]]; then prompt='[S/n]'; else enabled=false; prompt='[s/N]'; fi
read -r -p "Ativar narração e retratos pela OpenAI nesta publicação? $prompt " choice
case "$choice" in
  s|S|sim|Sim|SIM) enabled=true ;;
  n|N|nao|não|Não) enabled=false ;;
  '') ;;
  *) echo 'Resposta inválida. Use s ou n.' >&2; exit 1 ;;
esac

DEPLOY_INVITES="$invites" DEPLOY_AI="$enabled" node --input-type=module - "$env_file" <<'JS'
import fs from "node:fs";
const file = process.argv[2];
const emails = [...new Set(process.env.DEPLOY_INVITES.split(",").map(v => v.trim().toLowerCase()))];
if (emails.some(v => !/^[^\s,@#="'\\]+@[^\s,@#="'\\]+\.[^\s,@#="'\\]+$/.test(v))) throw Error("Confira os endereços de e-mail.");
let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
for (const [name, value] of Object.entries({
  LIMIAR_ALLOWED_EMAILS: emails.join(","),
  LIMIAR_STORAGE_BUCKET: "timekeeper-d9a0a-hxh-rpg-portraits",
  LIMIAR_AI_ENABLED: process.env.DEPLOY_AI,
})) {
  const line = new RegExp("^(?:export\\s+)?" + name + "\\s*=.*$", "gm");
  const assignment = name + "=" + value;
  if (line.test(text)) text = text.replace(line, () => assignment);
  else text = text.trimEnd() + (text.trimEnd() ? "\n" : "") + assignment + "\n";
}
const tmp = file + "." + process.pid + ".tmp";
fs.writeFileSync(tmp, text.endsWith("\n") ? text : text + "\n", { mode: 0o600, flag: "wx" });
fs.renameSync(tmp, file);
JS
unset invites new_invites

if [[ "$enabled" == true ]]; then
  state=$(gcloud secrets versions describe latest --secret "$secret" --project "$project" --format='value(state)' --quiet 2>/dev/null || true)
  if [[ "$state" == ENABLED ]]; then
    echo 'Usando a versão ativa da chave do Limiar no Secret Manager.'
  else
    echo 'A versão ativa do segredo não foi confirmada. Para cadastrar uma chave, use a entrada protegida da Firebase CLI.'
    read -r -p 'Cadastrar a chave agora? [S/n; n usa um segredo já configurado] ' create_secret
    case "$create_secret" in
      ''|s|S|sim|Sim|SIM) firebase_cli functions:secrets:set "$secret" ;;
      n|N|nao|não|Não) ;;
      *) echo 'Resposta inválida. Use s ou n.' >&2; exit 1 ;;
    esac
  fi
fi
npm ci
npm ci --prefix functions
npm run build
firebase_cli deploy --only "$targets"
echo 'Deploy concluído. Abra https://hxh-rpg-190447151292.web.app'
echo 'Para entrar com Google, confirme o domínio hxh-rpg-190447151292.web.app em https://console.firebase.google.com/project/timekeeper-d9a0a/authentication/settings'
