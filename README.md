# Limiar · Crônicas de Aura

RPG narrativo em português. Cada jogador acompanha uma aventura pessoal, visita Porto Âmbar, encontra outros jogadores, publica relatos e troca itens. A edição Firebase leva as cenas, as seis afinidades de Nen, as ações sociais, o diário e as ilustrações da versão 3 do ChatGPT Sites para uma aplicação independente.

## Arquitetura

| Parte | Implementação |
| --- | --- |
| Interface e artes | React, TypeScript e Vite. O Firebase Hosting serve o conteúdo de `dist/`. |
| Acesso à campanha | Firebase Authentication com Google ou e-mail e senha. Cada requisição à API exige um token válido, e-mail verificado e presença na lista de convidados. |
| Estado e trocas | Firestore no banco nomeado `hxh-rpg`, em `games/limiar`. O servidor calcula testes, aplica progressão e liquida as duas pontas de uma troca na mesma transação. |
| Narração | `POST /api/play` chama a Responses API para narrar o resultado do turno. A ficha, os itens e a rolagem ficam sob controle do servidor. |
| Retratos | `POST /api/portrait` enfileira o pedido no Firestore. Uma segunda Cloud Function gera a ilustração na Images API e a salva no Cloud Storage privado. O ateliê consulta o andamento. Os três trajes ilustrados de cada personagem funcionam localmente. |
| Sigilo da chave | As funções leem `LIMIAR_OPENAI_API_KEY` no Google Cloud Secret Manager. O navegador recebe apenas o token de sessão do jogador. |

A tela de login, o JavaScript e as artes distribuídas pelo Hosting são públicos. Fichas, diários, retratos personalizados e chamadas pagas ficam atrás da API autenticada. Um colega só vê o retrato personalizado de outro personagem enquanto os dois estão na cidade.

## Rodar localmente

Use Node.js 22.12+ da série 22, Java 21+ e Firebase CLI 15.37.0. O projeto padrão do repositório é `demo-limiar`, exclusivo dos emuladores.

```bash
npm ci
npm --prefix functions ci
cp functions/.env.example functions/.env.local
```

Em `functions/.env.local`, coloque um e-mail de teste em `LIMIAR_ALLOWED_EMAILS`. O emulador usa as ações escritas e os retratos ilustrados. Compile o frontend com o Auth Emulator habilitado.

```bash
VITE_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099 VITE_FIREBASE_PROJECT_ID=demo-limiar npm run build
npx firebase-tools@15.37.0 emulators:start --project demo-limiar
```

Abra http://127.0.0.1:5000 e entre com o e-mail de teste. O Auth Emulator informa no terminal o link de verificação do cadastro por senha. Para desenvolver com recarga, rode em outro terminal `VITE_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099 npm run dev`. O proxy do Vite encaminha a API ao emulador de Hosting. A suíte de testes usa respostas simuladas da OpenAI. O ambiente emulado roda a campanha com as ações escritas e os retratos incluídos.

## Publicação rápida pelo Cloud Shell

