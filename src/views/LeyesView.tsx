import React, { useState, useEffect } from "react";
import {
  Search,
  GitBranch,
  GitCommit,
  RefreshCw,
  Sparkles,
  Plus,
  BookOpen,
  ArrowRight,
  Trash2,
} from "lucide-react";
import { SourceCitations } from "../components/SourceCitations";
import type { GroundedSource, WatchItemRecord } from "../types/legal";

interface LeyesViewProps {
  uid?: string | null;
  watchlist: WatchItemRecord[];
  onAddWatchItem: (item: Omit<WatchItemRecord, "id" | "ownerId" | "createdAt" | "updatedAt">) => Promise<void>;
  onDeleteWatchItem: (id: string) => Promise<void>;
  onInsertClauseToEditor: (clauseText: string, title: string) => void;
}

interface GitCommitEntry {
  sha: string;
  fecha: string;
  autor: string;
  mensaje: string;
  diffResumen: string;
}

const DEFAULT_WATCH_NORMS = [
  {
    id: "w-default-1",
    norma: "Ley N° 6822/2021",
    titulo: "Servicios de Confianza, Documento Electrónico y Firma Electrónica Cualificada",
    fuenteOficial: "bacn.gov.py · MIC",
    estado: "Vigente" as const,
    ultimoCommit: "9f3a1c2",
    resumenCambio: "Deroga la Ley N° 4017/2010 y su modificatoria Ley N° 4610/2012. Regula firma electrónica cualificada y sello de tiempo.",
  },
  {
    id: "w-default-2",
    norma: "Ley N° 6534/2020",
    titulo: "Protección de Datos Personales Crediticios",
    fuenteOficial: "bacn.gov.py · BCP / SEDECO",
    estado: "Vigente" as const,
    ultimoCommit: "4b8e7d1",
    resumenCambio: "Sustituye a la Ley N° 1682/2001 y sus modificatorias. Establece consentimiento expreso, derechos ARCO y retención limitada.",
  },
  {
    id: "w-default-3",
    norma: "Ley N° 6380/2019",
    titulo: "De Modernización y Simplificación del Sistema Tributario Nacional",
    fuenteOficial: "bacn.gov.py · DNIT",
    estado: "Modificada" as const,
    ultimoCommit: "7c2e9a4",
    resumenCambio: "Reemplaza el Libro I de la Ley 125/91 (IRE, IDU, IRP, IVA 10%/5%, INR) e incorpora reglamentos de facturación electrónica SIFEN.",
  },
  {
    id: "w-default-4",
    norma: "Ley N° 1183/1985",
    titulo: "Código Civil Paraguayo",
    fuenteOficial: "bacn.gov.py · PJ",
    estado: "Modificada" as const,
    ultimoCommit: "2a1d8f0",
    resumenCambio: "Norma sustantiva civil y comercial con reformas parciales en materia societaria (EAS Ley 6480/2020) y obligaciones digitales.",
  },
];

