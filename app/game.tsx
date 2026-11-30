"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Backpack,
  BookMarked,
  BookOpen,
  ChevronRight,
  Compass,
  Dices,
  Flame,
  Heart,
  Landmark,
  Orbit,
  ScrollText,
  UserRound,
  X,
} from "lucide-react";
import { City, Guide, Journal } from "./aux";
import AvatarStudio from "./AvatarStudio";
import AvatarImage from "./AvatarImage";
import Arrival from "./Arrival";
import Theater from "./Theater";
import { apiFetch } from "./firebase";
import "./table-menu.css";

type Tab = "aventura" | "cidade" | "diario" | "guia";
const affinityInfo: Record<string, string> = {
  Reforço: "Fortaleça o corpo e os objetos com sua aura.",
  Emissão: "Separe a aura do corpo e sinta ecos distantes.",
  Transmutação: "Dê à aura propriedades de materiais e substâncias.",
  Materialização: "Dê forma física à aura e crie ferramentas.",
  Manipulação: "Use sua aura para conduzir objetos e movimentos.",
  Especialização: "Perceba vestígios que escapam às outras afinidades.",
};
const mono = (n: number) => String(n).padStart(2, "0");

function Sigil({ small = false }: { small?: boolean }) {
  return (
    <svg
      className={small ? "sigil small" : "sigil"}
      viewBox="0 0 60 64"
      aria-hidden="true"
    >
      <g fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M30 3 49 29 30 60 11 34z" />
        <path d="m30 11 12 20-12 21-12-20zM5 32h12m26 0h12M30 0v9m0 46v9" />
      </g>
      <path fill="currentColor" d="m30 18 7 13-7 12-7-12z" />
    </svg>
  );
}
function Die({ value }: { value?: number }) {
  return (
    <svg viewBox="0 0 44 44" className="die" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        <path d="m22 2 17 10 2 20-19 10L3 32l2-20z" />
        <path d="m22 2-7 11h15zM5 12l10 1-9 15zm34 0-9 1 8 15zM3 32l8-3 11 13 11-13 8 3M15 13 9 29h26l-5-16z" />
      </g>
      <text
        x="22"
        y="25"
        fontSize="10"
        textAnchor="middle"
        fontWeight="bold"
        fill="currentColor"
      >
        {value ?? 20}
      </text>
    </svg>
  );
}
function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  wide?: boolean;
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    const focus = document.activeElement as HTMLElement;
    d?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      d?.close();
      focus?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "popup journey-popup wide" : "popup journey-popup"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-label={title}
    >
      <div className="pop-content">
        <div className="pop-head">
          <h2>{title}</h2>
          <button className="iconbutton" onClick={close} aria-label="Fechar">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Meter({
  label,
  n,
  max,
  kind,
}: {
  label: string;
  n: number;
  max: number;
  kind: "life" | "aura";
}) {
  const I = kind === "life" ? Heart : Flame;
  return (
    <div className={"meter " + kind}>
      <div>
        <span>
          <I size={15} />
          {label}
        </span>
        <b>
          {n} <em>/ {max}</em>
        </b>
      </div>
      <div className="track">
        <i
          style={{ width: `${Math.min(100, (100 * n) / Math.max(1, max))}%` }}
        />
      </div>
    </div>
  );
}
function DiceBox() {
  const [r, setR] = useState<number | null>(null);
  const [rolls, setRolls] = useState<number[]>([]);
  function roll() {
    let a = crypto.getRandomValues(new Uint32Array(1))[0];
    while (a >= 4294967280) a = crypto.getRandomValues(new Uint32Array(1))[0];
    const n = (a % 20) + 1;
    setR(n);
    setRolls((prev) => [n, ...prev].slice(0, 8));
  }
  return (
    <div className="dicebox">
      <Die value={r ?? 20} />
      <p role="status">
        {r === null
          ? "Faça uma rolagem avulsa da mesa."
          : `Você tirou ${r} no d20.`}
      </p>
      <button className="goldbtn" onClick={roll}>
        <Dices size={19} />
        Rolar d20
      </button>
      {rolls.length > 0 && (
        <span className="field-hint">
          Últimas rolagens · {rolls.join(" / ")}
        </span>
      )}
    </div>
  );
}
function emptyState() {
  return {
    character: null,
    scene: null,
    journal: [],
    players: [],
    posts: [],
    offers: [],
    ai: false,
  };
}
type Popup = "menu" | "sheet" | "dice" | null;
const tabNames: Record<Tab, string> = {
  aventura: "Aventura",
  cidade: "Cidade compartilhada",
  diario: "Diário de jornada",
  guia: "Livro de regras",
};
const toolsMenu = [
  { id: "sheet", name: "Ficha e inventário", Icon: UserRound },
  { id: "diario", name: "Diário de jornada", Icon: BookMarked },
  { id: "cidade", name: "Porto Âmbar", Icon: Landmark },
  { id: "guia", name: "Livro de regras", Icon: BookOpen },
  { id: "dice", name: "Rolagem livre", Icon: Dices },
] as const;

