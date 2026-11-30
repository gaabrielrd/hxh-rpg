import { createRoot } from "react-dom/client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import { loadAuth } from "./firebase";
import Game from "./game";
import "./globals.css";
import "./entry.css";

function Gate({ children }: { children: ReactNode }) {
  return (
    <main className="campaign-gate">
      <div className="campaign-intro">
        <img
          className="campaign-symbol"
          src="/favicon.svg"
          width="48"
          height="48"
          alt=""
        />
        <h1>
          Limiar <span>Crônicas de Aura</span>
        </h1>
        {children}
      </div>
    </main>
  );
}

function authMessage(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/popup-blocked":
      "Permita a janela de login no navegador ou entre com seu e-mail e senha.",
    "auth/unauthorized-domain":
      "Este domínio precisa ser autorizado no Firebase Authentication da campanha.",
    "auth/operation-not-allowed":
      "Esta forma de entrada precisa ser ativada no Firebase Authentication da campanha.",
    "auth/too-many-requests":
      "Aguarde alguns minutos antes de tentar novamente.",
    "auth/invalid-credential": "Confira o e-mail e a senha e tente novamente.",
    "auth/invalid-email": "Informe um e-mail válido.",
    "auth/weak-password": "Escolha uma senha mais forte.",
    "auth/password-does-not-meet-requirements":
      "A senha precisa atender aos requisitos do projeto. Tente uma senha mais longa com letras, números e símbolos.",
    "auth/email-already-in-use":
      "Esse e-mail já tem uma conta. Entre ou recupere a senha.",
    "auth/network-request-failed": "Confira sua conexão e tente novamente.",
    "auth/account-exists-with-different-credential":
      "Este e-mail já usa outra forma de entrada. Use-a para acessar a campanha.",
    "auth/popup-closed-by-user": "",
    "auth/cancelled-popup-request": "",
  };
  return code && Object.hasOwn(messages, code)
    ? messages[code]
    : "Não foi possível concluir o acesso. Tente novamente.";
}

function Login({ auth }: { auth: Auth }) {
  const [mode, setMode] = useState<"options" | "signin" | "signup" | "reset">(
    "options",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  function change(next: typeof mode) {
    setMode(next);
    setMessage("");
    setPassword("");
  }
  async function google() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (e) {
      setMessage(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (mode === "reset") {
        await sendPasswordResetEmail(auth, email.trim());
        setMessage(
          "Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.",
        );
      } else if (mode === "signup") {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (e) {
      setMessage(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Gate>
      <p>Use o e-mail convidado para entrar em Porto Âmbar.</p>
      {mode === "options" ? (
        <div className="entry-actions">
          <button
            className="goldbtn"
            disabled={busy}
            onClick={() => void google()}
          >
            {busy ? "Abrindo o Google…" : "Entrar com Google"}
          </button>
          <button
            className="outlinebtn"
            disabled={busy}
            onClick={() => change("signin")}
          >
            Usar e-mail e senha
          </button>
        </div>
      ) : (
        <form className="entry-form" onSubmit={submit}>
          <h2>
            {mode === "reset"
              ? "Recuperar senha"
              : mode === "signup"
                ? "Criar conta com e-mail"
                : "Entrar com e-mail"}
          </h2>
          <label>
            E-mail
            <input
              autoFocus
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {mode !== "reset" && (
            <label>
              Senha
              <input
                type="password"
                minLength={mode === "signup" ? 6 : undefined}
                required
                autoComplete={
                  mode === "signup" ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <button className="goldbtn" disabled={busy}>
            {busy
              ? "Aguarde…"
              : mode === "reset"
                ? "Enviar link"
                : mode === "signup"
                  ? "Criar conta"
                  : "Entrar"}
          </button>
          <div className="entry-links">
            {mode === "signin" ? (
              <>
                <button type="button" onClick={() => change("signup")}>
                  Primeiro acesso
                </button>
                <button type="button" onClick={() => change("reset")}>
                  Esqueci a senha
                </button>
              </>
            ) : (
              <button type="button" onClick={() => change("signin")}>
                Voltar ao login
              </button>
            )}
            <button type="button" onClick={() => change("options")}>
              Outras opções
            </button>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </Gate>
  );
}

function Verify({
  user,
  verified,
  logout,
}: {
  user: User;
  verified: () => void;
  logout: () => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await sendEmailVerification(user);
      setMessage(
        "Link enviado. Abra a mensagem de confirmação e depois volte à campanha.",
      );
    } catch (e) {
      setMessage(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    setBusy(true);
    try {
      await user.reload();
      if (!user.emailVerified) {
        setMessage(
          "A confirmação ainda está pendente. Confira também a pasta de spam.",
        );
        return;
      }
      await user.getIdToken(true);
      verified();
    } catch (e) {
      setMessage(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Gate>
      <h2>Confirme seu e-mail</h2>
      <p>
        Solicite o link de confirmação para <strong>{user.email}</strong>.
        Depois de abri-lo, volte a esta página para entrar.
      </p>
      <div className="entry-actions">
        <button className="goldbtn" disabled={busy} onClick={() => void send()}>
          Enviar link de confirmação
        </button>
        <button
          className="outlinebtn"
          disabled={busy}
          onClick={() => void check()}
        >
          Já confirmei meu e-mail
        </button>
      </div>
      <div className="entry-links">
        <button
          disabled={busy}
          onClick={() => void logout().catch((e) => setMessage(authMessage(e)))}
        >
          Sair e trocar de conta
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </Gate>
  );
}

function Campaign() {
  const [auth, setAuth] = useState<Auth>();
  const [session, setSession] = useState<{
    user: User | null;
    verified: boolean;
  }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    let unsubscribe: (() => void) | undefined;
    loadAuth()
      .then((auth) => {
        if (!live) return;
        auth.languageCode = "pt-BR";
        setAuth(auth);
        unsubscribe = onAuthStateChanged(
          auth,
          (user) => {
            setSession({ user, verified: !!user?.emailVerified });
            setError("");
          },
          () => setError("O acesso à campanha está indisponível."),
        );
      })
      .catch(() => {
        if (live)
          setError(
            "Não foi possível carregar o acesso à campanha. Confira a configuração do Firebase e sua conexão.",
          );
      });
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [attempt]);
  if (!session || !auth)
    return (
      <Gate>
        <p role={error ? "alert" : "status"}>
          {error || "Conectando à campanha…"}
        </p>
        {error && (
          <button
            className="outlinebtn"
            onClick={() => {
              setError("");
              setAttempt(attempt + 1);
            }}
          >
            Tentar novamente
          </button>
        )}
      </Gate>
    );
  if (!session.user) return <Login auth={auth} />;
  const user = session.user;
  const logout = () => signOut(auth);
  if (!session.verified)
    return (
      <Verify
        key={user.uid}
        user={user}
        verified={() => setSession({ user, verified: true })}
        logout={logout}
      />
    );
  return (
    <Game
      key={user.uid}
      uid={user.uid}
      email={user.email ?? ""}
      logout={logout}
    />
  );
}

createRoot(document.getElementById("root")!).render(<Campaign />);
