import { GoogleGenAI } from "@google/genai";

const USER_AGENT_HEADER = { "User-Agent": "aistudio-build" };

// Shared default Interactions client
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: USER_AGENT_HEADER },
});

// Dedicated v1beta client for TTS & pre-recorded transcription
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: USER_AGENT_HEADER },
});

// Dedicated v1beta client for Live API (voice & live transcription)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: USER_AGENT_HEADER },
});

export interface GroundedSource {
  title: string;
  url: string;
  domain: string;
  official: boolean;
}

const OFFICIAL_PY_DOMAINS = [
  "bacn.gov.py",
  "pj.gov.py",
  "csj.gov.py",
  "gacetaoficial.gov.py",
  "diputados.gov.py",
  "senado.gov.py",
  "congreso.gov.py",
  "dnit.gov.py",
  "set.gov.py",
  "mtess.gov.py",
  "mic.gov.py",
  "mitic.gov.py",
  "mre.gov.py",
  "bcp.gov.py",
  "dinapi.gov.py",
  "seprelad.gov.py",
  "ministeriopublico.gov.py",
  "tsje.gov.py",
  "ips.gov.py",
  "presidencia.gov.py",
  "paraguay.gov.py",
];

export function isOfficialParaguayanDomain(url: string): { domain: string; official: boolean } {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    const official =
      OFFICIAL_PY_DOMAINS.some((d) => hostname === d || hostname.endsWith(`.${d}`)) ||
      hostname.endsWith(".gov.py");
    return { domain: hostname, official };
  } catch {
    return { domain: "web", official: false };
  }
}

export function extractInteractionText(interaction: any): string {
  if (!interaction) return "";
  let full = "";
  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text" && block.text) {
          full += block.text;
        }
      }
    }
  }
  return full.trim() || interaction.output_text || "";
}

export function extractGroundedSources(interaction: any): GroundedSource[] {
  const map = new Map<string, GroundedSource>();
  for (const step of interaction?.steps ?? []) {
    if (step.type === "model_output") {
      for (const block of step.content ?? []) {
        if (block.type === "text") {
          for (const ann of block.annotations ?? []) {
            if (ann.type === "url_citation" && ann.url && !map.has(ann.url)) {
              const { domain, official } = isOfficialParaguayanDomain(ann.url);
              map.set(ann.url, {
                url: ann.url,
                title: ann.title || domain,
                domain,
                official,
              });
            }
          }
        }
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => Number(b.official) - Number(a.official));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export const PARAGUAY_LEGAL_PLAYBOOK = `Eres LexIAParaguay, un sistema de Inteligencia Jurídica experto en Derecho Paraguayo vigente (República del Paraguay).
REGLAS ESTRICTAS DEL PLAYBOOK PARAGUAYO:
1. VERIFICACIÓN WEB OBLIGATORIA: Antes de responder, consulta mediante Google Search fuentes oficiales paraguayas vigentes: bacn.gov.py (Biblioteca y Archivo Central del Congreso Nacional), pj.gov.py y csj.gov.py (Corte Suprema de Justicia / Poder Judicial), gacetaoficial.gov.py (Gaceta Oficial), dnit.gov.py, mtess.gov.py, mic.gov.py, mitic.gov.py, bcp.gov.py.
2. CITA EXACTA DE NORMAS: Toda afirmación jurídica debe citar expresamente la Constitución Nacional de 1992 o la Ley N°/Año, Decreto N°/Año, Acordada CSJ N°/Año, artículo, numeral e inciso exacto vigente.
3. CERO ALUCINACIONES NORMATIVAS: Nunca inventes números de leyes, decretos, acordadas, artículos ni fallos. Si una norma fue derogada o modificada (ej. Ley 125/91 por Ley 6380/2019, Ley 4017/10 por Ley 6822/2021, Ley 1682/01 por Ley 6534/2020), adviértelo explícitamente. Si no encuentras verificación oficial en la búsqueda, decláralo con honestidad técnica.
4. PRECISIÓN PROCESAL PARAGUAYA: Para plazos procesales aplica el Código Procesal Civil (Ley 1337/88), Código Procesal Penal (Ley 1286/98), Código Procesal del Trabajo (Ley 742/61) y Acordadas CSJ vigentes (cómputo en días hábiles o corridos según corresponda, plazo de gracia hasta las 09:00 hs del día hábil siguiente - Art. 145 CPC / Ley 3603/08, feria judicial de enero).
5. FORMATO PROFESIONAL: Responde en español jurídico paraguayo claro, estructurado, citando la fuente oficial y su fecha de vigencia verificada.`;
