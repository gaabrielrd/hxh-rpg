"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, ChevronLeft, Feather, Shuffle, Sparkles } from "lucide-react";
import AvatarImage, {
  lookNames,
  palettes,
  savedLook,
  type Avatar,
} from "./AvatarImage";
import "./arrival.css";

const stages = ["Prólogo", "Identidade", "Afinidade"] as const;
const looks = ["Mensageira", "Explorador", "Erudita", "Capitão"] as const;
const paths = [
  {
    name: "Reforço",
    gift: "Medalha de cobre",
    strong: "Corpo",
    image:
      "Você aperta o lacre. A madeira sob seus dedos parece forte como ferro.",
  },
  {
    name: "Emissão",
    gift: "Cristal de eco",
    strong: "Percepção",
    image:
      "Você lança um pulso pelo lacre. Algo no outro extremo do cais responde.",
  },
  {
    name: "Transmutação",
    gift: "Fio de seda de tempestade",
    strong: "Agilidade",
    image:
      "Um fio de aura elástico nasce entre seus dedos e acompanha o vento.",
  },
  {
    name: "Materialização",
    gift: "Lente de quartzo",
    strong: "Percepção",
    image:
      "Sua aura toma a forma de uma lente. Há uma marca minúscula na cera.",
  },
  {
    name: "Manipulação",
    gift: "Bússola de bolso",
    strong: "Vontade",
    image: "As lascas de cera giram sobre a mesa, obedecendo aos seus dedos.",
  },
  {
    name: "Especialização",
    gift: "Selo de cera azul",
    strong: "Vontade",
    image: "Ao tocar a cera, você escuta uma lembrança que alguém deixou nela.",
  },
] as const;

type Draft = { step: number; name: string; avatar: Avatar; affinity: string };
type ArrivalProps = {
  act: (data: {
    type: "create";
    name: string;
    affinity: string;
    avatar: Avatar;
  }) => Promise<boolean>;
  busy: boolean;
  uid: string;
  onSignOut: () => void;
  ready: boolean;
  error: string;
  retry: () => void;
  onComplete: () => void;
};

const blank: Draft = {
  step: 0,
  name: "",
  avatar: { portrait: 1, seed: 120, color: palettes[0][1] },
  affinity: "Reforço",
};

const normalized = (name: string) =>
  name.normalize("NFC").trim().replace(/\s+/gu, " ");
