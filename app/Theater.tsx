"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Dices,
  Feather,
  Flame,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  MoreHorizontal,
  Send,
  X,
} from "lucide-react";
import AvatarImage, { type Avatar } from "./AvatarImage";
import "./theater.css";

interface Choice {
  id: string;
  label: string;
  attribute: string;
  cost: number;
}
interface Scene {
  chapter: number;
  caseNumber: number;
  title: string;
  art: "harbor" | "lens";
  text: string;
  speaker?: string;
  quote?: string;
  choices: Choice[];
  memes: Choice[];
  finished?: boolean;
  nextAdventureLabel?: string;
}
interface Entry {
  id: string;
  title: string;
  action: string;
  text: string;
  roll?: {
    die: number;
    bonus: number;
    total: number;
    dc: number;
    success: boolean;
  };
}
interface Character {
  avatar?: Avatar;
  portraitVersion?: number;
  id: string;
  name: string;
  aura: number;
  location: string;
}
type Turn = { choiceId: string } | { text: string };
interface Props {
  state: {
    character?: Character | null;
    scene: Scene;
    journal?: Entry[];
    ai?: boolean;
  };
  busy: boolean;
  onTurn: (data: Turn) => Promise<boolean>;
  onTravel: (dest: "city" | "adventure") => Promise<boolean>;
  onMenu: () => void;
  onFullscreen: () => void;
  isFullscreen: boolean;
  fullscreenAvailable: boolean;
  firstTurn: boolean;
  error: string;
  retry: () => void;
}

const cast = {
  Yara: { name: "Yara", image: "yara", preset: 0 },
  Téo: { name: "Téo", image: "teo", preset: 1 },
  Ima: { name: "Ima", image: "ima", preset: 2 },
  Capitã: { name: "Mara", image: "mara", preset: 3 },
  Mina: { name: "Mina", image: "mina", preset: 0 },
  Seu: { name: "Seu Nilo", image: "nilo", preset: 3 },
};
type Phase = "result" | "narration" | "speech";
const number = (n: number) => String(n || 1).padStart(2, "0");
const readKey = "limiar:leitura-v2";

function previousAction(text: string) {
  // Rewards are appended to every adjudicated entry after the narration.
  const match = / · (?=\+\d+ XP(?: · |$))/.exec(text);
  return match
    ? { text: text.slice(0, match.index), facts: text.slice(match.index + 3) }
    : { text, facts: "" };
}

function SpeakerPortrait({ speaker }: { speaker: string }) {
  const person =
    speaker === "Yara do outro cais"
      ? { name: "Yara do outro cais", image: "yara-futura", preset: 0 }
      : cast[speaker.split(/[ ,]/)[0] as keyof typeof cast];
  const [fallback, setFallback] = useState(false);
  if (!person) return null;
  return (
    <div
      className={
        "theater-portrait" + (fallback ? " theater-portrait-fallback" : "")
      }
      aria-hidden="true"
    >
      <img
        className="theater-actor"
        src={
          fallback
            ? `/art/portrait-${person.preset}.webp`
            : `/art/cast-${person.image}.webp`
        }
        alt=""
        onError={() => setFallback(true)}
      />
    </div>
  );
}

