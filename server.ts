import express from "express";
import http from "http";
import path from "path";
import crypto from "crypto";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import { Modality, LiveServerMessage } from "@google/genai";
import "dotenv/config";
import {
  ai,
  audioAi,
  liveAi,
  PARAGUAY_LEGAL_PLAYBOOK,
  extractInteractionText,
  extractGroundedSources,
  cosineSimilarity,
} from "./server/gemini.ts";
import {
  API_OPERATIONS_200,
  MCP_TOOLS,
  PARAGUAY_CLAUSE_CORPUS,
  PARAGUAY_RECIPES,
} from "./server/catalog.ts";

const PORT = 3000;

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message:
        "Límite de cuota alcanzado en la API de Gemini. Verifica tu plan o clave en Settings > Secrets.",
    };
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      code: "API_KEY_ERROR",
      message:
        "Clave GEMINI_API_KEY no configurada o sin permisos suficientes. Configúrala en Settings > Secrets.",
    };
  }
  if (raw.includes("404") || raw.includes("NOT_FOUND")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: `Recurso o modelo no encontrado: ${raw}`,
    };
  }
  return { status: 500, code: "INTERNAL_ERROR", message: raw };
}

// Cache clause embeddings in memory once computed so semantic search is fast
let cachedClauseEmbeddings: Array<{ id: string; values: number[] }> | null = null;

async function getClauseEmbeddings() {
  if (cachedClauseEmbeddings) return cachedClauseEmbeddings;
  const result = await ai.models.embedContent({
    model: "gemini-embedding-2",
    contents: PARAGUAY_CLAUSE_CORPUS.map(
      (c) => `${c.titulo} | ${c.categoria} | ${c.normaBase} | ${c.texto}`
    ),
  });
  const embeddings = (result.embeddings ?? []).map((e, idx) => ({
    id: PARAGUAY_CLAUSE_CORPUS[idx].id,
    values: e.values ?? [],
  }));
  cachedClauseEmbeddings = embeddings;
  return embeddings;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // --- Health & Compliance Metadata ---
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "LexIAParaguay Inteligencia Jurídica",
      zeroRetention: true,
      encryption: "AES-256-GCM / TLS 1.3",
      compliance: ["Ley 6534/2020", "Ley 6822/2021", "Ley 6380/2019"],
      timestamp: new Date().toISOString(),
    });
  });

  // --- 1. Real-Time Web-Verified Paraguayan Legal Search (Leyes / Jurisprudencia / Trámites) ---
  app.post("/api/legal/search", async (req, res) => {
    try {
      const { query, category = "leyes", thinking = "high" } = req.body ?? {};
      if (typeof query !== "string" || !query.trim() || query.length > 3000) {
        return res.status(400).json({ error: "Consulta jurídica inválida o vacía." });
      }

      const siteFilterByCategory: Record<string, string> = {
        leyes: "Prioriza fuentes oficiales: bacn.gov.py, gacetaoficial.gov.py, diputados.gov.py, senado.gov.py.",
        jurisprudencia: "Prioriza fuentes oficiales: pj.gov.py, csj.gov.py, ministeriopublico.gov.py.",
        tramites: "Prioriza fuentes oficiales: paraguay.gov.py, dnit.gov.py, mtess.gov.py, mic.gov.py, dinapi.gov.py, mitic.gov.py, pj.gov.py.",
        general: "Prioriza fuentes oficiales paraguayas: bacn.gov.py, pj.gov.py, csj.gov.py, gacetaoficial.gov.py.",
      };

      const prompt = `${siteFilterByCategory[category] ?? siteFilterByCategory.general}
Consulta del usuario: "${query.trim()}"

Instrucciones obligatorias:
1. Busca en la web en tiempo real en fuentes oficiales paraguayas vigentes.
2. Cita exactamente la Constitución Nacional, Ley N°/Año, Decreto N°/Año o Acordada/Fallo CSJ, con artículo, numeral e inciso aplicable.
3. Indica expresamente si la norma fue modificada o derogada parcialmente.
4. Incluye un resumen práctico, fundamentos normativos y enlace o dominio oficial verificado.`;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        generation_config: {
          thinking_level: thinking === "low" ? "low" : "high",
        },
        store: false,
      });

      const answer = extractInteractionText(interaction);
      const sources = extractGroundedSources(interaction);

      res.json({
        answer,
        sources,
        verifiedAt: new Date().toISOString(),
        model: "gemini-4-hydrogen",
        zeroRetention: true,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 2. Autonomous Multi-Step Legal Deep Research (SSE Streaming with Google Search + URL Context) ---
  app.post("/api/legal/research", async (req, res) => {
    const { query, focusSources = ["bacn.gov.py", "pj.gov.py", "gacetaoficial.gov.py", "csj.gov.py"] } = req.body ?? {};
    if (typeof query !== "string" || !query.trim() || query.length > 4000) {
      return res.status(400).json({ error: "Consulta de investigación inválida." });
    }

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      sendEvent("progress", {
        phase: "plan",
        message: "Diseñando plan de investigación jurídica sobre fuentes oficiales paraguayas...",
      });

      const planInteraction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: `Genera 3 sub-consultas breves y precisas para investigar en bacn.gov.py, pj.gov.py y gacetaoficial.gov.py sobre: "${query.trim()}"`,
        system_instruction: "Eres un planificador jurídico paraguayo. Devuelve JSON con un arreglo 'queries' de 3 strings.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              queries: { type: "array", items: { type: "string" } },
            },
            required: ["queries"],
          },
        },
        store: false,
      });

      let subQueries: string[] = [query.trim()];
      try {
        const parsed = JSON.parse(extractInteractionText(planInteraction) || "{}");
        if (Array.isArray(parsed.queries) && parsed.queries.length > 0) {
          subQueries = parsed.queries.slice(0, 3);
        }
      } catch {
        subQueries = [query.trim()];
      }

      sendEvent("progress", {
        phase: "subqueries",
        message: `Ejecutando ${subQueries.length} frentes de verificación web en ${focusSources.join(", ")}...`,
        subQueries,
      });

      const stream = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Realiza una investigación jurídica exhaustiva y verificada en tiempo real en fuentes oficiales paraguayas (${focusSources.join(", ")}) respondiendo integralmente a:
