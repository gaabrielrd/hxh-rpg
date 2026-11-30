import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch } from "./firebase";
import "./studio.css";

type Job = {
  jobId?: string;
  status?: "queued" | "running" | "ready" | "failed";
  url?: string;
  error?: string;
};

export default function AvatarStudio({
  onSave,
}: {
  onSave: (url: string) => void;
}) {
  const [description, setDescription] = useState("");
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [jobId, setJobId] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [needsCheck, setNeedsCheck] = useState(false);
  const pending = useRef<{ description: string; id: string } | null>(null);
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = Date.now() + 240000;
    let currentId = jobId;
    setChecking(true);
    setNeedsCheck(false);

    async function check() {
      try {
        const url =
          "/api/portrait?status=1" +
          (currentId ? "&job=" + encodeURIComponent(currentId) : "");
        const response = await apiFetch(url, { signal: abort.signal });
        const job: Job = await response.json();
        if (abort.signal.aborted) return;
        if (!response.ok)
          throw new Error(job.error || "Não foi possível consultar o ateliê.");
        if (job.status === "queued" || job.status === "running") {
          currentId = job.jobId || currentId;
          setNotice(
            job.status === "queued"
              ? "Seu retrato está na fila."
              : "Ilustrando seu personagem…",
          );
          if (Date.now() < deadline) {
            timer = setTimeout(() => void check(), 2500);
          } else {
            setChecking(false);
            setNeedsCheck(true);
            setNotice(
              "O ateliê ainda está trabalhando. Você pode consultar o pedido novamente.",
            );
          }
          return;
        }
        setChecking(false);
        if (job.status === "ready" && job.url) {
          onSaveRef.current(job.url);
          setNotice("Seu retrato está na ficha.");
        } else if (job.status === "failed") {
          setNotice(
            job.error ||
              "O ateliê não conseguiu concluir o retrato. Você pode tentar novamente.",
          );
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        setChecking(false);
        setNeedsCheck(true);
        setNotice(
          error instanceof Error
            ? error.message
            : "O ateliê está indisponível.",
        );
      }
    }
    void check();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [open, jobId, refresh]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = description.trim();
    if (submitting || checking || text.length < 8) return;
    if (!pending.current || pending.current.description !== text)
      pending.current = { description: text, id: crypto.randomUUID() };
    setSubmitting(true);
    setNotice("");
    try {
      const response = await apiFetch("/api/portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: text,
          requestId: pending.current.id,
        }),
      });
      const job: Job = await response.json();
      if (!response.ok) {
        if (response.status < 500) pending.current = null;
        if (response.status === 409) {
          setJobId("");
          setRefresh((value) => value + 1);
        }
        throw new Error(
          job.error || "O ateliê não conseguiu iniciar o retrato.",
        );
      }
      if (!job.jobId)
        throw new Error(
          "O pedido foi enviado. Consulte o ateliê para conferir seu retrato.",
        );
      pending.current = null;
      setJobId(job.jobId);
      setRefresh((value) => value + 1);
      setNotice("Seu retrato está na fila.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "O ateliê está indisponível.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || checking || needsCheck;
  return (
    <details
      className="avatar-studio"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Ilustrar meu personagem com IA</summary>
      <form onSubmit={generate} aria-busy={submitting || checking}>
        <label htmlFor="appearance-prompt">Aparência do personagem</label>
        <textarea
          id="appearance-prompt"
          rows={3}
          value={description}
          minLength={8}
          maxLength={420}
          placeholder="Cabelo crespo, sobretudo verde e um brinco em forma de bússola…"
          disabled={busy}
          onChange={(event) => setDescription(event.target.value)}
          required
        />
        <p>
          A descrição será enviada à OpenAI. Cada pedido usa créditos da API da
          campanha. Você pode fazer até três tentativas por dia.
        </p>
        <button type="submit" disabled={busy || description.trim().length < 8}>
          {submitting ? "Enviando pedido…" : "Gerar meu retrato"}
        </button>
        {needsCheck && (
          <button
            type="button"
            onClick={() => setRefresh((value) => value + 1)}
          >
            Consultar o pedido
          </button>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
    </details>
  );
}
