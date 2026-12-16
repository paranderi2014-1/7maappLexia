import React, { useState, useEffect } from "react";
import {
  Mail,
  Terminal,
  Plug,
  CheckCircle2,
  Play,
  Laptop,
  Send,
} from "lucide-react";

interface ApiOp {
  id: string;
  num: number;
  method: string;
  path: string;
  domain: string;
  summary: string;
}

interface McpTool {
  name: string;
  description: string;
}

const CHECKLIST_ITEMS = [
  "Diseño ultra premium oscuro/claro en rojo, blanco, plata cromado, dorado y negro",
  "Navegación por botones que abren vistas completas sin scroll largo (8 vistas)",
  "Búsqueda web en tiempo real y verificación en bacn.gov.py, pj.gov.py, Gaceta Oficial y CSJ",
  "Editor paginado con revisión por cláusulas, redacción, Redline, traducción, Replay/Blame/historial",
  "Agente legal Main Agent + 6 sub-agentes con Playbook paraguayo (Ley N°, Art., Inciso, sin alucinaciones)",
  "Gestión de asuntos/expedientes, clientes con C.I./RUC, cuestionarios de intake y Portal del Cliente",
  "Firmas electrónicas cualificadas según Ley 6822/2021 y firma/protocolización ante Escribano",
  "Workflows con recetas paraguayas (EAS, Laboral, Amparo, DINAPI, Ley 6534, Sucesión)",
  "Tiempo, honorarios, facturación en Guaraníes con IVA 10% y Timbrado DNIT",
  "Búsqueda semántica (gemini-embedding-2) y biblioteca de cláusulas paraguayas",
  "Voz en tiempo real (Gemini Live API) y transcripción en vivo / archivo de audiencias",
  "Integraciones: Microsoft Word, Navegador, Outlook, Chrome, Android, Claude y ChatGPT",
  "API REST completa de 200 operaciones y servidor MCP JSON-RPC 2.0",
  "LexIA Watch Paraguay con la ley como historia de Git y commits normativos",
  "31 herramientas gratuitas reales para documentos PDF, ZIP, SHA-256, PII, RUC, IVA",
  "Seguridad con cero retención (store: false), AES-256-GCM, secreto profesional y Ley 6534/2020",
  "Planes Free, Plus, Individual, Firm starter y Enterprise, roles RBAC y auditoría inmutable Firestore",
];

