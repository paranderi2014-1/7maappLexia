import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Bot,
  Mic,
  MicOff,
  Volume2,
  FileAudio,
  RefreshCw,
  CheckSquare,
  Square,
  Shield,
} from "lucide-react";
import { SourceCitations } from "../components/SourceCitations";
import type { GroundedSource } from "../types/legal";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  sources?: GroundedSource[];
  verifiedAt?: string;
}

const SUB_AGENTS = [
  { id: "investigacion_normativa", label: "1. Investigación Normativa", desc: "BACN · Gaceta Oficial · Leyes N°" },
  { id: "jurisprudencia", label: "2. Jurisprudencia CSJ", desc: "pj.gov.py · Acuerdos y Sentencias" },
  { id: "redaccion", label: "3. Redacción Jurídica", desc: "Escritos, contratos y cláusulas PY" },
  { id: "plazos_calculos", label: "4. Plazos y Cálculos", desc: "CPC/CPP/CPT · Cargo 09:00 hs · Gs." },
  { id: "revision_riesgos", label: "5. Revisión y Riesgos", desc: "Nulidades, DNIT y Ley 6534/2020" },
  { id: "gestion_expediente", label: "6. Gestión y Expediente", desc: "Pasos procesales y juzgados" },
];

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const AsistenteView: React.FC = () => {
  const [subTab, setSubTab] = useState<"chat" | "agentes" | "voz" | "transcripcion">("chat");
  const [error, setError] = useState<string | null>(null);

  // Chatbot state
  const [chatRole, setChatRole] = useState("Main Agent Jurídico Paraguayo");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Bienvenido a LexIAParaguay. Cada respuesta verifica las normas vigentes en bacn.gov.py, pj.gov.py, Gaceta Oficial y CSJ, citando Ley N°, artículo e inciso bajo política de cero retención (Ley 6534/2020). ¿Qué consulta jurídica deseas analizar?",
    },
  ]);

  // Multi-agent state
  const [agentPrompt, setAgentPrompt] = useState(
    "Analiza la rescisión anticipada de un contrato de locación comercial en Asunción por falta de pago de 2 meses, plazos de desalojo y validez de notificaciones por firma electrónica Ley 6822/2021."
  );
  const [selectedAgents, setSelectedAgents] = useState<string[]>(SUB_AGENTS.map((a) => a.id));
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [agentsResult, setAgentsResult] = useState<{
    mainSynthesis: string;
    subAgents: Array<{ id: string; nombre: string; output: string; sources: GroundedSource[] }>;
    sources: GroundedSource[];
    verifiedAt?: string;
  } | null>(null);

  // Live Voice API state (gemini-4-live)
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Desconectado");
  const [voiceLog, setVoiceLog] = useState<Array<{ speaker: string; text: string }>>([]);
  const voiceWsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  // Live & File Transcription state (gemini-3.5-transcribe-live & gemini-3.5-transcribe)
  const [liveTransActive, setLiveTransActive] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const transWsRef = useRef<WebSocket | null>(null);
  const transCtxRef = useRef<AudioContext | null>(null);
  const transStreamRef = useRef<MediaStream | null>(null);
  const [fileTranscript, setFileTranscript] = useState("");
  const [fileTransLoading, setFileTransLoading] = useState(false);

  useEffect(() => {
    return () => {
      stopVoiceSession();
      stopLiveTranscribe();
    };
  }, []);

  const handleSendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const nextHistory: ChatMessage[] = [...messages, { role: "user", text: chatInput.trim() }];
    setMessages(nextHistory);
    setChatInput("");
    setChatLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          agentRole: chatRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en chat jurídico");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.reply,
          sources: data.sources || [],
          verifiedAt: data.verifiedAt,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de red");
    } finally {
      setChatLoading(false);
    }
  };

  const handlePlayTts = async (text: string) => {
    try {
      const res = await fetch("/api/legal/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo reproducir audio");
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error en síntesis de voz");
    }
  };

  const handleRunAgents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentPrompt.trim() || agentsLoading) return;
    setAgentsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: agentPrompt, activeAgents: selectedAgents }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error ejecutando agentes");
      setAgentsResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de red");
    } finally {
      setAgentsLoading(false);
    }
  };

  const playPcm24kChunk = (ctx: AudioContext, base64: string) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
  };

  const startVoiceSession = async () => {
    setError(null);
    setVoiceStatus("Conectando micrófono y Live API...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const inCtx = new AudioContext({ sampleRate: 16000 });
      const outCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inCtx;
      outputCtxRef.current = outCtx;
      nextStartTimeRef.current = outCtx.currentTime;

      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${location.host}/ws/live-voice`);
      voiceWsRef.current = ws;

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.error) {
          setError(msg.error);
          stopVoiceSession();
          return;
        }
        if (msg.ready) {
          setVoiceStatus("En línea — Habla tu consulta jurídica");
          setVoiceActive(true);
        }
        if (msg.audio && outputCtxRef.current) {
          playPcm24kChunk(outputCtxRef.current, msg.audio);
        }
        if (msg.interrupted && outputCtxRef.current) {
          nextStartTimeRef.current = outputCtxRef.current.currentTime;
        }
        if (msg.inputTranscript) {
          setVoiceLog((prev) => [...prev, { speaker: "Abogado", text: msg.inputTranscript }]);
        }
        if (msg.outputTranscript) {
          setVoiceLog((prev) => [...prev, { speaker: "LexIAParaguay", text: msg.outputTranscript }]);
        }
      };

      ws.onopen = () => {
        const source = inCtx.createMediaStreamSource(stream);
        const proc = inCtx.createScriptProcessor(4096, 1, 1);
        source.connect(proc);
        proc.connect(inCtx.destination);
        proc.onaudioprocess = (e) => {
          if (ws.readyState === WebSocket.OPEN) {
            const b64 = pcmFloat32ToBase64(e.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: b64 }));
          }
        };
      };

      ws.onclose = () => {
        setVoiceActive(false);
        setVoiceStatus("Sesión finalizada");
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo acceder al micrófono");
      setVoiceStatus("Error");
    }
  };

  const stopVoiceSession = () => {
    voiceWsRef.current?.close();
    voiceWsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    inputCtxRef.current?.close().catch(() => {});
    outputCtxRef.current?.close().catch(() => {});
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    setVoiceActive(false);
    setVoiceStatus("Desconectado");
  };

  const startLiveTranscribe = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      transStreamRef.current = stream;
      const inCtx = new AudioContext({ sampleRate: 16000 });
      transCtxRef.current = inCtx;

      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${location.host}/ws/live-transcribe`);
      transWsRef.current = ws;

      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.error) {
          setError(msg.error);
          stopLiveTranscribe();
        }
        if (msg.ready) setLiveTransActive(true);
        if (msg.interimTranscript) setInterimTranscript(msg.interimTranscript);
        if (msg.transcript) {
          setLiveTranscript((prev) => (prev ? `${prev} ${msg.transcript}` : msg.transcript));
          setInterimTranscript("");
        }
      };

      ws.onopen = () => {
        const source = inCtx.createMediaStreamSource(stream);
        const proc = inCtx.createScriptProcessor(4096, 1, 1);
        source.connect(proc);
        proc.connect(inCtx.destination);
        proc.onaudioprocess = (e) => {
          if (ws.readyState === WebSocket.OPEN) {
            const b64 = pcmFloat32ToBase64(e.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: b64 }));
          }
        };
      };

      ws.onclose = () => setLiveTransActive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar transcripción en vivo");
    }
  };

  const stopLiveTranscribe = () => {
    transWsRef.current?.close();
    transWsRef.current = null;
    transStreamRef.current?.getTracks().forEach((t) => t.stop());
    transStreamRef.current = null;
    transCtxRef.current?.close().catch(() => {});
    transCtxRef.current = null;
    setLiveTransActive(false);
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileTransLoading(true);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);

      const res = await fetch("/api/legal/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType: file.type || "audio/mp3" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error transcribiendo archivo");
      setFileTranscript(data.transcript);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de transcripción");
    } finally {
      setFileTransLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Asistente IA Jurídico · Main Agent + 6 Sub-Agentes y Voz
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Playbook Paraguayo estricto · Cita Ley N°, artículo e inciso · Cero retención (store=false)
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {[
            ["chat", "Chat Playbook"],
            ["agentes", "Main Agent + 6 Sub-Agentes"],
            ["voz", "Voz en Tiempo Real"],
            ["transcripcion", "Transcripción Audiencias"],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSubTab(k as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === k
                  ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                  : "text-zinc-600 dark:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto lex-scroll p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {subTab === "chat" && (
          <div className="max-w-5xl mx-auto h-full flex flex-col border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 overflow-hidden min-h-[480px]">
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-950">
              <div className="flex items-center gap-2 text-xs">
                <Bot className="w-4 h-4 text-red-700 dark:text-red-400" />
                <span className="font-semibold">Rol Activo:</span>
                <select
                  value={chatRole}
                  onChange={(e) => setChatRole(e.target.value)}
                  className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs"
                >
                  <option value="Main Agent Jurídico Paraguayo">Main Agent Jurídico Paraguayo</option>
                  {SUB_AGENTS.map((a) => (
                    <option key={a.id} value={a.label}>{a.label}</option>
                  ))}
                </select>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                <Shield className="w-3.5 h-3.5" /> Cero retención · Ley 6534/2020
              </span>
            </div>

            <div className="flex-1 overflow-y-auto lex-scroll p-5 space-y-4 max-h-[420px]">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-3xl rounded-xl p-4 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "bg-red-700 text-white"
                        : "bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{m.text}</div>
                    {m.role === "assistant" && (
                      <div className="mt-2 flex items-center justify-end">
                        <button
                          onClick={() => handlePlayTts(m.text)}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-700"
                        >
                          <Volume2 className="w-3.5 h-3.5" /> Escuchar resumen
                        </button>
                      </div>
                    )}
                    {m.sources && m.sources.length > 0 && (
                      <SourceCitations sources={m.sources} verifiedAt={m.verifiedAt} />
                    )}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="text-xs text-zinc-500 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-red-700" />
                  Consultando fuentes oficiales paraguayas en tiempo real...
                </div>
              )}
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 bg-zinc-50 dark:bg-zinc-950"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Consulta un artículo, redacta un petitorio o verifica un criterio CSJ..."
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                <Send className="w-4 h-4" /> Enviar
              </button>
            </form>
          </div>
        )}

        {subTab === "agentes" && (
          <div className="max-w-6xl mx-auto space-y-5">
            <form
              onSubmit={handleRunAgents}
              className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4"
            >
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                {SUB_AGENTS.map((a) => {
                  const active = selectedAgents.includes(a.id);
                  return (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() =>
                        setSelectedAgents((prev) =>
                          prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                        )
                      }
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? "border-red-700 bg-red-50/50 dark:bg-red-950/20"
                          : "border-zinc-200 dark:border-zinc-800 opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                        <span className="truncate">{a.label}</span>
                        {active ? (
                          <CheckSquare className="w-3.5 h-3.5 text-red-700 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">{a.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-3">
                <textarea
                  rows={3}
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  className="flex-1 min-w-[260px] px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  disabled={agentsLoading || selectedAgents.length === 0}
                  className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white self-end"
                >
                  {agentsLoading ? "Orquestando 6 sub-agentes..." : "Ejecutar Main Agent + Sub-Agentes"}
                </button>
              </div>
            </form>

            {agentsResult && (
              <div className="space-y-4">
                <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                  <h2 className="font-display text-2xl font-semibold text-red-700 dark:text-red-400">
                    Resolución Integral — Main Agent Orquestador
                  </h2>
                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {agentsResult.mainSynthesis}
                  </div>
                  <SourceCitations sources={agentsResult.sources} verifiedAt={agentsResult.verifiedAt} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {agentsResult.subAgents.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2"
                    >
                      <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        {sub.nombre}
                      </h3>
                      <div className="text-xs whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {sub.output}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {subTab === "voz" && (
          <div className="max-w-3xl mx-auto p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h2 className="font-display text-2xl font-semibold">Consulta Jurídica por Voz (Live API)</h2>
                <p className="text-xs text-zinc-500">
                  Audio bidireccional 16kHz / 24kHz en tiempo real con Gemini Live
                </p>
              </div>
              <button
                onClick={voiceActive ? stopVoiceSession : startVoiceSession}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg text-white ${
                  voiceActive ? "bg-zinc-900 hover:bg-zinc-800" : "bg-red-700 hover:bg-red-800"
                }`}
              >
                {voiceActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {voiceActive ? "Finalizar Llamada" : "Iniciar Conversación de Voz"}
              </button>
            </div>

            <div className="text-xs font-mono-tabular text-zinc-600 dark:text-zinc-400">
              Estado de conexión: {voiceStatus}
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto lex-scroll p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              {voiceLog.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-10">
                  Pulsa "Iniciar Conversación de Voz" para dialogar sobre leyes, plazos o estrategias procesales paraguayas.
                </p>
              ) : (
                voiceLog.map((item, i) => (
                  <div key={i} className="text-xs">
                    <span className="font-semibold text-red-700 dark:text-red-400">{item.speaker}: </span>
                    <span className="text-zinc-800 dark:text-zinc-200">{item.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {subTab === "transcripcion" && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Dictado y Audiencia en Vivo</h2>
                <button
                  onClick={liveTransActive ? stopLiveTranscribe : startLiveTranscribe}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg text-white ${
                    liveTransActive ? "bg-zinc-900" : "bg-red-700 hover:bg-red-800"
                  }`}
                >
                  {liveTransActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {liveTransActive ? "Detener Dictado" : "Iniciar Micrófono"}
                </button>
              </div>
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 min-h-[260px] text-xs leading-relaxed whitespace-pre-wrap">
                {liveTranscript}
                {interimTranscript && (
                  <span className="text-zinc-400 italic"> {interimTranscript}</span>
                )}
                {!liveTranscript && !interimTranscript && (
                  <span className="text-zinc-500">
                    Transcripción en tiempo real optimizada para dictado jurídico paraguayo (leyes, RUC, C.I., montos en guaraníes).
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Transcribir Grabación de Audiencia</h2>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 dark:border-zinc-700 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <FileAudio className="w-3.5 h-3.5 text-red-700" />
                  Subir Audio
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 min-h-[260px] text-xs leading-relaxed whitespace-pre-wrap">
                {fileTransLoading
                  ? "Transcribiendo audio jurídico con cero retención..."
                  : fileTranscript || "Sube un archivo MP3, WAV o WebM de audiencia o declaración testifical para obtener su transcripción literal."}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