Abra o repositório no terminal do projeto. [Abrir no Google Cloud Shell](https://shell.cloud.google.com/?cloudshell_git_repo=https://github.com/gaabrielrd/hxh-rpg&project=timekeeper-d9a0a&show=terminal)

```bash
bash scripts/publicar-timekeeper.sh
```

O assistente confere os recursos, solicita o e-mail verificado dos convidados, compila e publica o site do jogo. Você escolhe se quer ativar a IA nessa publicação. A chave é lida pelo prompt protegido da Firebase CLI ou reutilizada diretamente do Secret Manager. Ao repetir o comando, pressione Enter para manter os convidados e o modo de IA da publicação anterior.

Para entrar com Google, confira se `hxh-rpg-190447151292.web.app` consta nos domínios autorizados da autenticação. Se ele estiver ausente, use **Adicionar domínio**. [Abrir domínios autorizados no Firebase](https://console.firebase.google.com/project/timekeeper-d9a0a/authentication/settings)

## Publicar no timekeeper

O projeto Firebase é `timekeeper-d9a0a`. Cada implantação desta campanha tem um site de Hosting, banco Firestore e bucket de retratos próprios. A autenticação, o faturamento e as cotas do Google Cloud são compartilhados entre os apps do projeto.

| Recurso | Destino |
| --- | --- |
| App Web | Limiar · Crônicas de Aura |
| Firebase Hosting | Site secundário `hxh-rpg-190447151292`, vinculado ao app Web |
| Firestore | Banco nomeado `hxh-rpg`, edição Standard nativa, em São Paulo |
| Cloud Storage | Bucket privado `timekeeper-d9a0a-hxh-rpg-portraits`, em São Paulo |
| Cloud Functions v2 | Codebase `limiar` com `limiarApi` e `limiarRenderPortrait` em `southamerica-east1` |
| OpenAI | Segredo da campanha `LIMIAR_OPENAI_API_KEY` no Secret Manager |

### Criar os recursos do jogo

Use um terminal autenticado no Google Cloud com permissões no projeto, como o Cloud Shell. Em um terminal local, use `gcloud auth login`. O script consulta o projeto, seu número e os destinos antes de criar recursos. Os alvos do timekeeper já constam em `.firebaserc`. O primeiro comando confere o inventário. O segundo cria recursos pendentes, vincula o app Web ao site, confirma o vínculo do bucket com o Firebase e verifica os alvos de deploy. Se o bucket do próprio jogo já estiver vinculado e ainda usar a política de acesso herdada, o comando aplica proteção contra acesso público e acesso uniforme ao bucket com verificação da versão dos metadados. Execute a partir da raiz do repositório.

```bash
export PROJECT_ID=timekeeper-d9a0a
node scripts/provision-timekeeper.mjs --project "$PROJECT_ID"
node scripts/provision-timekeeper.mjs --project "$PROJECT_ID" --apply
```

A URL do site aparece no terminal. Para o login Google funcionar, confira em **Firebase Authentication → Settings → Authorized domains** se o domínio `hxh-rpg-190447151292.web.app` está autorizado. Acrescente esse domínio caso falte e preserve os já usados por outros apps. Os provedores Google e e-mail/senha são opções do projeto inteiro. Confira os provedores já habilitados antes de configurar o login da mesa.

O build lê a configuração pública do app Web em `/__/firebase/init.json`, atendido pelo próprio Hosting. A campanha controla o acesso pelo e-mail verificado presente em `LIMIAR_ALLOWED_EMAILS`, inclusive quando o usuário já tem uma conta de outro app do timekeeper.

### Publicar o jogo

Instale as dependências e autentique a CLI do Firebase quando necessário. O arquivo local `functions/.env.timekeeper-d9a0a` recebe os e-mails convidados e o nome do bucket dedicado. Com `LIMIAR_AI_ENABLED=false`, o jogo oferece os turnos escritos e os doze retratos ilustrados. O primeiro deploy dispensa uma chave da OpenAI. O Firebase usa o faturamento Blaze do timekeeper.

```bash
npm ci
npm ci --prefix functions
npx firebase-tools@15.37.0 login
cp -n functions/.env.example "functions/.env.$PROJECT_ID"
# Edite functions/.env.timekeeper-d9a0a:
# LIMIAR_ALLOWED_EMAILS=seu-email-verificado
# LIMIAR_STORAGE_BUCKET=timekeeper-d9a0a-hxh-rpg-portraits
# LIMIAR_AI_ENABLED=false
npm run build
npx firebase-tools@15.37.0 deploy --project "$PROJECT_ID" --only firestore:hxh-rpg,storage:limiar,functions:limiar:limiarApi,functions:limiar:limiarRenderPortrait,hosting:limiar
```

Use o comando de deploy com os alvos indicados. O arquivo de regras do Firestore se aplica ao banco `hxh-rpg`, e o de Storage se aplica ao bucket mapeado em `storage:limiar`. Mantenha as variáveis do emulador fora do build de produção. Após publicar, abra o site secundário, entre com uma conta convidada e confira a ficha antes de começar a aventura. Alterações nos convidados ou modelos exigem novo deploy das funções.

### Ativar a geração da OpenAI

No terminal autenticado no projeto, cadastre o segredo pelo prompt privado.

```bash
npx firebase-tools@15.37.0 functions:secrets:set LIMIAR_OPENAI_API_KEY --project timekeeper-d9a0a
```

Em `functions/.env.timekeeper-d9a0a`, altere `LIMIAR_AI_ENABLED` para `true`. Publique as duas funções para que recebam o segredo por meio do Secret Manager. A OpenAI usa a conta de API que emitiu a chave.

```bash
npx firebase-tools@15.37.0 deploy --project timekeeper-d9a0a --only functions:limiar:limiarApi,functions:limiar:limiarRenderPortrait
```

Para voltar aos turnos escritos, defina `LIMIAR_AI_ENABLED=false` e repita esse deploy. Fichas e retratos já salvos continuam acessíveis nos dois modos.

## Restaurar a campanha do ChatGPT Sites

O save pertence ao jogador. Guarde o JSON privado fora da pasta do repositório. A importação preserva o identificador público do personagem, a última cena, os atributos, o traje, o inventário e o diário. Os IDs de login do Sites e do Firebase são diferentes.

1. Entre no app Firebase com um e-mail convidado e conclua a verificação. Para retomar a campanha antiga, pare antes de criar uma nova ficha.
2. Valide o arquivo sem escrever no banco.

```bash
node functions/scripts/import-save.mjs --file /caminho/limiar-save.json --email seu-email-verificado --project "$PROJECT_ID"
```

3. Em um terminal com credenciais administrativas do projeto (por exemplo, `gcloud auth application-default login`), repita o mesmo comando com `--apply`. Atualize o jogo e confira personagem, itens e diário. O importador confere o destinatário no Firebase Auth e recusa sobrescrever fichas existentes.

Um save é uma fotografia da campanha na data de exportação. Se a mesa continuar jogando no Sites entre a exportação e a virada, atualize o save antes de importar. As duas instalações têm bancos independentes.

## Modelos e limites por jogador

Os modelos padrão são `gpt-6-luna` para narração e `gpt-image-2.6-flare` para ilustrações. Podem ser configurados com `LIMIAR_OPENAI_TEXT_MODEL` e `LIMIAR_OPENAI_IMAGE_MODEL`. Confira o acesso aos modelos no projeto da OpenAI que emitiu a chave. O mestre tem até 40 pedidos por jogador em 24 horas. O ateliê tem até três pedidos por jogador por dia UTC. Se o mestre estiver indisponível, as ações escritas continuam jogáveis.

## GitHub e testes

O projeto está preparado para o repositório [gaabrielrd/hxh-rpg](https://github.com/gaabrielrd/hxh-rpg). O GitHub Actions verifica a compilação, as regras do jogo, a importação e o caminho de autenticação usando os emuladores e dados fictícios. A publicação em produção é um passo separado.

### Referências

- [Firebase Hosting com Cloud Functions](https://firebase.google.com/docs/hosting/functions)
- [Parâmetros e segredos das Cloud Functions](https://firebase.google.com/docs/functions/config-env)
- [Firebase Hosting com vários sites](https://firebase.google.com/docs/hosting/multisites)
- [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)
- [OpenAI Images API](https://developers.openai.com/api/reference/resources/images/methods/generate)