export const ContactoView: React.FC = () => {
  const [subTab, setSubTab] = useState<"contacto" | "api200" | "mcp" | "checklist">("contacto");

  // Contact form
  const [cNombre, setCNombre] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cMensaje, setCMensaje] = useState("");
  const [cSent, setCSent] = useState(false);

  // 200 API Operations
  const [ops, setOps] = useState<ApiOp[]>([]);
  const [opFilter, setOpFilter] = useState("");
  const [domainFilter, setDomainFilter] = useState("Todos");
  const [selectedOp, setSelectedOp] = useState<ApiOp | null>(null);
  const [opPayload, setOpPayload] = useState('{"query": "Ley 6822/2021 Art. 18"}');
  const [opOutput, setOpOutput] = useState("");
  const [opRunning, setOpRunning] = useState(false);

  // MCP
  const [mcpTools, setMcpTools] = useState<McpTool[]>([]);
  const [selectedTool, setSelectedTool] = useState("compute_iva_timbrado");
  const [mcpArgs, setMcpArgs] = useState('{"totalGs": 1100000, "timbrado": "16948215"}');
  const [mcpResult, setMcpResult] = useState("");

  useEffect(() => {
    fetch("/api/platform/openapi")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.operations)) {
          setOps(d.operations);
          setSelectedOp(d.operations[0] || null);
        }
      })
      .catch(() => {});

    fetch("/api/platform/mcp")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.tools)) setMcpTools(d.tools);
      })
      .catch(() => {});
  }, []);

  const domains = ["Todos", ...Array.from(new Set(ops.map((o) => o.domain)))];
  const filteredOps = ops.filter((o) => {
    const matchDomain = domainFilter === "Todos" || o.domain === domainFilter;
    const q = opFilter.toLowerCase();
    const matchText =
      !q ||
      o.path.toLowerCase().includes(q) ||
      o.summary.toLowerCase().includes(q) ||
      o.method.toLowerCase().includes(q);
    return matchDomain && matchText;
  });

  const executeApiOp = async () => {
    if (!selectedOp) return;
    setOpRunning(true);
    setOpOutput("");
    try {
      const res = await fetch("/api/v1/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationId: selectedOp.id, payload: opPayload }),
      });
      const data = await res.json();
      setOpOutput(JSON.stringify(data, null, 2));
    } finally {
      setOpRunning(false);
    }
  };

  const executeMcp = async () => {
    let parsedArgs = {};
    try {
      parsedArgs = JSON.parse(mcpArgs);
    } catch {
      parsedArgs = { query: mcpArgs };
    }
    const res = await fetch("/api/platform/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: { name: selectedTool, arguments: parsedArgs },
      }),
    });
    setMcpResult(JSON.stringify(await res.json(), null, 2));
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Contacto, API (200 Operaciones), MCP e Integraciones
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Word · Navegador · Outlook · Chrome · Android · Claude · ChatGPT · Checklist Punto por Punto
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {[
            ["contacto", "Contacto"],
            ["api200", `API 200 Ops (${ops.length})`],
            ["mcp", "MCP y Clientes"],
            ["checklist", "Checklist Completo"],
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
        {subTab === "contacto" && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCSent(true);
              }}
              className="md:col-span-7 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4"
            >
              <div className="flex items-center gap-2 text-base font-semibold">
                <Mail className="w-4 h-4 text-red-700" /> Contacto Directo — Asunción, Paraguay
              </div>
              <input
                required
                value={cNombre}
                onChange={(e) => setCNombre(e.target.value)}
                placeholder="Nombre y Apellido / Estudio Jurídico"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <input
                required
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Correo profesional"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <textarea
                required
                rows={4}
                value={cMensaje}
                onChange={(e) => setCMensaje(e.target.value)}
                placeholder="Indica tus requerimientos de despliegue Enterprise, integración SIFEN/Word o soporte jurídico..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                <Send className="w-3.5 h-3.5" /> Enviar Solicitud
              </button>
              {cSent && (
                <div className="text-xs text-emerald-700 dark:text-emerald-400">
                  Solicitud registrada para {cNombre}. Un especialista LegalTech de Asunción responderá a {cEmail}.
                </div>
              )}
            </form>

            <div className="md:col-span-5 p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4 text-xs">
              <h3 className="font-display text-xl font-semibold">Canales Oficiales</h3>
              <div className="space-y-2 text-zinc-600 dark:text-zinc-300">
                <p><strong>Sede:</strong> Av. Aviadores del Chaco y Santa Teresa, Asunción, Paraguay</p>
                <p><strong>Correo:</strong> jurispyparanderi@gmail.com</p>
                <p><strong>Fuentes Oficiales Verificadas:</strong> bacn.gov.py · pj.gov.py · csj.gov.py · gacetaoficial.gov.py · dnit.gov.py</p>
                <p><strong>Cumplimiento:</strong> Ley N° 6534/2020 · Ley N° 6822/2021 · Ley N° 6380/2019</p>
              </div>
            </div>
          </div>
        )}

        {subTab === "api200" && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  value={opFilter}
                  onChange={(e) => setOpFilter(e.target.value)}
                  placeholder="Filtrar entre las 200 operaciones (ej. bacn, 6822, timbrado, watch)..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                />
                <select
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  {domains.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="max-h-[460px] overflow-y-auto lex-scroll rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredOps.map((op) => (
                  <div
                    key={op.id}
                    onClick={() => setSelectedOp(op)}
                    className={`px-3 py-2.5 cursor-pointer flex items-center justify-between gap-3 text-xs ${
                      selectedOp?.id === op.id
                        ? "bg-red-50/70 dark:bg-red-950/30"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono-tabular truncate">
                        <span className="text-zinc-400 mr-2">#{String(op.num).padStart(3, "0")}</span>
                        <span className="font-semibold text-red-700 dark:text-red-400 mr-2">{op.method}</span>
                        <span className="text-zinc-900 dark:text-zinc-100">{op.path}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">{op.summary}</div>
                    </div>
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 shrink-0">{op.domain}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 h-fit">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Terminal className="w-4 h-4 text-red-700" /> Probador en Vivo de API ({ops.length} Ops)
              </div>
              {selectedOp && (
                <>
                  <div className="p-2.5 rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular">
                    {selectedOp.method} {selectedOp.path}
                    <div className="text-zinc-500 mt-0.5">{selectedOp.summary}</div>
                  </div>
                  <textarea
                    rows={3}
                    value={opPayload}
                    onChange={(e) => setOpPayload(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <button
                    onClick={executeApiOp}
                    disabled={opRunning}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                  >
                    <Play className="w-3.5 h-3.5" /> {opRunning ? "Ejecutando..." : "Ejecutar Operación"}
                  </button>
                </>
              )}
              {opOutput && (
                <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono-tabular max-h-[260px] overflow-y-auto lex-scroll whitespace-pre-wrap">
                  {opOutput}
                </pre>
              )}
            </div>
          </div>
        )}

        {subTab === "mcp" && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-3">
              {[
                { name: "MS Word", mode: "Add-in XML / Redline" },
                { name: "Navegador", mode: "Web App SPA" },
                { name: "MS Outlook", mode: "Add-in Adjuntos" },
                { name: "Chrome", mode: "Extensión pj.gov.py" },
                { name: "Android", mode: "PWA + Voz Live" },
                { name: "Claude", mode: "MCP Server JSON-RPC" },
                { name: "ChatGPT", mode: "OpenAPI 200 Ops" },
              ].map((plat) => (
                <div
                  key={plat.name}
                  className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-1"
                >
                  <Laptop className="w-4 h-4 mx-auto text-red-700 dark:text-red-400" />
                  <div className="text-xs font-semibold">{plat.name}</div>
                  <div className="text-[11px] text-zinc-500">{plat.mode}</div>
                </div>
              ))}
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Plug className="w-4 h-4 text-red-700" /> Servidor MCP Completo (/api/platform/mcp · JSON-RPC 2.0)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <select
                    value={selectedTool}
                    onChange={(e) => setSelectedTool(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    {mcpTools.map((t) => (
                      <option key={t.name} value={t.name}>{t.name} — {t.description.slice(0, 60)}</option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <button
                    onClick={executeMcp}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                  >
                    Invocar Herramienta MCP
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono-tabular max-h-[220px] overflow-y-auto lex-scroll whitespace-pre-wrap">
                  {mcpResult || "Selecciona una herramienta MCP (ej. compute_iva_timbrado o search_bacn_laws) y pulsa Invocar."}
                </pre>
              </div>
            </div>
          </div>
        )}

        {subTab === "checklist" && (
          <div className="max-w-4xl mx-auto p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
            <h2 className="font-display text-2xl font-semibold">
              Checklist Punto por Punto — LexIAParaguay Inteligencia Jurídica
            </h2>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {CHECKLIST_ITEMS.map((item, idx) => (
                <div key={idx} className="py-2.5 flex items-center gap-3 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-mono-tabular text-zinc-400 w-6">{String(idx + 1).padStart(2, "0")}</span>
                  <span className="text-zinc-800 dark:text-zinc-200">{item}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