export default function Game({
  uid,
  email,
  logout,
}: {
  uid: string;
  email: string;
  logout: () => Promise<void>;
}) {
  const [state, setState] = useState<any>(emptyState);
  const [tab, setTab] = useState<Tab>("aventura");
  const [popup, setPopup] = useState<Popup>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [blocked, setBlocked] = useState("");
  const [custom, setCustom] = useState("");
  const [isFullscreen, setFullscreen] = useState(false);
  const [fullscreenAvailable, setFullscreenAvailable] = useState(false);
  const [screenNotice, setScreenNotice] = useState("");
  useEffect(() => {
    if (!screenNotice) return;
    const timer = setTimeout(() => setScreenNotice(""), 7000);
    return () => clearTimeout(timer);
  }, [screenNotice]);
  const pending = useRef(false);
  const readNo = useRef(0);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const c = state.character;

  const read = useCallback(async (quiet = false) => {
    const n = ++readNo.current;
    try {
      const r = await apiFetch("/api/state", { cache: "no-store" });
      if (n !== readNo.current || pending.current) return;
      if (r.status === 401 || r.status === 403) {
        setState(emptyState());
        setCustom("");
        setPopup(null);
        setBlocked(
          r.status === 403
            ? "O e-mail desta conta precisa estar na lista de convidados da campanha."
            : "Sua sessão expirou. Entre novamente para continuar.",
        );
        setReady(false);
        return;
      }
      if (!r.ok) {
        const failure = await r.json().catch(() => ({}));
        throw new Error(
          typeof failure.error === "string"
            ? failure.error
            : "Não conseguimos abrir a sua jornada. Confira a conexão e tente novamente.",
        );
      }
      const s = await r.json();
      if (n !== readNo.current || pending.current) return;
      setBlocked("");
      setState(s);
      setReady(true);
      if (!quiet) setErr("");
    } catch (e: any) {
      if (n === readNo.current && !quiet)
        setErr(e.message || "Não foi possível carregar a jornada.");
    }
  }, []);
  useEffect(() => {
    void read();
    const sync = () => {
      const hash = location.hash.slice(1);
      setTab(
        hash === "cidade" || hash === "diario" || hash === "guia"
          ? hash
          : "aventura",
      );
      setPopup(null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [read]);
  useEffect(() => {
    if (tab !== "cidade" || c?.location !== "city") return;
    const timer = setInterval(() => {
      if (!document.hidden && !pending.current) void read(true);
    }, 6500);
    return () => clearInterval(timer);
  }, [tab, c?.location, read]);
  useEffect(() => {
    setCustom(c?.portraitVersion ? "/api/portrait?v=" + c.portraitVersion : "");
  }, [c?.id, c?.portraitVersion]);
  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    setFullscreenAvailable(
      Boolean(
        document.fullscreenEnabled &&
        document.documentElement.requestFullscreen,
      ),
    );
    update();
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled)
        await document.documentElement.requestFullscreen();
    } catch {
      setScreenNotice("O navegador manteve a cena no tamanho da janela.");
    }
  }
  async function act(data: any): Promise<boolean> {
    if (pending.current) return false;
    pending.current = true;
    readNo.current++;
    setBusy(true);
    setErr("");
    const key = JSON.stringify(data);
    if (retry.current?.key !== key)
      retry.current = { key, id: crypto.randomUUID() };
    try {
      const r = await apiFetch("/api/play", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, requestId: retry.current.id }),
      });
      const s: any = await r.json();
      if (!r.ok) {
        if (r.status < 500) retry.current = null;
        if (r.status === 401 || r.status === 403 || r.status === 409) {
          pending.current = false;
          await read(true);
        }
        throw new Error(s.error || "A ação não foi concluída.");
      }
      retry.current = null;
      setState(s);
      setReady(true);
      setBlocked("");
      return true;
    } catch (e: any) {
      setErr(e.message || "Não foi possível concluir. Tente novamente.");
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function go(t: Tab) {
    setPopup(null);
    setTab(t);
    setErr("");
    // Hash navigation keeps shared links and browser Back working without remounting the scene.
    if (window.location.hash !== "#" + t) window.location.hash = t;
    if (t === "cidade") void read(true);
  }
  async function travel(location: "city" | "adventure") {
    if (!c) return false;
    if (c.location !== location && !(await act({ type: "travel", location })))
      return false;
    go(location === "city" ? "cidade" : "aventura");
    return true;
  }
  const doTurn = (data: any) =>
    !c || c.location !== "adventure"
      ? Promise.resolve(false)
      : act({ ...data, type: "turn", revision: c.revision });
  async function leaveAccount() {
    try {
      await logout();
    } catch {
      setErr("Não foi possível sair da conta. Tente novamente.");
    }
  }
  if (blocked)
    return (
      <main className="campaign-gate">
        <div className="campaign-intro">
          <h1>
            Limiar <span>Acesso à campanha</span>
          </h1>
          <p role="alert">{blocked}</p>
          <p>{email}</p>
          {err && <p role="alert">{err}</p>}
          <button className="goldbtn" onClick={() => void leaveAccount()}>
            Sair e trocar de conta
          </button>
          <button className="outlinebtn" onClick={() => void read()}>
            Conferir acesso
          </button>
        </div>
      </main>
    );
  if (!ready) {
    return (
      <main className="journey-loading">
        <div>
          <Sigil />
          <h1>Limiar</h1>
          <p role={err ? "alert" : "status"}>{err || "Abrindo sua jornada…"}</p>
          {err && (
            <button className="outlinebtn" onClick={() => void read()}>
              Tentar novamente
            </button>
          )}
        </div>
      </main>
    );
  }
  if (!c) {
    return (
      <Arrival
        act={act}
        busy={busy}
        uid={uid}
        onSignOut={() => void leaveAccount()}
        ready={ready}
        error={err}
        retry={() => void read()}
        onComplete={() => go("aventura")}
      />
    );
  }
  const auxProps = { state, act, openCreator: () => go("aventura"), busy };
  const view = tab === "aventura" ? popup : tab;
  function closeView() {
    if (tab !== "aventura") go("aventura");
    else setPopup(null);
  }
  const title =
    view === "sheet"
      ? "Ficha e inventário"
      : view === "dice"
        ? "Rolagem livre"
        : view === "menu"
          ? "Menu da jornada"
          : tabNames[tab];
  return (
    <>
      <Theater
        state={state}
        busy={busy}
        firstTurn={state.journal.length === 0}
        onTurn={doTurn}
        onTravel={travel}
        onMenu={() => setPopup("menu")}
        onFullscreen={() => void toggleFullscreen()}
        isFullscreen={isFullscreen}
        fullscreenAvailable={fullscreenAvailable}
        error={view ? "" : err}
        retry={() => void read()}
      />
      {screenNotice && (
        <div role="status" className="journey-screen-notice">
          {screenNotice}
        </div>
      )}
      {view && (
        <Modal
          key={view}
          title={title}
          wide={view === "cidade" || view === "diario" || view === "guia"}
          close={closeView}
        >
          {err && (
            <div className="alert" role="alert">
              {err}
              <button onClick={() => void read()}>Sincronizar</button>
            </div>
          )}
          {view === "menu" ? (
            <div className="journey-menu">
              <div className="journey-person">
                <AvatarImage avatar={c.avatar} src={custom} alt="" />
                <div>
                  <strong>{c.name}</strong>
                  <span>
                    Nível {c.level} · {c.affinity}
                  </span>
                </div>
              </div>
              {toolsMenu.map(({ id, name, Icon }) => (
                <button
                  key={id}
                  className="journey-menu-item"
                  onClick={() =>
                    id === "sheet" || id === "dice" ? setPopup(id) : go(id)
                  }
                >
                  <Icon />
                  <span>{name}</span>
                  <ChevronRight />
                </button>
              ))}
              <button
                className="outlinebtn full"
                onClick={() => void leaveAccount()}
                disabled={busy}
              >
                Sair da conta
              </button>
              <button className="outlinebtn full" onClick={closeView}>
                <Compass />
                Voltar à cena
              </button>
            </div>
          ) : view === "cidade" ? (
            <>
              <City {...auxProps} />
              {c.location === "city" && (
                <div className="journey-return">
                  <button
                    className="outlinebtn"
                    disabled={busy}
                    onClick={() => void travel("adventure")}
                  >
                    <Compass />
                    {state.scene.finished
                      ? state.scene.nextAdventureLabel
                      : "Sair da cidade e retomar a aventura"}
                  </button>
                </div>
              )}
            </>
          ) : view === "diario" ? (
            <Journal {...auxProps} />
          ) : view === "guia" ? (
            <Guide {...auxProps} />
          ) : view === "dice" ? (
            <DiceBox />
          ) : (
            <div className="character-details">
              <div className="sheet-intro">
                <AvatarImage avatar={c.avatar} src={custom} alt="Seu retrato" />
                <div>
                  <span className="micro">NÍVEL {mono(c.level)}</span>
                  <h3>{c.name}</h3>
                  <p>
                    {c.affinity} · {c.xp} XP
                  </p>
                </div>
              </div>
              <div className="stat-list">
                {Object.entries(c.attributes || {}).map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <strong>+{String(v)}</strong>
                  </div>
                ))}
              </div>
              <p>{affinityInfo[c.affinity]}</p>
              <Meter label="Vitalidade" n={c.hp} max={c.maxHp} kind="life" />
              <Meter label="Aura" n={c.aura} max={c.maxAura} kind="aura" />
              <section className="journey-inventory">
                <h3>
                  <Backpack size={18} /> Inventário
                </h3>
                {c.items.map((item: any) => (
                  <div className="item-line" key={item.id}>
                    <Orbit size={16} />
                    <span>{item.name}</span>
                    <b>×{item.quantity}</b>
                  </div>
                ))}
              </section>
              {state.ai && (
                <AvatarStudio
                  onSave={(url) => {
                    setCustom(url);
                    void read(true);
                  }}
                />
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