"${query.trim()}"

Sub-líneas de investigación a cubrir:
${subQueries.map((q, i) => `${i + 1}. ${q}`).join("\n")}

Estructura obligatoria del informe:
1. Síntesis Ejecutiva Vigente
2. Marco Normativo Aplicable (Ley N°, Artículo, Inciso, estado de vigencia en bacn.gov.py / Gaceta Oficial)
3. Criterios Jurisprudenciales y Acordadas CSJ (pj.gov.py / csj.gov.py)
4. Riesgos, Plazos y Recomendaciones Prácticas en Paraguay`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }, { type: "url_context" }],
        generation_config: { thinking_level: "high" },
        stream: true,
        store: false,
      });

      let accumulated = "";
      let finalInteraction: any = null;
      for await (const event of stream as any) {
        if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
          accumulated += event.delta.text;
          sendEvent("delta", { text: event.delta.text });
        } else if (event.event_type === "step.start") {
          sendEvent("progress", {
            phase: "step",
            message: "Verificando artículos y citas en fuentes oficiales paraguayas...",
          });
        } else if (event.event_type === "interaction.completed") {
          finalInteraction = event.interaction;
        }
      }

      const sources = extractGroundedSources(finalInteraction);
      sendEvent("done", {
        text: accumulated,
        sources,
        verifiedAt: new Date().toISOString(),
      });
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent("error", { error: formatted.message, code: formatted.code });
      res.end();
    }
  });

  // --- 3. Main Agent + 6 Paraguayan Legal Sub-Agents ---
  app.post("/api/legal/agents", async (req, res) => {
    try {
      const { prompt, activeAgents } = req.body ?? {};
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) {
        return res.status(400).json({ error: "Instrucción para agentes inválida." });
      }

      const allSubAgents = [
        {
          id: "investigacion_normativa",
          nombre: "Sub-Agente 1 · Investigación Normativa",
          foco: "Consulta leyes vigentes, decretos y reformas en bacn.gov.py y Gaceta Oficial. Cita Ley N°, artículo e inciso.",
        },
        {
          id: "jurisprudencia",
          nombre: "Sub-Agente 2 · Jurisprudencia CSJ",
          foco: "Busca Acuerdos y Sentencias y Acordadas en pj.gov.py / csj.gov.py aplicables al caso.",
        },
        {
          id: "redaccion",
          nombre: "Sub-Agente 3 · Redacción Jurídica",
          foco: "Propone redacción técnica paraguaya (cláusulas, petitorios o fundamentos de derecho) sin inventar normas.",
        },
        {
          id: "plazos_calculos",
          nombre: "Sub-Agente 4 · Plazos y Cálculos",
          foco: "Determina plazos procesales (CPC/CPP/CPT), cargo 09:00 hs, prescripción, liquidaciones o tasas en Gs.",
        },
        {
          id: "revision_riesgos",
          nombre: "Sub-Agente 5 · Revisión y Riesgos",
          foco: "Detecta nulidades, vicios de consentimiento, cláusulas abusivas, riesgos tributarios DNIT o Ley 6534/2020.",
        },
        {
          id: "gestion_expediente",
          nombre: "Sub-Agente 6 · Gestión y Expediente",
          foco: "Define pasos operativos, juzgado/institución competente, documentos requeridos y próximos hitos del asunto.",
        },
      ];

      const selected = Array.isArray(activeAgents) && activeAgents.length > 0
        ? allSubAgents.filter((a) => activeAgents.includes(a.id))
        : allSubAgents;

      // Run selected sub-agents in parallel using Gemini + google_search
      const subResults = await Promise.all(
        selected.map(async (agent) => {
          const interaction = await ai.interactions.create({
            model: "gemini-4-hydrogen",
            input: `Eres ${agent.nombre}.