function Actions({
  scene,
  ai,
  aura,
  busy,
  error,
  first,
  close,
  turn,
}: {
  scene: Scene;
  ai: boolean;
  aura: number;
  busy: boolean;
  error: string;
  first: boolean;
  close: () => void;
  turn: (data: Turn) => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [mode, setMode] = useState<"Ações" | "Memes" | "Livre">("Ações");
  const [free, setFree] = useState("");
  useEffect(() => {
    const dialog = ref.current;
    const active = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (active?.isConnected) active.focus({ preventScroll: true });
    };
  }, []);
  async function choose(data: Turn) {
    if (busy || submitting.current) return;
    submitting.current = true;
    try {
      if (await turn(data)) close();
    } finally {
      submitting.current = false;
    }
  }
  const options = mode === "Memes" ? scene.memes : scene.choices;
  const modes = ai
    ? (["Ações", "Memes", "Livre"] as const)
    : (["Ações", "Memes"] as const);
  return (
    <dialog
      className="theater-drawer"
      ref={ref}
      aria-labelledby="theater-action-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div className="theater-drawer-inner">
        <div className="theater-drawer-head">
          <div>
            <span className="theater-chapter">SUA VEZ</span>
            <h2 id="theater-action-title">O que você faz?</h2>
          </div>
          <button
            type="button"
            aria-label="Fechar ações"
            className="theater-close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {first && (
          <p className="theater-help">
            Escolha uma abordagem. O mestre rola o teste e conta o que acontece.
          </p>
        )}
        <div className="theater-tabs" role="group" aria-label="Tipo de ação">
          {modes.map((label) => (
            <button
              key={label}
              disabled={busy}
              aria-pressed={mode === label}
              onClick={() => setMode(label)}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "Livre" ? (
          <form
            className="theater-free"
            onSubmit={(e) => {
              e.preventDefault();
              if (free.trim().length >= 2) void choose({ text: free.trim() });
            }}
          >
            <label htmlFor="theater-free-text">
              Descreva sua ação ao mestre
            </label>
            <textarea
              id="theater-free-text"
              value={free}
              onChange={(e) => setFree(e.target.value)}
              rows={3}
              maxLength={420}
              placeholder="Eu me aproximo do cais e…"
              disabled={busy}
            />
            <button
              className="theater-submit"
              disabled={busy || free.trim().length < 2}
            >
              <Send />
              {busy ? "Resolvendo…" : "Enviar ação"}
            </button>
          </form>
        ) : (
          <div className="theater-options">
            {options.map((choice) => {
              const insufficient = choice.cost > aura;
              return (
                <button
                  type="button"
                  key={choice.id}
                  disabled={busy || insufficient}
                  onClick={() => void choose({ choiceId: choice.id })}
                >
                  <span>{choice.label}</span>
                  <span className="theater-test">
                    {choice.attribute}
                    {choice.cost > 0 && (
                      <span className="theater-cost">
                        <Flame />
                        {insufficient
                          ? "Aura insuficiente"
                          : choice.cost + " aura"}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {busy && (
          <p className="theater-help" role="status">
            O mestre está resolvendo a ação…
          </p>
        )}
        {error && (
          <p className="theater-drawer-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}

function SceneReader({ readId, ...props }: Props & { readId: string }) {
  const {
    state,
    busy,
    onMenu,
    onTravel,
    onTurn,
    onFullscreen,
    fullscreenAvailable,
    isFullscreen,
    firstTurn,
    error,
    retry,
  } = props;
  const scene = state.scene;
  const c = state.character;
  const latest = state.journal?.[0];
  const entry = scene.chapter > 1 && latest?.roll ? latest : undefined;
  const phases: Phase[] = [
    ...(entry ? ["result" as const] : []),
    "narration",
    ...(scene.quote ? ["speech" as const] : []),
  ];
  const [position, setPosition] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const [travelBusy, setTravelBusy] = useState(false);
  const traveling = useRef(false);
  const advanceButton = useRef<HTMLButtonElement>(null);
  const step = Math.min(position, phases.length - 1);
  const phase = phases[step];
  const endOfPage = step === phases.length - 1;
  const inCity = c?.location === "city";
  const currentSpeaker = scene.speaker || "";
  const outcome = entry ? previousAction(entry.text) : undefined;
  const narrator =
    phase === "result"
      ? c?.name || "Sua ação"
      : phase === "speech"
        ? currentSpeaker
        : "Narrador";
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(readKey) || "null");
      if (
        saved?.id === readId &&
        Number.isInteger(saved.position) &&
        saved.position >= 0
      )
        setPosition(saved.position);
    } catch {}
  }, [readId]);
  function goTo(next: number) {
    setPosition(next);
    try {
      sessionStorage.setItem(
        readKey,
        JSON.stringify({ id: readId, position: next }),
      );
    } catch {}
    advanceButton.current?.focus({ preventScroll: true });
  }
  async function travel() {
    if (traveling.current || busy) return;
    traveling.current = true;
    setTravelBusy(true);
    try {
      if (inCity) {
        await onTravel("adventure");
      } else await onTravel("city");
    } finally {
      traveling.current = false;
      setTravelBusy(false);
    }
  }
  function advance() {
    if (busy || travelBusy) return;
    if (!endOfPage) {
      goTo(step + 1);
      return;
    }
    if (scene.finished || inCity) {
      void travel();
      return;
    }
    setChoosing(true);
  }
  const nextLabel = !endOfPage
    ? "Continuar"
    : inCity
      ? scene.nextAdventureLabel || "Retomar aventura"
      : scene.finished
        ? "Ir para a cidade"
        : "Agir";
  const location =
    scene.art === "lens"
      ? "Farol de Porto Âmbar"
      : scene.caseNumber === 2
        ? "Mercado de Porto Âmbar"
        : "Porto Âmbar";
  const block =
    phase === "speech"
      ? scene.quote
      : phase === "result"
        ? outcome?.text
        : scene.text;

  return (
    <section className="theater" aria-label="Aventura" data-scene-phase={phase}>
      <img
        className="theater-backdrop"
        src={scene.art === "lens" ? "/art/lens.webp" : "/art/harbor.webp"}
        alt=""
      />
      <div className="theater-wash" />
      <header className="theater-bar">
        <div className="theater-brand">
          <img alt="" src="/favicon.svg" />
          <span>
            LIMIAR<small>CRÔNICAS DE AURA</small>
          </span>
        </div>
        <div className="theater-tools">
          {fullscreenAvailable && (
            <button
              aria-label={
                isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia"
              }
              title={isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia"}
              aria-pressed={isFullscreen}
              onClick={onFullscreen}
            >
              {isFullscreen ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          <button
            className="theater-menu"
            onClick={onMenu}
            aria-label="Abrir menu do jogo"
          >
            <Menu />
            <span>Menu</span>
          </button>
        </div>
      </header>
      <div className="theater-scene-heading">
        <div className="theater-catalog">
          <span className="theater-chapter">
            Capítulo {number(scene.chapter)}
          </span>
          <i aria-hidden="true" />
          <span className="theater-place">
            <MapPin />
            {location}
          </span>
        </div>
        <h1>{scene.title}</h1>
      </div>
      {phase === "result" && c?.avatar ? (
        <div
          className="theater-portrait theater-portrait-fallback"
          aria-hidden="true"
        >
          <AvatarImage
            avatar={c.avatar}
            src={
              c.portraitVersion
                ? "/api/portrait?v=" + c.portraitVersion
                : undefined
            }
            className="theater-actor"
          />
        </div>
      ) : (
        currentSpeaker && (
          <SpeakerPortrait key={currentSpeaker} speaker={currentSpeaker} />
        )
      )}
      <div className="theater-deck">
        <div className="theater-reading" aria-live="polite" aria-atomic="true">
          <div className="theater-speaker">
            {phase === "result" ? (
              <Dices />
            ) : phase === "speech" ? (
              <span className="theater-speaker-jewel" />
            ) : (
              <Feather />
            )}
            <span>{narrator}</span>
            {phase === "result" && <small>Resultado da ação</small>}
          </div>
          <div className="theater-paper" key={phase}>
            <div className="theater-paragraph">
              <p>{phase === "speech" ? <q>{block}</q> : block}</p>
              {phase === "result" && entry?.roll && (
                <div className="theater-outcome">
                  <span>
                    d20 {entry.roll.die} + {entry.roll.bonus} ={" "}
                    <b>{entry.roll.total}</b> / CD {entry.roll.dc}
                  </span>
                  {outcome?.facts && <span>{outcome.facts}</span>}
                </div>
              )}
            </div>
            <div className="theater-reading-controls">
              <div className="theater-steps">
                {step > 0 && (
                  <button
                    type="button"
                    aria-label="Reler trecho anterior"
                    title="Reler trecho anterior"
                    onClick={() => goTo(step - 1)}
                    disabled={busy || travelBusy}
                  >
                    <ChevronLeft />
                  </button>
                )}
                <span aria-label={`Trecho ${step + 1} de ${phases.length}`}>
                  {phases.map((p, i) => (
                    <i key={p} className={i === step ? "current" : ""} />
                  ))}
                </span>
              </div>
              <button
                className="theater-next"
                type="button"
                ref={advanceButton}
                disabled={busy || travelBusy}
                onClick={advance}
              >
                {travelBusy ? "Viajando…" : nextLabel}
                {!endOfPage ? (
                  <ChevronRight />
                ) : inCity || scene.finished ? (
                  <Compass />
                ) : (
                  <MoreHorizontal />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
      {error && !choosing && (
        <div role="alert" className="theater-alert">
          {error}
          <button onClick={retry}>Sincronizar</button>
        </div>
      )}
      {choosing && (
        <Actions
          scene={scene}
          ai={!!state.ai}
          aura={c?.aura ?? 0}
          busy={busy}
          first={firstTurn}
          error={error}
          close={() => setChoosing(false)}
          turn={onTurn}
        />
      )}
    </section>
  );
}

export default function Theater(props: Props) {
  const { scene, character, journal } = props.state;
  const readId = [
    character?.id ?? "prologo",
    scene.caseNumber,
    scene.title,
    journal?.[0]?.id ?? "abertura",
  ].join("|");
  return <SceneReader key={readId} readId={readId} {...props} />;
}