export const LeyesView: React.FC<LeyesViewProps> = ({
  uid,
  watchlist,
  onAddWatchItem,
  onDeleteWatchItem,
  onInsertClauseToEditor,
}) => {
  const [subTab, setSubTab] = useState<"buscador" | "watch" | "semantica">("buscador");

  // Search & Deep Research state
  const [query, setQuery] = useState("Ley 6822/2021 Art. 18 y 23 validez jurídica de firma electrónica cualificada en Paraguay");
  const [searchMode, setSearchMode] = useState<"rapida" | "profunda">("rapida");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<GroundedSource[]>([]);
  const [verifiedAt, setVerifiedAt] = useState<string | undefined>();
  const [progressSteps, setProgressSteps] = useState<string[]>([]);

  // Watch state
  const [newNorma, setNewNorma] = useState("");
  const [newTitulo, setNewTitulo] = useState("");
  const [selectedWatchNorma, setSelectedWatchNorma] = useState<string>("Ley N° 6822/2021");
  const [watchSyncing, setWatchSyncing] = useState(false);
  const [watchCommits, setWatchCommits] = useState<GitCommitEntry[]>([
    {
      sha: "9f3a1c2",
      fecha: "2021-12-30",
      autor: "Congreso Nacional · Gaceta Oficial N° 256",
      mensaje: "Promulgación Ley N° 6822/2021 de Servicios de Confianza",
      diffResumen: "+ Arts. 1–75: Equivalencia funcional firma electrónica cualificada y sello de tiempo.\n- Deroga Ley 4017/2010 y Ley 4610/2012.",
    },
    {
      sha: "6e12b08",
      fecha: "2022-07-14",
      autor: "Poder Ejecutivo · Decreto N° 7576/2022",
      mensaje: "Reglamentación técnica MIC sobre Prestadores de Servicios de Confianza",
      diffResumen: "+ Define requisitos de auditoría, criptografía y acreditación ante el MIC.",
    },
  ]);
  const [watchSources, setWatchSources] = useState<GroundedSource[]>([]);

  // Semantic search state
  const [semanticQuery, setSemanticQuery] = useState("protección de datos personales consentimiento expreso cliente");
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticMatches, setSemanticMatches] = useState<
    Array<{ id: string; titulo: string; categoria: string; normaBase: string; texto: string; score: number }>
  >([]);

  useEffect(() => {
    // Load initial clause corpus on mount for semantic tab
    fetch("/api/legal/corpus")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.clauses)) {
          setSemanticMatches(data.clauses.map((c: any) => ({ ...c, score: 0 })));
        }
      })
      .catch(() => {});
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim() || loading) return;
    setLoading(true);
    setError(null);
    setAnswer("");
    setSources([]);
    setProgressSteps([]);

    try {
      if (searchMode === "rapida") {
        const res = await fetch("/api/legal/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, category: "leyes", thinking: "high" }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al consultar fuentes oficiales");
        setAnswer(data.answer);
        setSources(data.sources || []);
        setVerifiedAt(data.verifiedAt);
      } else {
        const res = await fetch("/api/legal/research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query,
            focusSources: ["bacn.gov.py", "gacetaoficial.gov.py", "pj.gov.py", "csj.gov.py"],
          }),
        });
        if (!res.ok || !res.body) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || "No se pudo iniciar la investigación profunda");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";
          for (const block of events) {
            const lines = block.split("\n");
            const eventLine = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
            const dataLine = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
            if (!eventLine || !dataLine) continue;
            const payload = JSON.parse(dataLine);
            if (eventLine === "progress") {
              setProgressSteps((prev) => [...prev, payload.message]);
            } else if (eventLine === "delta") {
              setAnswer((prev) => prev + payload.text);
            } else if (eventLine === "done") {
              setSources(payload.sources || []);
              setVerifiedAt(payload.verifiedAt);
            } else if (eventLine === "error") {
              throw new Error(payload.error);
            }
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de conexión");
    } finally {
      setLoading(false);
    }
  };

  const handleSyncWatch = async (norma: string) => {
    setSelectedWatchNorma(norma);
    setWatchSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/watch/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ norma }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al sincronizar norma");
      if (Array.isArray(data.commits)) {
        setWatchCommits(data.commits);
      }
      setWatchSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de sincronización");
    } finally {
      setWatchSyncing(false);
    }
  };

  const handleSemanticSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!semanticQuery.trim() || semanticLoading) return;
    setSemanticLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/semantic-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: semanticQuery }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en búsqueda semántica");
      setSemanticMatches(data.matches || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error en búsqueda semántica");
    } finally {
      setSemanticLoading(false);
    }
  };

  const combinedWatchlist = watchlist.length > 0 ? watchlist : DEFAULT_WATCH_NORMS;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* Sub-navigation bar */}
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Legislación Paraguaya y LexIA Watch
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Verificación en tiempo real sobre bacn.gov.py · Gaceta Oficial · Congreso Nacional
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          <button
            onClick={() => setSubTab("buscador")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "buscador"
                ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Buscador Oficial BACN
          </button>
          <button
            onClick={() => setSubTab("watch")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "watch"
                ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            LexIA Watch (Git Normativo)
          </button>
          <button
            onClick={() => setSubTab("semantica")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "semantica"
                ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            Biblioteca Semántica
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 overflow-y-auto lex-scroll p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {subTab === "buscador" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <form
                onSubmit={handleSearch}
                className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4"
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Consulta normativa o artículo
                  </label>
                  <textarea
                    rows={4}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ej. Código Civil Art. 726 pacto comisorio o Ley 6380/2019 IVA servicios digitales"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-700"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Profundidad de verificación web
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSearchMode("rapida")}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        searchMode === "rapida"
                          ? "border-red-700 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400"
                          : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                      }`}
                    >
                      Consulta Directa
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchMode("profunda")}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        searchMode === "profunda"
                          ? "border-red-700 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400"
                          : "border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                      }`}
                    >
                      Investigación Autónoma
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white transition-colors"
                >
                  {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  {loading ? "Verificando en fuentes vigentes..." : "Buscar y Verificar Norma"}
                </button>
              </form>

              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Consultas frecuentes en Paraguay
                </div>
                {[
                  "Constitución Nacional 1992 Art. 134 Amparo Constitucional",
                  "Ley 6480/2020 Empresas por Acciones Simplificadas (EAS) requisitos",
                  "Código del Trabajo Ley 213/93 Art. 91 indemnización por despido",
                  "Ley 6534/2020 Protección de Datos Personales Crediticios sanciones",
                ].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setQuery(preset)}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{preset}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 min-h-[460px] flex flex-col">
                {progressSteps.length > 0 && (
                  <div className="mb-4 pb-3 border-b border-zinc-200 dark:border-zinc-800 space-y-1">
                    {progressSteps.map((step, i) => (
                      <div key={i} className="text-xs text-amber-700 dark:text-amber-400 font-mono-tabular">
                        • {step}
                      </div>
                    ))}
                  </div>
                )}

                {answer ? (
                  <div className="flex-1 space-y-4">
                    <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {answer}
                    </div>
                    <SourceCitations sources={sources} verifiedAt={verifiedAt} />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
                    <BookOpen className="w-8 h-8 text-red-700 dark:text-red-400" />
                    <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                      Búsqueda Normativa con Cita Oficial
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      Cada respuesta consulta en vivo la Biblioteca y Archivo Central del Congreso Nacional (bacn.gov.py), la Gaceta Oficial y el Poder Judicial, citando Ley N°, artículo, inciso y estado de vigencia.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "watch" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Normas Vigiladas
                  </h2>
                  <span className="text-xs text-zinc-500 font-mono-tabular">
                    {combinedWatchlist.length} activas
                  </span>
                </div>
                <div className="space-y-2">
                  {combinedWatchlist.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleSyncWatch(item.norma)}
                      className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                        selectedWatchNorma === item.norma
                          ? "border-red-700 bg-red-50/50 dark:bg-red-950/20"
                          : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.norma}
                        </span>
                        <span className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400">
                          {item.estado} · {item.ultimoCommit || "HEAD"}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">
                        {item.titulo}
                      </div>
                      {uid && !item.id.startsWith("w-default-") && (
                        <div className="mt-2 flex justify-end">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteWatchItem(item.id);
                            }}
                            className="text-xs text-zinc-400 hover:text-red-600 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Quitar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {uid && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newNorma.trim() || !newTitulo.trim()) return;
                      await onAddWatchItem({
                        norma: newNorma,
                        titulo: newTitulo,
                        estado: "Vigente",
                        fuenteOficial: "bacn.gov.py",
                        ultimoCommit: "HEAD",
                        resumenCambio: "Agregada a vigilancia legislativa",
                      });
                      setNewNorma("");
                      setNewTitulo("");
                    }}
                    className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2"
                  >
                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Agregar ley al Watch
                    </div>
                    <input
                      value={newNorma}
                      onChange={(e) => setNewNorma(e.target.value)}
                      placeholder="Ley N° (ej. Ley N° 7050/2023)"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                    <input
                      value={newTitulo}
                      onChange={(e) => setNewTitulo(e.target.value)}
                      placeholder="Título descriptivo"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    >
                      <Plus className="w-3.5 h-3.5" /> Vigilar Norma
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-red-700 dark:text-red-400" />
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Historial Git: {selectedWatchNorma}
                    </span>
                  </div>
                  <button
                    onClick={() => handleSyncWatch(selectedWatchNorma)}
                    disabled={watchSyncing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${watchSyncing ? "animate-spin" : ""}`} />
                    {watchSyncing ? "Sincronizando web..." : "Sincronizar desde BACN / Gaceta"}
                  </button>
                </div>

                <div className="space-y-3">
                  {watchCommits.map((c, idx) => (
                    <div
                      key={c.sha + idx}
                      className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                          <GitCommit className="w-3.5 h-3.5" /> {c.sha}
                        </span>
                        <span className="text-zinc-500 font-mono-tabular">
                          {c.fecha} · {c.autor}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {c.mensaje}
                      </div>
                      <pre className="text-xs font-mono-tabular whitespace-pre-wrap p-2.5 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {c.diffResumen}
                      </pre>
                    </div>
                  ))}
                </div>

                <SourceCitations sources={watchSources} />
              </div>
            </div>
          </div>
        )}

        {subTab === "semantica" && (
          <div className="max-w-5xl mx-auto space-y-5">
            <form
              onSubmit={handleSemanticSearch}
              className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap gap-3 items-center"
            >
              <input
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="Describe la cláusula o supuesto jurídico para emparejamiento vectorial (gemini-embedding-2)..."
                className="flex-1 min-w-[260px] px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={semanticLoading}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                <Sparkles className="w-4 h-4" />
                {semanticLoading ? "Calculando similitud..." : "Buscar por Similitud"}
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {semanticMatches.map((item) => (
                <div
                  key={item.id}
                  className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                      <span>{item.categoria}</span>
                      {item.score > 0 && (
                        <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                          Similitud {(item.score * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.titulo}
                    </h3>
                    <div className="text-xs font-mono-tabular text-red-700 dark:text-red-400">
                      {item.normaBase}
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {item.texto}
                    </p>
                  </div>
                  <button
                    onClick={() => onInsertClauseToEditor(item.texto, item.titulo)}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-red-700 text-zinc-800 dark:text-zinc-200"
                  >
                    Insertar en Editor Paginado <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
