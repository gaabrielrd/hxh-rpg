import { initializeApp, type FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";

let current: Auth | undefined;
let initializing: Promise<Auth> | undefined;

async function initAuth() {
  const env = import.meta.env;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(
    window.location.hostname,
  );
  const emulator = local ? env.VITE_FIREBASE_AUTH_EMULATOR_URL : undefined;
  let config: FirebaseOptions;
  if (emulator) {
    const projectId = env.VITE_FIREBASE_PROJECT_ID || "demo-limiar";
    config = {
      projectId,
      apiKey: "demo-key",
      authDomain: projectId + ".firebaseapp.com",
    };
  } else if (
    env.VITE_FIREBASE_API_KEY &&
    env.VITE_FIREBASE_PROJECT_ID &&
    env.VITE_FIREBASE_AUTH_DOMAIN
  ) {
    config = {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
    };
  } else {
    const res = await fetch("/__/firebase/init.json", { cache: "no-store" });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) {
      throw new Error(
        "A configuração de acesso da campanha está indisponível.",
      );
    }
    config = await res.json();
    if (!config.apiKey || !config.projectId || !config.authDomain) {
      throw new Error("A configuração de acesso da campanha está incompleta.");
    }
  }
  const auth = getAuth(initializeApp(config));
  if (emulator) connectAuthEmulator(auth, emulator);
  current = auth;
  return auth;
}

export function loadAuth(): Promise<Auth> {
  if (!initializing)
    initializing = initAuth().catch((error) => {
      initializing = undefined;
      throw error;
    });
  return initializing;
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = new URL(path, window.location.origin);
  if (
    url.origin !== window.location.origin ||
    !["/api/state", "/api/play", "/api/portrait"].includes(url.pathname)
  ) {
    throw new Error("Endereço de serviço da campanha inválido.");
  }
  const user = current?.currentUser;
  if (!user) throw new Error("Entre novamente para acessar sua jornada.");
  const token = await user.getIdToken();
  if (current?.currentUser?.uid !== user.uid)
    throw new Error("A sessão mudou.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  return fetch(url, {
    ...init,
    headers,
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
  });
}
