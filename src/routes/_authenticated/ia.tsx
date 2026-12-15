import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Loader2,
  HeartHandshake,
  Stethoscope,
  Wind,
  X,
  ShieldAlert,
  Phone,
  Paperclip,
  Image as ImageIcon,
  FileAudio,
  FileVideo,
  Mic,
  StopCircle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { aiChat, transcribeVoice } from "@/lib/aiChat.functions";
import { withPendingDatabaseTypes } from "@/lib/pending-database-types";
import { enqueueMe, cancelMyQueue } from "@/lib/queue.functions";
import { loadPrefs, aiHistoryKey, clearAiHistory, type PrivacyPrefs } from "@/lib/privacyPrefs";
import { assessRisk, FALLBACK_REPLY, type RiskLevel } from "@/lib/aiSafety";
import { EllaVoiceMode } from "@/components/EllaVoiceMode";
import { ellaAvatarClassName, ellaAvatarUrl } from "@/assets/ella-avatar";
import { GentleClosing } from "@/components/GentleClosing";

export const Route = createFileRoute("/_authenticated/ia")({
  head: () => ({
    meta: [
      { title: "Ella Ribeiro — Assistente de apoio emocional" },
      {
        name: "description",
        content: "Converse com uma IA acolhedora e, quando quiser, com um voluntário humano.",
      },
      { property: "og:title", content: "Ella Ribeiro" },
      {
        property: "og:description",
        content: "Acolhimento emocional híbrido: IA + voluntários treinados.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

type M = { role: "user" | "assistant"; content: string };
type PendingMedia = { file: File; kind: "image" | "audio" | "video" };
const GREETING: M = {
  role: "assistant",
  content:
    "Oi! Meu nome é Ella Ribeiro, sou uma inteligência artificial de apoio emocional — não sou psicólogo nem substituo um profissional. Posso te ouvir com atenção, ajudar a organizar o que está passando pela sua cabeça e pensar com você em próximos passos, sem julgamentos. O que está pesando mais para você hoje?",
};

// Do not keep showing an outage message that was saved during a previous
// provider failure after the gateway is healthy again. User messages
// remain in the conversation so they can simply send a new message.
function isStaleTechnicalReply(message: M): boolean {
  if (message.role !== "assistant") return false;
  const content = message.content.trim();
  return (
    content === FALLBACK_REPLY ||
    content.startsWith("Não consegui processar sua mensagem agora.") ||
    content.startsWith("Estou com dificuldade técnica para responder agora,")
  );
}

async function toDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result.replace(/^data:[^;]+;/, `data:${file.type.split(";")[0]};`))
        : reject(new Error("Falha ao ler arquivo."));
    reader.onerror = () => reject(new Error("Falha ao ler arquivo."));
    reader.readAsDataURL(file);
  });
}
async function extractVideoFrames(file: File): Promise<string[]> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Não foi possível abrir o vídeo."));
    });
    if (!Number.isFinite(video.duration) || video.duration > 30)
      throw new Error("O vídeo deve ter até 30 segundos.");
    const times = [
      ...new Set([0, Math.min(1, video.duration / 2), Math.max(0, video.duration - 0.2)]),
    ];
    const frames: string[] = [];
    for (const time of times) {
      video.currentTime = time;
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(new Error("Falha ao processar o vídeo."));
      });
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL("image/jpeg", 0.72));
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Page() {
  const send = useServerFn(aiChat);
  const transcribe = useServerFn(transcribeVoice);
  const [transcribing, setTranscribing] = useState(false);
  const enqueue = useServerFn(enqueueMe);
  const cancelQueue = useServerFn(cancelMyQueue);
  const [prefs, setPrefs] = useState<PrivacyPrefs | null>(null);
  const [msgs, setMsgs] = useState<M[]>([GREETING]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [risk, setRisk] = useState<RiskLevel>("none");
  const [offerHuman, setOfferHuman] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [queueId, setQueueId] = useState<string | null>(null);
  const [queuePosition, setQueuePosition] = useState<number | null>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [handoffError, setHandoffError] = useState("");
  const [handoffPreview, setHandoffPreview] = useState<string | null>(null);
  const [handoffUrgency, setHandoffUrgency] = useState<"low" | "medium" | "high">("low");
  const end = useRef<HTMLDivElement>(null);
  const chatScroll = useRef<HTMLDivElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [mediaError, setMediaError] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endedNotice, setEndedNotice] = useState(false);
  const [chatError, setChatError] = useState("");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        recorderRef.current.ondataavailable = null;
        if (recorderRef.current.state !== "inactive") recorderRef.current.stop();
      }
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      void supabase.rpc("my_queue_position").then(({ data: rows }) => {
        const row = rows?.[0];
        if (alive && row?.in_queue && row.queue_id) {
          setQueueId(row.queue_id);
          setQueuePosition(row.queue_position ?? null);
          setOfferHuman(true);
        }
      });
      // Consentimento/histórico são da conta atual, nunca herdados de outra.
      const p = loadPrefs(uid);
      setPrefs(p);
      if (p.keepAiHistory && uid) {
        try {
          const stored = JSON.parse(localStorage.getItem(aiHistoryKey(uid)) || "null") as {
            at: number;
            msgs: M[];
          } | null;
          const maxAge = (p.retentionDays || 0) * 86400000;
          if (stored && maxAge && Date.now() - stored.at < maxAge) {
            const cleaned = Array.isArray(stored.msgs)
              ? stored.msgs.filter((message) => !isStaleTechnicalReply(message))
              : [];
            setMsgs(cleaned.length ? cleaned : [GREETING]);
            if (cleaned.length !== stored.msgs.length)
              localStorage.setItem(
                aiHistoryKey(uid),
                JSON.stringify({ at: Date.now(), msgs: cleaned }),
              );
          } else clearAiHistory(uid);
        } catch {
          /* ignore */
        }
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!queueId) return;
    let active = true;
    const channel = supabase
      .channel(`ai-handoff-${queueId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "queue", filter: `id=eq.${queueId}` },
        async (payload) => {
          const row = payload.new as { status: string; conversation_id: string | null };
          if (row.status === "matched" && row.conversation_id) {
            const { data: conv } = await supabase
              .from("conversations")
              .select("appointment_id")
              .eq("id", row.conversation_id)
              .maybeSingle();
            if (active && conv?.appointment_id)
              window.location.assign(`/consulta/${conv.appointment_id}`);
          } else if ((row.status === "cancelled" || row.status === "expired") && active) {
            setQueueId(null);
            setQueuePosition(null);
          }
        },
      )
      .subscribe();
    const refresh = async () => {
      const { data: current } = await supabase
        .from("queue")
        .select("status, conversation_id")
        .eq("id", queueId)
        .maybeSingle();
      if (!active || !current) return;
      if (current.status === "matched" && current.conversation_id) {
        const { data: conv } = await supabase
          .from("conversations")
          .select("appointment_id")
          .eq("id", current.conversation_id)
          .maybeSingle();
        if (active && conv?.appointment_id)
          window.location.assign(`/consulta/${conv.appointment_id}`);
        return;
      }
      if (current.status === "cancelled" || current.status === "expired") {
        setQueueId(null);
        setQueuePosition(null);
        if (current.status === "expired")
          setHandoffError(
            "Sua espera expirou por inatividade. Você pode pedir encaminhamento de novo.",
          );
        return;
      }
      await withPendingDatabaseTypes(supabase).rpc("touch_my_queue", { _queue_id: queueId });
      const { data } = await supabase.rpc("my_queue_position");
      if (!active) return;
      const row = data?.[0];
      setQueuePosition(row?.in_queue ? (row.queue_position ?? null) : null);
      if (!row?.in_queue) setQueueId(null);
    };
    void refresh();
    const poll = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [queueId]);

  function prepareHandoff() {
    setOfferHuman(true);
    const recent = msgs
      .filter((m) => m.role === "user")
      .slice(-3)
      .map((m) => m.content.trim())
      .filter(Boolean)
      .join(" | ");
    setHandoffPreview(recent.slice(-360) || "Pessoa pediu acolhimento humano.");
    setHandoffUrgency(risk === "urgent" ? "high" : risk === "attention" ? "medium" : "low");
  }
  async function transferToVolunteer() {
    if (queueId || handoffBusy) return;
    if (handoffPreview === null) {
      prepareHandoff();
      return;
    }
    setHandoffBusy(true);
    setHandoffError("");
    try {
      const topic = `Encaminhamento solicitado após conversa com Ella Ribeiro. Contexto compartilhado: ${handoffPreview.trim() || "Pessoa pediu acolhimento humano."}`;
      const result = await enqueue({
        data: {
          topic: topic.slice(0, 500),
          urgency: handoffUrgency,
          preferredLang: navigator.language || "pt-BR",
        },
      });
      setQueueId(result.queueId);
      setHandoffPreview(null);
    } catch (error) {
      setHandoffError(
        error instanceof Error ? error.message : "Não foi possível entrar na fila agora.",
      );
    } finally {
      setHandoffBusy(false);
    }
  }

  async function leaveVolunteerQueue() {
    if (!queueId) return;
    try {
      await cancelQueue({ data: { queueId } });
    } finally {
      setQueueId(null);
      setQueuePosition(null);
    }
  }

  useEffect(() => {
    const container = chatScroll.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    if (prefs?.keepAiHistory && prefs.retentionDays && userId)
      localStorage.setItem(aiHistoryKey(userId), JSON.stringify({ at: Date.now(), msgs }));
  }, [msgs, prefs, userId]);

  function addMediaFiles(files: File[]) {
    for (const file of files) {
      const kind = file.type.startsWith("image/")
        ? "image"
        : file.type.startsWith("audio/")
          ? "audio"
          : file.type.startsWith("video/")
            ? "video"
            : null;
      if (!kind) {
        setMediaError("Envie uma imagem, áudio ou vídeo.");
        continue;
      }
      const limit = kind === "video" ? 25 : 5;
      if (file.size > limit * 1024 * 1024) {
        setMediaError(`O arquivo excede o limite de ${limit} MB.`);
        continue;
      }
      setMedia((current) => (current.length >= 3 ? current : [...current, { file, kind }]));
      setMediaError("");
    }
  }

  function pickMedia(event: ChangeEvent<HTMLInputElement>) {
    addMediaFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  async function toggleAudioRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMediaError(
        "A gravação de áudio não está disponível neste navegador. Você pode anexar um arquivo de áudio.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = (event) => {
        if (event.data.size) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () =>
        setMediaError("Não foi possível gravar o áudio. Tente anexar um arquivo.");
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size) void transcribeAndSend(blob);
        recorderRef.current = null;
      };
      recorder.start();
      recorderRef.current = recorder;
      window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 120000);
      setRecording(true);
      setMediaError("");
    } catch {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      setMediaError("Não foi possível acessar o microfone. Verifique a permissão do navegador.");
    }
  }
  function toggleSpeech(message: string, index: number) {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      setMediaError("A leitura em voz alta não está disponível neste navegador.");
      return;
    }
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "pt-BR";
    utterance.rate = 0.96;
    utterance.pitch = 1.04;
    const voices = window.speechSynthesis.getVoices();
    const portugueseVoice =
      voices.find((voice) => voice.lang.toLowerCase() === "pt-br") ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith("pt"));
    if (portugueseVoice) utterance.voice = portugueseVoice;
    utterance.onend = () => setSpeakingIndex((current) => (current === index ? null : current));
    utterance.onerror = () => setSpeakingIndex((current) => (current === index ? null : current));
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  }

  async function transcribeAndSend(blob: Blob) {
    setTranscribing(true);
    setMediaError("");
    try {
      const dataUrl = await toDataUrl(new File([blob], "voz", { type: blob.type }));
      const r = await transcribe({ data: { dataUrl } });
      if (!r.text) {
        setMediaError("Não consegui ouvir nada no áudio. Tente gravar de novo.");
        return;
      }
      setText((current) => [current.trim(), r.text].filter(Boolean).join(" "));
      setMediaError("Transcrição pronta no campo abaixo. Revise antes de enviar.");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "Falha ao transcrever o áudio.");
    } finally {
      setTranscribing(false);
    }
  }

  async function submit(override?: string) {
    const t = (override ?? text).trim();
    if ((!t && !media.length) || busy) return;
    const selected = override ? [] : media;
    const labels = selected.map((item) => `[Anexo: ${item.file.name}]`).join(" ");
    const next = [
      ...msgs,
      { role: "user" as const, content: [t, labels].filter(Boolean).join("\n") },
    ];
    const localRisk = assessRisk(
      next
        .filter((message) => message.role === "user")
        .map((message) => message.content)
        .join("\n"),
      0,
    );
    if (localRisk.level !== "none")
      setRisk((current) => (current === "urgent" ? current : localRisk.level));
    if (localRisk.offerHuman) setOfferHuman(true);
    setMsgs(next);
    setChatError("");
    setEndedNotice(false);
    if (!override) setText("");
    if (!override) setMedia([]);
    setBusy(true);
    try {
      const attachments: {
        kind: "image" | "audio" | "video-frame";
        mimeType: string;
        name: string;
        dataUrl: string;
      }[] = [];
      for (const item of selected) {
        if (item.kind === "video") {
          const frames = await extractVideoFrames(item.file);
          frames.forEach((dataUrl) =>
            attachments.push({
              kind: "video-frame",
              mimeType: "image/jpeg",
              name: item.file.name,
              dataUrl,
            }),
          );
        } else {
          attachments.push({
            kind: item.kind,
            mimeType: item.file.type,
            name: item.file.name,
            dataUrl: await toDataUrl(item.file),
          });
        }
      }
      if (attachments.length > 5)
        throw new Error("Envie no máximo cinco imagens ou quadros de vídeo por mensagem.");
      const r = await send({
        data: {
          consent: prefs?.aiConsent === true,
          rememberContext: prefs?.rememberAiContext === true,
          retentionDays: prefs?.retentionDays ?? 0,
          // Janela recente: histórico longo não quebra o limite do servidor (32).
          messages: next.slice(1).slice(-32),
          attachments,
        },
      });
      setMsgs([...next, { role: "assistant", content: r.reply }]);
      setDegraded(r.degraded);
      if (r.risk.level !== "none") setRisk((cur) => (cur === "urgent" ? cur : r.risk.level));
      if (r.risk.offerHuman) setOfferHuman(true);
    } catch {
      // Erro técnico não entra como resposta da Ella nem no histórico salvo.
      setChatError(
        "Não consegui responder agora. Sua mensagem ficou na conversa — tente enviar de novo ou fale com um voluntário.",
      );
      setDegraded(true);
      setOfferHuman(true);
      setRisk((current) =>
        current === "urgent" ? current : localRisk.level !== "none" ? localRisk.level : "attention",
      );
    } finally {
      setBusy(false);
    }
  }
  function endSession() {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    setConfirmEnd(false);
    setEndedNotice(true);
    setText("");
    setMsgs([GREETING]);
    setRisk("none");
    setOfferHuman(false);
    setMedia([]);
    setChatError("");
    clearAiHistory(userId);
  }

  if (!prefs)
    return (
      <div className="reading-column p-6 text-sm text-muted-foreground" role="status">
        Carregando suas preferências…
      </div>
    );

  if (!prefs.aiConsent)
    return (
      <div className="reading-column space-y-4 p-6">
        <img
          src={ellaAvatarUrl}
          alt="Ella Ribeiro"
          className={`h-16 w-16 ${ellaAvatarClassName}`}
        />
        <h1 className="text-2xl font-semibold text-foreground">Antes de conversar com a Ella</h1>
        <p className="text-muted-foreground">
          A Ella Ribeiro é uma inteligência artificial. Suas mensagens e anexos são processados para
          gerar as respostas, e áudios podem ser transcritos para texto. A leitura em voz alta usa a
          voz do seu navegador. Ela não diagnostica, não prescreve e não substitui ajuda
          profissional ou de emergência.
        </p>
        <Button asChild>
          <Link to="/minha-privacidade">Revisar e dar consentimento</Link>
        </Button>
        <p className="text-sm">
          Prefere uma pessoa?{" "}
          <Link to="/conversar" className="text-primary underline">
            Falar com um voluntário
          </Link>
        </p>
      </div>
    );

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl min-w-0 flex-col gap-3 overflow-hidden p-3 sm:p-5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
          <ModeCard icon={HeartHandshake} image={ellaAvatarUrl} label="Ella Ribeiro" active />
          <ModeCard icon={HeartHandshake} label="Voluntário" to="/conversar" />
          <ModeCard icon={Stethoscope} label="Profissional" to="/apoio" />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          onClick={() => setVoiceOpen(true)}
          disabled={!prefs?.aiConsent}
          title="Conversar com Ella por voz"
        >
          <Mic className="mr-1 h-4 w-4" /> <span className="hidden sm:inline">Voz</span>
        </Button>
      </div>
      <p className="shrink-0 break-words rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        A Ella Ribeiro é uma{" "}
        <strong>
          inteligência artificial de apoio emocional — não é psicólogo, não possui registro
          profissional e não realiza psicoterapia
        </strong>
        . Usa princípios de comunicação inspirados na Psicanálise, TCC e Terapia Cognitiva Analítica
        para ajudar você a refletir. Não faz diagnóstico nem substitui atendimento profissional.{" "}
        {prefs?.keepAiHistory
          ? "Histórico salvo só neste aparelho."
          : "Sessão temporária: nada é guardado; ao sair desta tela, a conversa some."}{" "}
        A seção de apoio apresenta serviços e redes públicas; não significa que haja psicólogos
        atendendo dentro do app.
      </p>

      {offerHuman && !queueId && (
        <div className="min-w-0 shrink-0 break-words rounded-xl border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm font-medium text-foreground">
            Acho que conversar com uma pessoa pode ajudar neste momento.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Posso avisar os voluntários e colocar você na fila. Você revisa e pode editar o breve
            contexto antes de compartilhar.
          </p>
          {handoffPreview !== null && (
            <div className="mt-3 space-y-2">
              <label className="block text-xs font-medium" htmlFor="handoff-preview">
                Revise o contexto que será compartilhado
              </label>
              <textarea
                id="handoff-preview"
                value={handoffPreview}
                maxLength={360}
                onChange={(e) => setHandoffPreview(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-border bg-background p-2 text-sm"
              />
              <label className="block text-xs font-medium" htmlFor="handoff-urgency">
                Urgência
              </label>
              <select
                id="handoff-urgency"
                value={handoffUrgency}
                onChange={(e) => setHandoffUrgency(e.target.value as "low" | "medium" | "high")}
                className="rounded-md border border-border bg-background p-2 text-sm"
              >
                <option value="low">Baixa</option>
                <option value="medium">Média</option>
                <option value="high">Alta</option>
              </select>
            </div>
          )}
          <Button
            className="mt-3"
            size="sm"
            onClick={() => void transferToVolunteer()}
            disabled={handoffBusy}
          >
            {handoffBusy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <HeartHandshake className="mr-2 h-4 w-4" />
            )}
            {handoffBusy
              ? "Encaminhando..."
              : handoffPreview === null
                ? "Revisar e conversar com um voluntário"
                : "Confirmar encaminhamento"}
          </Button>
          {handoffError && (
            <p className="mt-2 text-xs text-destructive" role="alert">
              {handoffError}
            </p>
          )}
        </div>
      )}
      {queueId && (
        <div
          className="min-w-0 shrink-0 break-words rounded-xl border border-primary/30 bg-primary/5 p-4"
          role="status"
          aria-live="polite"
        >
          <p className="flex items-center gap-2 text-sm font-semibold">
            <HeartHandshake className="h-4 w-4" /> Você está sendo encaminhado(a) para um
            voluntário.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {queuePosition
              ? `Sua posição na fila é ${queuePosition}.`
              : "Os voluntários foram avisados. Assim que alguém aceitar, a conversa será aberta automaticamente."}
          </p>
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            onClick={() => void leaveVolunteerQueue()}
          >
            Cancelar encaminhamento
          </Button>
        </div>
      )}

      <AnimatePresence>
        {(risk !== "none" || offerHuman) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className={`min-w-0 shrink-0 break-words rounded-lg border p-3 text-sm ${risk === "urgent" ? "border-destructive bg-destructive/10" : "border-primary/40 bg-primary/5"}`}
          >
            <p className="flex items-center gap-2 font-medium">
              <ShieldAlert className="h-4 w-4" />
              {risk === "urgent"
                ? "Sua segurança vem primeiro. Não fique sozinho(a) agora."
                : "Uma pessoa pode te acompanhar melhor agora."}
            </p>
            <p className="mt-2 text-sm">
              Se você pensa em agir agora, já começou a se machucar ou tomou alguma substância,
              ligue para o SAMU 192 imediatamente. Se houver perigo imediato ou violência, ligue
              190. O CVV 188 oferece apoio emocional gratuito, 24 horas. Peça também a alguém de
              confiança para ficar com você presencialmente.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" asChild>
                <Link to="/conversar">Falar com voluntário (prioritário)</Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href="tel:188">
                  <Phone className="mr-1 h-4 w-4" />
                  CVV 188
                </a>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href="tel:192">SAMU 192</a>
              </Button>
              {risk === "urgent" && (
                <Button size="sm" variant="outline" asChild>
                  <a href="tel:190">Polícia 190</a>
                </Button>
              )}
            </div>
            {degraded && (
              <p className="mt-2 text-xs text-muted-foreground">
                A IA está instável no momento, por isso recomendamos o apoio humano.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        ref={chatScroll}
        className="min-h-0 min-w-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto rounded-xl border bg-card p-3 sm:p-5"
        aria-live="polite"
      >
        {msgs.map((m, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex items-end gap-1 ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`min-w-0 max-w-[88%] break-words whitespace-pre-wrap [overflow-wrap:anywhere] rounded-xl px-3 py-2.5 text-sm leading-relaxed sm:max-w-[78%] sm:px-4 ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            >
              {m.content}
            </div>
            {m.role === "assistant" && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-9 w-9 shrink-0"
                onClick={() => toggleSpeech(m.content, i)}
                aria-label={speakingIndex === i ? "Parar áudio da Ella" : "Ouvir resposta da Ella"}
                title={speakingIndex === i ? "Parar áudio" : "Ouvir resposta"}
              >
                {speakingIndex === i ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </Button>
            )}
          </motion.div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Ella Ribeiro está preparando uma resposta…
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" asChild>
          <Link to="/respirar">
            <Wind className="mr-1 h-4 w-4" />
            Respirar um pouco
          </Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/diario">Escrever no diário</Link>
        </Button>
        <Button size="sm" variant={confirmEnd ? "destructive" : "ghost"} onClick={endSession}>
          <X className="mr-1 h-4 w-4" />
          {confirmEnd ? "Confirmar encerramento" : "Encerrar conversa"}
        </Button>
        {confirmEnd && (
          <Button size="sm" variant="outline" onClick={() => setConfirmEnd(false)}>
            Continuar conversando
          </Button>
        )}
      </div>
      {confirmEnd && (
        <p className="text-xs text-muted-foreground" role="status">
          Encerrar apaga esta conversa da tela{userId ? " e o histórico salvo deste aparelho" : ""}.
          Toque em “Confirmar encerramento” para continuar ou em “Continuar conversando” para ficar.
        </p>
      )}
      {endedNotice && <GentleClosing userId={userId} />}
      {chatError && (
        <p className="text-sm text-destructive" role="alert">
          {chatError}
        </p>
      )}
      {mediaError && (
        <p className="text-xs text-destructive" role="alert">
          {mediaError}
        </p>
      )}
      {media.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Anexos selecionados">
          {media.map((item, index) => {
            const MediaIcon =
              item.kind === "image" ? ImageIcon : item.kind === "audio" ? FileAudio : FileVideo;
            return (
              <div
                key={`${item.file.name}-${index}`}
                className="flex min-w-0 max-w-full items-center gap-2 rounded-lg border bg-card px-2 py-1 text-xs"
              >
                <MediaIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="max-w-32 truncate">{item.file.name}</span>
                <button
                  type="button"
                  aria-label={`Remover ${item.file.name}`}
                  onClick={() => setMedia((current) => current.filter((_, i) => i !== index))}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <form
        noValidate
        className="flex min-w-0 items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          ref={mediaInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,audio/*,video/*"
          multiple
          className="hidden"
          onChange={pickMedia}
        />
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-11 w-11 shrink-0"
          disabled={busy || media.length >= 3 || recording}
          onClick={() => mediaInput.current?.click()}
          aria-label="Anexar foto ou arquivo de áudio"
        >
          <Paperclip className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant={recording ? "destructive" : "outline"}
          className="h-11 w-11 shrink-0"
          disabled={busy || transcribing}
          onClick={() => void toggleAudioRecording()}
          aria-label={recording ? "Parar gravação de áudio" : "Gravar mensagem de voz para Ella"}
          title="Grave sua mensagem e envie para Ella transcrever"
        >
          {transcribing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : recording ? (
            <StopCircle className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </Button>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder={
            recording
              ? "Gravando… toque no quadrado para enviar"
              : transcribing
                ? "Transcrevendo seu áudio…"
                : "Escreva o que está sentindo…"
          }
          aria-label="Mensagem"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          className="w-0 min-w-0 flex-1 resize-none text-base sm:text-sm"
        />
        <Button
          type="submit"
          size="icon"
          className="h-11 w-11 shrink-0"
          disabled={busy || recording || (!text.trim() && !media.length)}
          aria-label="Enviar"
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
      <EllaVoiceMode
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        consent={prefs?.aiConsent === true}
        messages={msgs}
        onTranscript={(message) => setMsgs((current) => [...current, message])}
        onRisk={(level) => {
          setRisk((current) => (current === "urgent" ? current : level));
          setOfferHuman(true);
        }}
        onRequestHuman={() => void transferToVolunteer()}
      />
    </div>
  );
}

function ModeCard({
  icon: Icon,
  image,
  label,
  active,
  to,
}: {
  icon: typeof HeartHandshake;
  image?: string;
  label: string;
  active?: boolean;
  to?: "/conversar" | "/apoio";
}) {
  const cls = `flex min-w-0 flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs font-medium transition ${active ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`;
  return to ? (
    <Link to={to} className={cls}>
      <Icon className="h-5 w-5" />
      {label}
    </Link>
  ) : (
    <div className={cls} aria-current="page">
      {image ? (
        <img src={image} alt="" className={`size-8 shrink-0 ${ellaAvatarClassName}`} />
      ) : (
        <Icon className="h-5 w-5" />
      )}
      {label}
    </div>
  );
}