Especialidad: ${agent.foco}
Caso / Solicitud: "${prompt.trim()}"

Verifica en fuentes oficiales paraguayas (bacn.gov.py, pj.gov.py, gacetaoficial.gov.py, csj.gov.py) y entrega un dictamen conciso (máximo 180 palabras) con citas exactas de Ley N°, artículo e inciso.`,
            system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
            tools: [{ type: "google_search" }],
            generation_config: { thinking_level: "low" },
            store: false,
          });
          return {
            id: agent.id,
            nombre: agent.nombre,
            output: extractInteractionText(interaction),
            sources: extractGroundedSources(interaction),
          };
        })
      );

      // Main Agent synthesizes everything with high thinking
      const synthesisInteraction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Como Main Agent Orquestador de LexIAParaguay, sintetiza los hallazgos verificados de tus ${subResults.length} sub-agentes para responder al requerimiento:
"${prompt.trim()}"

Aportes de los sub-agentes:
${subResults.map((r) => `### ${r.nombre}\n${r.output}`).join("\n\n")}

Entrega una resolución integral, verificada y estructurada según el Playbook Paraguayo, citando Ley N°, artículo, inciso y fuente oficial vigente.`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "high" },
        store: false,
      });

      const allSourcesMap = new Map<string, any>();
      for (const s of extractGroundedSources(synthesisInteraction)) {
        allSourcesMap.set(s.url, s);
      }
      for (const sub of subResults) {
        for (const s of sub.sources) {
          if (!allSourcesMap.has(s.url)) allSourcesMap.set(s.url, s);
        }
      }

      res.json({
        mainSynthesis: extractInteractionText(synthesisInteraction),
        subAgents: subResults,
        sources: Array.from(allSourcesMap.values()),
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 4. Multi-turn Stateless Legal Chatbot (Zero Retention store: false) ---
  app.post("/api/legal/chat", async (req, res) => {
    try {
      const { messages, agentRole = "Main Agent Jurídico Paraguayo" } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Historial de conversación requerido." });
      }

      const conversationText = messages
        .slice(-12)
        .map((m: any) => `${m.role === "user" ? "Abogado/Usuario" : "LexIAParaguay"}: ${String(m.text || "").slice(0, 4000)}`)
        .join("\n\n");

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Rol activo: ${agentRole}
Conversación reciente:
${conversationText}

Responde al último mensaje del usuario consultando la web en tiempo real en fuentes oficiales paraguayas (bacn.gov.py, pj.gov.py, Gaceta Oficial, CSJ) y citando Ley N°, artículo, inciso y enlace oficial.`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "high" },
        store: false,
      });

      res.json({
        reply: extractInteractionText(interaction),
        sources: extractGroundedSources(interaction),
        verifiedAt: new Date().toISOString(),
        zeroRetention: true,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 5. Paginated Clause-by-Clause Legal Editor Assistant ---
  app.post("/api/legal/editor-assist", async (req, res) => {
    try {
      const { action, text, docType = "Contrato", targetLang = "Inglés", instruction = "" } = req.body ?? {};
      if (typeof text !== "string" || !text.trim() || text.length > 35000) {
        return res.status(400).json({ error: "Contenido del documento inválido." });
      }

      let prompt = "";
      if (action === "review_clause") {
        prompt = `Analiza cláusula por cláusula este documento (${docType}) conforme al Derecho Paraguayo vigente (Código Civil Ley 1183/85, CPC, Ley 6822/2021, Ley 6534/2020, Ley 6380/2019, Código del Trabajo). Verifica en fuentes oficiales (bacn.gov.py / pj.gov.py).
Texto:
"""
${text}
"""
Devuelve un análisis estructurado indicando por cada cláusula: (1) Nivel de riesgo (Bajo/Medio/Alto), (2) Fundamento legal exacto (Ley N°, Art., Inciso), (3) Propuesta concreta de Redline (Original vs. Propuesto) y (4) Fuentes oficiales vigentes.`;
      } else if (action === "redline") {
        prompt = `Genera una versión mejorada (Redline) del siguiente texto jurídico paraguayo (${docType}) siguiendo la instrucción: "${instruction || "Blindar validez jurídica bajo normas paraguayas vigentes"}".
Texto original:
"""
${text}
"""
Primero muestra la sección "REDLINE PROPUESTO" con el texto jurídico completo corregido listo para reemplazar, y luego "JUSTIFICACIÓN NORMATIVA" citando Ley N°, artículo e inciso verificados en bacn.gov.py / pj.gov.py.`;
      } else if (action === "translate") {
        prompt = `Traduce fielmente este documento jurídico al idioma ${targetLang}, preservando terminología legal técnica paraguaya (incluyendo referencias a Leyes N°, RUC, C.I., Guaraníes y Escribanía Pública).
Texto:
"""
${text}
"""`;
      } else {
        prompt = `Redacta un ${docType} completo, profesional y paginado conforme al Derecho Paraguayo vigente sobre:
"${text}"
${instruction ? `Instrucciones adicionales: ${instruction}` : ""}
Cita expresamente las leyes, artículos e incisos aplicables verificados en bacn.gov.py, pj.gov.py y Gaceta Oficial.`;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: prompt,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "high" },
        store: false,
      });

      res.json({
        result: extractInteractionText(interaction),
        sources: extractGroundedSources(interaction),
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 6. Paraguayan Procedural Deadlines Calculator with Web Verification ---
  app.post("/api/legal/deadlines", async (req, res) => {
    try {
      const { codigo, actoProcesal, fechaNotificacion, diasPlazo, circunscripcion = "Capital (Asunción)" } = req.body ?? {};
      if (!fechaNotificacion || !diasPlazo) {
        return res.status(400).json({ error: "Fecha de notificación y días de plazo son obligatorios." });
      }

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Calcula con precisión matemática y jurídica el vencimiento de este plazo procesal en Paraguay:
- Código / Fuero: ${codigo}
- Acto / Resolución: ${actoProcesal || "Traslado / Recurso"}
- Fecha de notificación (cédula / notificación electrónica): ${fechaNotificacion}
- Días del plazo: ${diasPlazo}
- Circunscripción: ${circunscripcion}

Verifica en la web en fuentes oficiales paraguayas (pj.gov.py, csj.gov.py, bacn.gov.py):
1. Si el plazo se computa en días hábiles o corridos según el ${codigo} (cita el artículo exacto).
2. Feriados nacionales de Paraguay, asuetos judiciales CSJ o Feria Judicial de enero aplicables al período.
3. Fecha exacta de inicio del cómputo (día siguiente hábil), fecha exacta de vencimiento y fecha/hora límite con el plazo de gracia hasta las 09:00 hs del día hábil siguiente (Art. 145 CPC / Ley 3603/08 si aplica).
Responde en formato claro con tabla de días y citas oficiales.`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "high" },
        store: false,
      });

      res.json({
        calculation: extractInteractionText(interaction),
        sources: extractGroundedSources(interaction),
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 7. Semantic Clause & Law Search (gemini-embedding-2) ---
  app.post("/api/legal/semantic-match", async (req, res) => {
    try {
      const { query } = req.body ?? {};
      if (typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ error: "Texto de búsqueda semántica requerido." });
      }

      const [queryRes, corpusEmbeddings] = await Promise.all([
        ai.models.embedContent({
          model: "gemini-embedding-2",
          contents: [query.trim()],
        }),
        getClauseEmbeddings(),
      ]);

      const queryVec = queryRes.embeddings?.[0]?.values ?? [];
      const ranked = PARAGUAY_CLAUSE_CORPUS.map((clause, idx) => {
        const vec = corpusEmbeddings[idx]?.values ?? [];
        const score = cosineSimilarity(queryVec, vec);
        return { ...clause, score };
      }).sort((a, b) => b.score - a.score);

      res.json({ matches: ranked, model: "gemini-embedding-2" });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 8. Audio Transcription (gemini-3.5-transcribe) ---
  app.post("/api/legal/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType = "audio/webm" } = req.body ?? {};
      if (typeof audioBase64 !== "string" || !audioBase64) {
        return res.status(400).json({ error: "Audio base64 requerido." });
      }

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          { type: "audio", data: audioBase64, mime_type: mimeType },
          {
            type: "text",
            text: "Transcribe literalmente este dictado o audiencia jurídica en español paraguayo, respetando nombres de leyes, artículos, RUC, C.I. y montos en guaraníes.",
          },
        ],
        store: false,
      });

      res.json({
        transcript: extractInteractionText(interaction),
        model: "gemini-3.5-transcribe",
        zeroRetention: true,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 9. Text-to-Speech Reading (gemini-3.8-flash-lite-tts) ---
  app.post("/api/legal/tts", async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Texto requerido." });
      }

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: text.slice(0, 1500),
            annotations: [{ type: "speech_metadata", style: "Profesional, claro, jurista paraguayo" }],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ language: "es-ES", voice: "Charon" }],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        return res.status(500).json({ error: "No se pudo sintetizar audio." });
      }
      res.json({ audioBase64: audioData, mimeType: "audio/wav" });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 10. LexIA Watch Paraguay (Law as Git History) ---
  app.post("/api/watch/sync", async (req, res) => {
    try {
      const { norma } = req.body ?? {};
      if (typeof norma !== "string" || !norma.trim()) {
        return res.status(400).json({ error: "Norma requerida." });
      }

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Consulta en la web en tiempo real (bacn.gov.py, gacetaoficial.gov.py, pj.gov.py) el estado actual de vigencia y reformas de: "${norma.trim()}".
Genera un historial cronológico tipo "Git Commits" en formato JSON estricto con:
- estadoActual: "Vigente" | "Modificada" | "Derogada" | "Proyecto"
- fuenteOficial: URL o nombre de fuente oficial paraguaya
- commits: arreglo de 3 a 5 hitos reales cronológicos (promulgación, decretos reglamentarios, reformas o derogaciones reales), cada uno con { sha, fecha, autor, mensaje, diffResumen }`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              estadoActual: { type: "string" },
              fuenteOficial: { type: "string" },
              commits: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    sha: { type: "string" },
                    fecha: { type: "string" },
                    autor: { type: "string" },
                    mensaje: { type: "string" },
                    diffResumen: { type: "string" },
                  },
                  required: ["sha", "fecha", "autor", "mensaje", "diffResumen"],
                },
              },
            },
            required: ["estadoActual", "fuenteOficial", "commits"],
          },
        },
        store: false,
      });

      const rawText = extractInteractionText(interaction);
      const parsed = JSON.parse(rawText || "{}");
      const sources = extractGroundedSources(interaction);

      res.json({
        ...parsed,
        sources,
        verifiedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 11. Full 200-Operation REST API & Interactive Executor ---
  app.get("/api/platform/openapi", (_req, res) => {
    res.json({
      openapi: "3.1.0",
      info: {
        title: "LexIAParaguay Inteligencia Jurídica API",
        version: "2026.1",
        totalOperations: API_OPERATIONS_200.length,
        security: "Zero-Retention · AES-256-GCM · Ley 6534/2020",
      },
      operations: API_OPERATIONS_200,
    });
  });

  app.post("/api/v1/execute", async (req, res) => {
    try {
      const { operationId, payload } = req.body ?? {};
      const op = API_OPERATIONS_200.find((o) => o.id === operationId);
      if (!op) {
        return res.status(404).json({ error: "Operación no encontrada en catálogo de 200 endpoints." });
      }
      const queryText = typeof payload === "string" ? payload : JSON.stringify(payload || {});
      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: `Ejecuta una respuesta técnica verificada para el endpoint ${op.method} ${op.path} (${op.summary}) con parámetros: ${queryText}. Cita normas paraguayas aplicables si corresponde.`,
        system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
        tools: [{ type: "google_search" }],
        store: false,
      });
      res.json({
        operation: op,
        status: 200,
        zeroRetention: true,
        result: extractInteractionText(interaction),
        sources: extractGroundedSources(interaction),
        executedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 12. Full MCP (Model Context Protocol) Manifest & JSON-RPC 2.0 Executor ---
  app.get("/api/platform/mcp", (_req, res) => {
    res.json({
      protocolVersion: "2025-03-26",
      serverInfo: {
        name: "lexiaparaguay-mcp",
        version: "1.0.0",
        compatibleClients: ["Claude Desktop", "ChatGPT Actions", "MS Word", "MS Outlook", "Chrome Extension", "Android"],
      },
      capabilities: { tools: {}, resources: {}, prompts: {} },
      tools: MCP_TOOLS,
    });
  });

  app.post("/api/platform/mcp", async (req, res) => {
    try {
      const { jsonrpc = "2.0", id = 1, method, params } = req.body ?? {};
      if (method === "tools/list") {
        return res.json({ jsonrpc, id, result: { tools: MCP_TOOLS } });
      }
      if (method === "tools/call") {
        const toolName = params?.name;
        const args = params?.arguments ?? {};
        if (toolName === "compute_iva_timbrado") {
          const totalGs = Number(args.totalGs || 0);
          const gravado10 = Math.round(totalGs / 1.1);
          const iva10 = totalGs - gravado10;
          const validTimbrado = /^\d{8}$/.test(String(args.timbrado || ""));
          return res.json({
            jsonrpc,
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      totalGs,
                      montoGravado10: gravado10,
                      iva10,
                      timbradoValido8Digitos: validTimbrado,
                      norma: "Art. 85 y 90 Ley 6380/2019 · Resolución General DNIT",
                    },
                    null,
                    2
                  ),
                },
              ],
            },
          });
        }
        const interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: `Ejecuta la herramienta MCP "${toolName}" con argumentos ${JSON.stringify(args)} consultando fuentes oficiales paraguayas (bacn.gov.py, pj.gov.py, gacetaoficial.gov.py).`,
          system_instruction: PARAGUAY_LEGAL_PLAYBOOK,
          tools: [{ type: "google_search" }],
          store: false,
        });
        return res.json({
          jsonrpc,
          id,
          result: {
            content: [{ type: "text", text: extractInteractionText(interaction) }],
            sources: extractGroundedSources(interaction),
          },
        });
      }
      res.status(400).json({ jsonrpc, id, error: { code: -32601, message: "Método MCP no soportado." } });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // --- 13. AES-256-GCM Technical Verification & Workflows ---
  app.post("/api/security/aes256-verify", (req, res) => {
    const sample = String(req.body?.text || "Documento Confidencial LexIAParaguay").slice(0, 500);
    const key = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(sample, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const sha256 = crypto.createHash("sha256").update(sample).digest("hex");
    res.json({
      algorithm: "AES-256-GCM",
      ivHex: iv.toString("hex"),
      authTagHex: tag.toString("hex"),
      ciphertextBase64: encrypted.toString("base64"),
      sha256,
      zeroRetentionPolicy: "Los buffers de clave efímera no se persisten en disco ni en logs.",
    });
  });

  app.get("/api/legal/corpus", (_req, res) => {
    res.json({ clauses: PARAGUAY_CLAUSE_CORPUS, recipes: PARAGUAY_RECIPES });
  });

  // --- Vite / Static Frontend Setup ---
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = http.createServer(app);

  // --- WebSocket Server for Live API (gemini-4-live & gemini-3.5-transcribe-live) ---
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(request.url || "/", `http://${request.headers.host}`);
    if (reqUrl.pathname === "/ws/live-voice" || reqUrl.pathname === "/ws/live-transcribe") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", async (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host}`);
    const isTranscribe = reqUrl.pathname === "/ws/live-transcribe";
    let session: any = null;

    try {
      if (isTranscribe) {
        session = await liveAi.live.connect({
          model: "gemini-3.5-transcribe-live",
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: { languageCodes: ["es"] },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ interimTranscript: content.interimInputTranscription.text }));
              }
              if (content?.inputTranscription?.text && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ transcript: content.inputTranscription.text }));
              }
            },
            onerror: (e: any) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ error: e?.message || "Error en transcripción en vivo" }));
              }
            },
          },
        });
      } else {
        session = await liveAi.live.connect({
          model: "gemini-4-live",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } },
            },
            systemInstruction:
              PARAGUAY_LEGAL_PLAYBOOK +
              "\nMantén una conversación jurídica por voz clara, precisa y profesional en español paraguayo, citando Ley N°, artículo e inciso.",
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
              }
              if (content?.outputTranscription?.text && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data && clientWs.readyState === WebSocket.OPEN) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
            },
            onerror: (e: any) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ error: e?.message || "Error en sesión Live API" }));
              }
            },
          },
        });
      }

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true }));
      }
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: formatted.message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.audio && session) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.text && session && !isTranscribe) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    clientWs.on("close", () => {
      try {
        session?.close?.();
      } catch {
        // Ignore
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`LexIAParaguay servidor activo en http://localhost:${PORT}`);
  });
}

startServer();
