"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  Compass,
  Crosshair,
  Dices,
  Eye,
  Feather,
  Hand,
  Landmark,
  MapPin,
  MessageSquare,
  Orbit,
  Package,
  Send,
  Shapes,
  Shield,
  Sparkles,
  Users,
  Waves,
  X,
  Zap,
} from "lucide-react";
import AvatarImage, { type Avatar } from "./AvatarImage";
import "./aux.css";

type Item = { id: string; name: string; quantity: number };
type Player = {
  id: string;
  name: string;
  affinity: string;
  items?: Item[];
  customPortraitUrl?: string | null;
  portraitVersion?: number;
  avatar?: Avatar;
};
type Character = Player & { location: "city" | "adventure" };
type Post = {
  id: string;
  name: string;
  text: string;
  createdAt?: string | number;
};
type Offer = {
  id: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  give: string;
  want: string;
  giveName: string;
  wantName: string;
  status: string;
};
type Roll = {
  die: number;
  bonus: number;
  dc: number;
  total: number;
  success: boolean;
  attribute: string;
};
type Entry = {
  id: string;
  title: string;
  text: string;
  action: string;
  roll?: Roll | null;
  createdAt?: string | number;
};
type ViewState = {
  ai?: boolean;
  character?: Character | null;
  players?: Player[];
  posts?: Post[];
  offers?: Offer[];
  journal?: Entry[];
};
type Input = { type: string; [field: string]: string };
type Props = {
  state: ViewState | null;
  act: (data: Input) => Promise<unknown>;
  openCreator: () => void;
  busy: boolean;
};