function validName(name: string) {
  const value = normalized(name);
  return (
    value.length >= 2 &&
    value.length <= 32 &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)
  );
}
function readDraft(storageKey: string): Draft {
  try {
    const raw = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (
      !raw ||
      typeof raw.name !== "string" ||
      !Number.isInteger(raw.step) ||
      raw.step < 0 ||
      raw.step > 2
    )
      return blank;
    const avatar = raw.avatar;
    const validAvatar =
      avatar &&
      Number.isInteger(avatar.portrait) &&
      avatar.portrait >= 0 &&
      avatar.portrait < looks.length &&
      Number.isInteger(avatar.seed) &&
      avatar.seed >= 0 &&
      avatar.seed < 1000000 &&
      palettes.some(([, color]) => color === avatar.color);
    return {
      name: raw.name.slice(0, 32),
      step: raw.step === 2 && !validName(raw.name) ? 1 : raw.step,
      affinity:
        paths.find((path) => path.name === raw.affinity)?.name ||
        blank.affinity,
      avatar: validAvatar
        ? { ...avatar, look: savedLook(avatar.look) }
        : blank.avatar,
    };
  } catch {
    return blank;
  }
}
function storeDraft(storageKey: string, draft: Draft) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    /* The form still works without browser storage. */
  }
}
function Mark() {
  return (
    <div className="arrival-mark" aria-label="Limiar, Crônicas de Aura">
      <svg viewBox="0 0 58 64" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m29 3 20 28-20 30L9 33z" />
          <path d="m29 12 12 19-12 21-12-20zM4 32h12m26 0h12M29 0v8m0 48v8" />
        </g>
        <path fill="currentColor" d="m29 20 6 11-6 12-6-11z" />
      </svg>
      <span>
        <strong>LIMIAR</strong>
        <small>CRÔNICAS DE AURA</small>
      </span>
    </div>
  );
}
export default function Arrival({
  act,
  busy,
  uid,
  onSignOut,
  ready,
  error,
  retry,
  onComplete,
}: ArrivalProps) {
  const storageKey = "limiar.arrival.v1." + uid;
  const [draft, setDraft] = useState<Draft>(blank);
  const [hydrated, setHydrated] = useState(false);
  const [usePanel, setUsePanel] = useState(false);
  const [nameError, setNameError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const playerName = useRef<HTMLInputElement>(null);
  const creating = useRef(false);
  const didStep = useRef(false);
  const selected = paths.find((p) => p.name === draft.affinity) || paths[0];

  useEffect(() => {
    setDraft(readDraft(storageKey));
    setHydrated(true);
  }, [storageKey]);
  useEffect(() => {
    if (hydrated) storeDraft(storageKey, draft);
  }, [draft, hydrated, storageKey]);
  useEffect(() => {
    if (didStep.current) {
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    }
  }, [draft.step]);
  function step(n: number) {
    if (busy || creating.current) return;
    didStep.current = true;
    setDraft((current) => ({ ...current, step: n }));
  }
  function enterName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!validName(draft.name)) {
      setNameError("Use de 2 a 32 caracteres para o nome.");
      playerName.current?.focus();
      return;
    }
    setNameError("");
    step(2);
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating.current || busy || !ready || !validName(draft.name)) return;
    creating.current = true;
    try {
      const ok = await act({
        type: "create",
        name: normalized(draft.name),
        affinity: draft.affinity,
        avatar: draft.avatar,
      });
      if (ok) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          /* No browser storage. */
        }
        onComplete();
      }
    } finally {
      creating.current = false;
    }
  }
  const stepIndex = draft.step;
  const look = savedLook(draft.avatar.look);
  return (
    <main
      className={`arrival arrival--${stepIndex === 0 ? "prologue" : "form"}`}
      aria-label="Entrada em Porto Âmbar"
    >
      <div className="arrival-back" aria-hidden="true">
        <img src="/art/harbor.webp" alt="" fetchPriority="high" />
      </div>
      <header className="arrival-top">
        <Mark />
        <button
          type="button"
          className="arrival-backbtn"
          disabled={busy}
          onClick={onSignOut}
        >
          Sair da conta
        </button>
        <div
          className="arrival-progress"
          aria-label={`Etapa ${stepIndex + 1} de 3: ${stages[stepIndex]}`}
        >
          <span>{stages[stepIndex]}</span>
          <i aria-hidden="true" />
          <b>0{stepIndex + 1} / 03</b>
        </div>
      </header>
      {stepIndex === 0 ? (
        <>
          <div className="arrival-yara" data-panel={usePanel}>
            <img
              alt="Yara, mensageira de Porto Âmbar"
              src={usePanel ? "/art/portrait-0.webp" : "/art/cast-yara.webp"}
              onError={() => setUsePanel(true)}
            />
          </div>
          <section className="arrival-opening">
            <h1 ref={heading} tabIndex={-1}>
              <span>Chegada a</span>Porto Âmbar
            </h1>
            <p className="arrival-setting">
              O dirigível desce sobre as pontes. Entre as vozes do cais, uma
              mensageira de cachecol dourado chama por você.
            </p>
            <div className="arrival-speech">
              <div className="arrival-byline">
                <i aria-hidden="true" />
                Yara <small>Mensageira do cais</small>
              </div>
              <blockquote>
                “Primeira vez em Porto Âmbar? Então vem comigo. Antes que esse
                dirigível parta, eu preciso saber como te chamar.”
              </blockquote>
            </div>
            <button
              className="arrival-primary"
              type="button"
              onClick={() => step(1)}
            >
              <Feather size={17} />
              Começar a jornada
            </button>
          </section>
        </>
      ) : (
        <section className="arrival-work">
          <figure className="arrival-player">
            <div className="arrival-player-frame">
              <AvatarImage
                avatar={draft.avatar}
                alt={`${normalized(draft.name) || looks[draft.avatar.portrait]}, traje ${lookNames[look].toLocaleLowerCase("pt-BR")}`}
              />
            </div>
            <figcaption>
              {normalized(draft.name) || "Seu personagem"}
            </figcaption>
          </figure>
          {stepIndex === 1 ? (
            <form className="arrival-controls" noValidate onSubmit={enterName}>
              <h1 ref={heading} tabIndex={-1}>
                Quem chega ao cais?
              </h1>
              <label className="arrival-field" htmlFor="arrival-name">
                Nome do personagem
              </label>
              <input
                id="arrival-name"
                className="arrival-name"
                autoComplete="off"
                ref={playerName}
                required
                minLength={2}
                maxLength={32}
                placeholder="Como te chamam?"
                value={draft.name}
                onChange={(e) => {
                  setDraft({ ...draft, name: e.target.value });
                  setNameError("");
                }}
                aria-invalid={!!nameError}
                aria-describedby={nameError ? "arrival-name-error" : undefined}
              />
              {nameError && (
                <p
                  role="alert"
                  id="arrival-name-error"
                  className="arrival-field-error"
                >
                  {nameError}
                </p>
              )}
              <fieldset className="arrival-portraits">
                <legend>Retrato</legend>
                <div>
                  {looks.map((name, portrait) => (
                    <button
                      type="button"
                      key={name}
                      aria-label={name}
                      aria-pressed={draft.avatar.portrait === portrait}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          avatar: { ...draft.avatar, portrait },
                        })
                      }
                    >
                      <AvatarImage avatar={{ ...draft.avatar, portrait }} />
                      {draft.avatar.portrait === portrait && (
                        <Check size={14} />
                      )}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="arrival-palette">
                <legend>Cor do traje</legend>
                <div>
                  {palettes.map(([name, color]) => (
                    <button
                      type="button"
                      key={color}
                      aria-label={name}
                      aria-pressed={draft.avatar.color === color}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          avatar: { ...draft.avatar, color },
                        })
                      }
                    >
                      <i style={{ background: color }}>
                        {draft.avatar.color === color && <Check size={14} />}
                      </i>
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="arrival-look">
                <button
                  className="arrival-variation"
                  type="button"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      avatar: {
                        ...current.avatar,
                        look:
                          (savedLook(current.avatar.look) + 1) %
                          lookNames.length,
                      },
                    }))
                  }
                >
                  <Shuffle size={16} />
                  Gerar variação
                </button>
                <span role="status">
                  {lookNames[look]} · {look + 1} de {lookNames.length}
                </span>
              </div>
              <div className="arrival-foot">
                <button
                  className="arrival-backbtn"
                  type="button"
                  onClick={() => step(0)}
                >
                  <ChevronLeft size={16} />
                  Voltar
                </button>
                <button className="arrival-primary" type="submit">
                  Escolher afinidade
                </button>
              </div>
            </form>
          ) : (
            <form className="arrival-controls" onSubmit={create}>
              <h1 ref={heading} tabIndex={-1}>
                Desperte seu Nen
              </h1>
              <p className="arrival-prompt">
                Yara entrega um lacre de cera. Como sua aura responde?
              </p>
              <fieldset className="arrival-paths">
                <legend className="arrival-sr">Afinidade de Nen</legend>
                {paths.map((path) => (
                  <label
                    key={path.name}
                    className={path.name === draft.affinity ? "chosen" : ""}
                  >
                    <input
                      type="radio"
                      name="arrival-affinity"
                      value={path.name}
                      checked={draft.affinity === path.name}
                      disabled={busy}
                      onChange={() =>
                        setDraft({ ...draft, affinity: path.name })
                      }
                    />
                    <span>{path.name}</span>
                  </label>
                ))}
              </fieldset>
              <div aria-live="polite" className="arrival-affinity-detail">
                <p>{selected.image}</p>
                <small>
                  +2 {selected.strong} <span>·</span> {selected.gift}
                </small>
              </div>
              <p className="arrival-next">
                Ao entrar, leia a fala de Yara e abra as ações para responder.
              </p>
              {error && (
                <div className="arrival-field-error" role="alert">
                  {error}{" "}
                  <button type="button" onClick={retry}>
                    Conferir conexão
                  </button>
                </div>
              )}
              <div className="arrival-foot">
                <button
                  className="arrival-backbtn"
                  type="button"
                  disabled={busy}
                  onClick={() => step(1)}
                >
                  <ChevronLeft size={16} />
                  Voltar
                </button>
                <button
                  className="arrival-primary"
                  type="submit"
                  disabled={busy || !ready}
                >
                  <Sparkles size={16} />
                  {busy ? "Criando personagem…" : "Criar e entrar na aventura"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
      {stepIndex === 0 && error && (
        <div className="arrival-net-error" role="alert">
          {error}
          <button type="button" onClick={retry}>
            Tentar novamente
          </button>
        </div>
      )}
    </main>
  );
}