function Section({
  icon,
  title,
  children,
  className = "",
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`aux-panel ${className}`}>
      <header className="aux-panel-head">
        {icon}
        <h3>{title}</h3>
      </header>
      {children}
    </section>
  );
}
function stamp(value: string | number | undefined) {
  if (!value) return "";
  const ts =
    typeof value === "number" && value < 100000000000 ? value * 1000 : value;
  const normalized =
    typeof ts === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(ts)
      ? `${ts.replace(" ", "T")}Z`
      : ts;
  const date = new Date(normalized);
  return Number.isNaN(date.valueOf())
    ? ""
    : date.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
}
function sendForm(e: FormEvent, fn: () => void) {
  e.preventDefault();
  fn();
}
function Gate({
  heading,
  detail,
  label,
  onClick,
  busy,
}: {
  heading: string;
  detail: string;
  label: string;
  onClick: () => void;
  busy: boolean;
}) {
  return (
    <div className="aux-gate">
      <div className="aux-gate-mark">
        <Compass />
      </div>
      <div>
        <h3>{heading}</h3>
        <p>{detail}</p>
      </div>
      <button className="aux-btn aux-primary" disabled={busy} onClick={onClick}>
        {label}
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
function CityPortrait({ player, isMe }: { player: Player; isMe: boolean }) {
  const version = player.portraitVersion;
  const custom =
    player.customPortraitUrl ||
    (isMe && version ? `/api/portrait?v=${version}` : undefined);
  return (
    <span className="aux-avatar" style={{ borderColor: player.avatar?.color }}>
      <AvatarImage avatar={player.avatar} src={custom} loading="lazy" />
    </span>
  );
}
function InventoryField({
  label,
  items,
  value,
  change,
}: {
  label: string;
  items: Item[];
  value: string;
  change: (id: string) => void;
}) {
  return (
    <label className="aux-field">
      {label}
      <select required value={value} onChange={(e) => change(e.target.value)}>
        <option value="">Selecione um item</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} ×{i.quantity}
          </option>
        ))}
      </select>
    </label>
  );
}
function TradePanel({
  character,
  others,
  offers,
  act,
  busy,
}: {
  character: Character;
  others: Player[];
  offers: Offer[];
  act: Props["act"];
  busy: boolean;
}) {
  const [recipient, setRecipient] = useState("");
  const [give, setGive] = useState("");
  const [want, setWant] = useState("");
  const other = others.find((p) => p.id === recipient);
  const items = (character.items || []).filter((i) => i.quantity > 0);
  const theirs = (other?.items || []).filter(
    (i) => i.quantity > 0 && i.id !== give,
  );
  const valid = Boolean(
    other &&
    items.some((i) => i.id === give) &&
    theirs.some((i) => i.id === want),
  );
  async function propose() {
    if (valid && (await act({ type: "offer", to: recipient, give, want }))) {
      setGive("");
      setWant("");
    }
  }
  const statuses: Record<string, string> = {
    pending: "Em aberto",
    open: "Em aberto",
    accepted: "Concluída",
    cancelled: "Cancelada",
    canceled: "Cancelada",
    declined: "Recusada",
    expired: "Expirada",
  };
  return (
    <Section title="Trocas" icon={<ArrowLeftRight />}>
      {others.length > 0 ? (
        <form className="aux-trade-form" onSubmit={(e) => sendForm(e, propose)}>
          <label className="aux-field">
            Negociar com
            <select
              required
              value={other?.id || ""}
              onChange={(e) => {
                setRecipient(e.target.value);
                setWant("");
              }}
            >
              <option value="">Selecione um viajante</option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {other && (
            <div className="aux-item-fields">
              <InventoryField
                label="Você oferece"
                items={items}
                value={give}
                change={(v) => {
                  setGive(v);
                  if (v === want) setWant("");
                }}
              />
              <InventoryField
                label="Em troca de"
                items={theirs}
                value={want}
                change={setWant}
              />
            </div>
          )}
          {other && (
            <div className="aux-form-foot">
              <span>Uma unidade de cada item.</span>
              <button className="aux-btn" disabled={busy || !valid}>
                <Send size={14} />
                Enviar proposta
              </button>
            </div>
          )}
        </form>
      ) : (
        <p className="aux-empty">
          Quando outro viajante chegar à praça, você poderá propor uma troca.
        </p>
      )}
      {offers.length > 0 && (
        <div className="aux-offers">
          <h4>Suas propostas</h4>
          {offers.map((o) => {
            const sent = o.from === character.id;
            const pending = o.status === "pending" || o.status === "open";
            return (
              <article className="aux-offer" key={o.id}>
                <div className="aux-offer-meta">
                  <strong>
                    {sent ? `Para ${o.toName}` : `De ${o.fromName}`}
                  </strong>
                  <span>{statuses[o.status] || o.status}</span>
                </div>
                <p className="aux-offer-items">
                  <span>{o.giveName || o.give}</span>
                  <ArrowRight size={14} />
                  <span>{o.wantName || o.want}</span>
                </p>
                {pending && (
                  <div className="aux-offer-actions">
                    {!sent && (
                      <button
                        disabled={busy}
                        className="aux-btn"
                        onClick={() => act({ type: "accept", id: o.id })}
                      >
                        <Check size={14} />
                        Aceitar troca
                      </button>
                    )}
                    <button
                      disabled={busy}
                      className="aux-btn aux-quiet"
                      onClick={() => act({ type: "cancel", id: o.id })}
                    >
                      <X size={14} />
                      {sent ? "Cancelar proposta" : "Recusar"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </Section>
  );
}
export function City({ state, act, openCreator, busy }: Props) {
  const [draft, setDraft] = useState("");
  const character = state?.character;
  const players = state?.players || [];
  const others = players.filter((p) => p.id !== character?.id);
  const posts = state?.posts || [];
  async function sendPost() {
    const text = draft.trim();
    if (text && (await act({ type: "post", text }))) setDraft("");
  }
  return (
    <div className="aux-view">
      <header className="aux-city-hero">
        <img src="/art/harbor.webp" alt="" />
        <div>
          <span className="aux-eyebrow">
            <MapPin size={13} />
            Praça do porto
          </span>
          <h2>Porto Âmbar</h2>
        </div>
      </header>
      {!character ? (
        <Gate
          heading="O porto espera por você"
          detail="Crie seu personagem para encontrar os outros jogadores."
          label="Criar personagem"
          onClick={openCreator}
          busy={busy}
        />
      ) : character.location !== "city" ? (
        <Gate
          heading="Atracar em Porto Âmbar"
          detail="Sua aventura fica salva enquanto você visita o porto."
          label="Entrar na cidade"
          onClick={() => {
            void act({ type: "travel", location: "city" });
          }}
          busy={busy}
        />
      ) : (
        <div className="aux-city-grid">
          <div className="aux-stack">
            <Section title="Mural da cidade" icon={<MessageSquare />}>
              <form
                className="aux-compose"
                onSubmit={(e) => sendForm(e, sendPost)}
              >
                <label htmlFor="aux-post">Compartilhe um relato</label>
                <textarea
                  id="aux-post"
                  maxLength={500}
                  rows={3}
                  placeholder="O que você descobriu na estrada?"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <div className="aux-form-foot">
                  <span>{draft.length}/500</span>
                  <button
                    className="aux-btn aux-primary"
                    disabled={busy || !draft.trim()}
                  >
                    <Feather size={15} />
                    Publicar
                  </button>
                </div>
              </form>
              {posts.length ? (
                <div className="aux-feed">
                  {posts.map((p) => (
                    <article key={p.id}>
                      <div className="aux-feed-meta">
                        <strong>{p.name}</strong>
                        <time>{stamp(p.createdAt)}</time>
                      </div>
                      <p>{p.text}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="aux-empty">
                  O mural está em branco. Você pode deixar o primeiro relato.
                </p>
              )}
            </Section>
          </div>
          <div className="aux-stack">
            <Section title="Viajantes na praça" icon={<Users />}>
              <div className="aux-roster">
                {(players.some((p) => p.id === character.id)
                  ? players
                  : [character, ...players]
                ).map((p) => (
                  <div className="aux-person" key={p.id}>
                    <CityPortrait player={p} isMe={p.id === character.id} />
                    <div>
                      <strong>
                        {p.name}
                        {p.id === character.id && <small>você</small>}
                      </strong>
                      <span>{p.affinity}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Section>
            <TradePanel
              character={character}
              others={others}
              offers={state?.offers || []}
              act={act}
              busy={busy}
            />
          </div>
        </div>
      )}
    </div>
  );
}
export function Journal({ state, openCreator, busy }: Props) {
  const character = state?.character;
  const entries = state?.journal || [];
  return (
    <div className="aux-view">
      <p className="aux-description">
        As escolhas e rolagens da sua aventura ficam registradas aqui. Só você
        pode ler este diário.
      </p>
      {!character ? (
        <Gate
          heading="Uma história por escrever"
          detail="Seu primeiro registro aparece quando você cria um personagem e começa a jogar."
          label="Criar personagem"
          onClick={openCreator}
          busy={busy}
        />
      ) : entries.length === 0 ? (
        <Section title="Seus registros" icon={<BookMarked />}>
          <p className="aux-empty">
            As próximas ações da sua aventura serão registradas aqui.
          </p>
        </Section>
      ) : (
        <div className="aux-timeline">
          {entries.map((entry) => (
            <article key={entry.id} className="aux-entry">
              <span className="aux-entry-point" aria-hidden="true" />
              <header>
                <div>
                  <time>{stamp(entry.createdAt)}</time>
                  <h3>{entry.title}</h3>
                </div>
                <BookOpen size={19} />
              </header>
              {entry.action && (
                <p className="aux-entry-action">
                  <Feather size={14} />
                  {entry.action}
                </p>
              )}
              <p className="aux-entry-text">{entry.text}</p>
              {entry.roll && (
                <div className="aux-roll">
                  <Dices size={16} />
                  <span>
                    {entry.roll.attribute} · {entry.roll.die}{" "}
                    {entry.roll.bonus < 0 ? "−" : "+"}{" "}
                    {Math.abs(entry.roll.bonus)} = <b>{entry.roll.total}</b> ·
                    CD {entry.roll.dc}
                  </span>
                  <strong>{entry.roll.success ? "Sucesso" : "Falha"}</strong>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
const affinities = [
  {
    name: "Reforço",
    icon: Shield,
    text: "Fortaleça o corpo ou um objeto que você toca.",
  },
  {
    name: "Emissão",
    icon: Crosshair,
    text: "Projete sua aura e alcance o que está distante.",
  },
  {
    name: "Transmutação",
    icon: Waves,
    text: "Dê à aura uma propriedade, como elasticidade.",
  },
  {
    name: "Materialização",
    icon: Shapes,
    text: "Dê forma física a um objeto de aura.",
  },
  {
    name: "Manipulação",
    icon: Hand,
    text: "Conduza o movimento de algo ligado à sua aura.",
  },
  {
    name: "Especialização",
    icon: Orbit,
    text: "Explore um efeito singular para a sua técnica.",
  },
];
const moves = [
  [
    "Farmar aura · Vontade",
    "Espere o vento bater no casaco para fazer uma entrada memorável.",
  ],
  [
    "Mandar um mogging · Corpo",
    "Desafie a tripulação para uma disputa amistosa de poses.",
  ],
  [
    "Dar um lock in · Agilidade",
    "Esqueça o ruído do cais e acerte o instante de agir.",
  ],
  [
    "Ler o chat · Percepção",
    "Escute os cochichos dos estivadores em busca de pistas.",
  ],
  [
    "Meter o lore drop · Percepção",
    "Surpreenda alguém com uma história antiga do porto.",
  ],
];
export function Guide({ state }: Props) {
  return (
    <div className="aux-view">
      <div className="aux-guide-grid">
        <Section title="Ações e rolagens" icon={<Dices />}>
          <div className="aux-rule">
            <p>
              Escolha uma ação no quadro da aventura.{" "}
              {state?.ai
                ? "Com o mestre de IA ativo, você também pode escrever uma ação livre."
                : "Quando o mestre de IA está ativo, o campo de ação livre também fica disponível."}{" "}
              O jogo usa o atributo associado à ação para resolver o teste.
            </p>
            <div className="aux-formula">
              <Dices size={20} />
              <strong>d20 + atributo</strong>
              <span>contra a dificuldade (CD)</span>
            </div>
            <p>
              Um total igual ou superior à CD é um sucesso. A CD começa em 10
              nos capítulos 1 e 2, sobe para 12 nos capítulos 3 a 5 e chega a 14
              nos capítulos 6 e 7. Se faltar até 2 para alcançar a CD, você
              avança e perde 1 de Vida. Uma falha maior custa 2 de Vida.
            </p>
          </div>
        </Section>
        <Section title="Atributos" icon={<Eye />}>
          <dl className="aux-defs">
            <div>
              <dt>Corpo</dt>
              <dd>Força, resistência e esforço físico.</dd>
            </div>
            <div>
              <dt>Agilidade</dt>
              <dd>Reflexo, equilíbrio e destreza.</dd>
            </div>
            <div>
              <dt>Percepção</dt>
              <dd>Pistas, detalhes e leitura do ambiente.</dd>
            </div>
            <div>
              <dt>Vontade</dt>
              <dd>Foco, determinação e controle da aura.</dd>
            </div>
          </dl>
        </Section>
        <Section
          title="Afinidades de aura"
          icon={<Sparkles />}
          className="aux-full"
        >
          <p className="aux-guideline">
            Sua afinidade define os atributos iniciais, o item que você traz e o
            efeito narrativo da técnica. A ação de técnica custa 1 de Aura.
          </p>
          <div className="aux-affinities">
            {affinities.map(({ name, icon: Icon, text }) => (
              <div key={name}>
                <Icon size={20} />
                <section>
                  <h4>{name}</h4>
                  <p>{text}</p>
                </section>
              </div>
            ))}
          </div>
        </Section>
        <Section title="Ações especiais" icon={<Zap />}>
          <p className="aux-guideline">
            As cinco manobras custam zero de Aura e usam o mesmo teste de d20.
          </p>
          <dl className="aux-defs">
            {moves.map(([name, detail]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section title="Jogar com amigos" icon={<Landmark />}>
          <div className="aux-rule">
            <p>
              <MapPin size={16} />
              Na praça de Porto Âmbar, veja quem está na cidade e publique um
              relato no mural. Seu diário é pessoal.
            </p>
            <p>
              <Package size={16} />
              Para negociar, selecione um viajante, escolha um item que você
              oferece e outro que deseja receber. A troca acontece quando o
              destinatário aceita a proposta.
            </p>
            <p>
              <Compass size={16} />A chegada à cidade recupera sua Vida e sua
              Aura. Ao voltar à aventura, você continua a história do ponto onde
              parou.
            </p>
          </div>
        </Section>
        <Section
          title="Vida, Aura e progressão"
          icon={<Shield />}
          className="aux-full"
        >
          <div className="aux-rule">
            <p>
              Você começa com 10 de Vida e 6 de Aura. Cada turno rende 3 XP, com
              mais 1 XP por sucesso e 4 XP ao encerrar o caso. Com um total de
              pelo menos CD + 4, você pode encontrar um item. Chegar a zero de
              Vida leva você para a enfermaria da praça com a pista salva. A
              cada 12 XP, você ganha um nível, com +2 de Vida máxima e +1 de
              Aura máxima.
            </p>
          </div>
        </Section>
      </div>
    </div>
  );
}
