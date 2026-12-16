import React, { useState } from "react";
import {
  Scale,
  FileText,
  History,
  Languages,
  CheckCircle2,
  GitCompare,
  Save,
  Download,
  RefreshCw,
  Shield,
  Wand2,
} from "lucide-react";
import { SourceCitations } from "../components/SourceCitations";
import type { DocVersion, GroundedSource, LegalDocumentRecord } from "../types/legal";

interface JurisprudenciaViewProps {
  uid?: string | null;
  authorName: string;
  documents: LegalDocumentRecord[];
  activeDocContent: string;
  setActiveDocContent: (v: string) => void;
  activeDocTitle: string;
  setActiveDocTitle: (v: string) => void;
  onSaveDocument: (
    idOrNull: string | null,
    docData: Omit<LegalDocumentRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
  ) => Promise<void>;
}

export const JurisprudenciaView: React.FC<JurisprudenciaViewProps> = ({
  uid,
  authorName,
  documents,
  activeDocContent,
  setActiveDocContent,
  activeDocTitle,
  setActiveDocTitle,
  onSaveDocument,
}) => {
  const [subTab, setSubTab] = useState<"jurisprudencia" | "editor">("jurisprudencia");

  // Jurisprudence search state
  const [jurisQuery, setJurisQuery] = useState("Acuerdo y Sentencia Sala Constitucional CSJ acción de inconstitucionalidad mora o prescripción laboral");
  const [jurisLoading, setJurisLoading] = useState(false);
  const [jurisResult, setJurisResult] = useState("");
  const [jurisSources, setJurisSources] = useState<GroundedSource[]>([]);
  const [jurisVerifiedAt, setJurisVerifiedAt] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  // Paginated Editor state
  const [docId, setDocId] = useState<string | null>(null);
  const [docType, setDocType] = useState<LegalDocumentRecord["tipo"]>("Contrato");
  const [estadoFirma, setEstadoFirma] = useState<LegalDocumentRecord["estadoFirma"]>("Borrador");
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorOutput, setEditorOutput] = useState("");
  const [editorSources, setEditorSources] = useState<GroundedSource[]>([]);
  const [targetLang, setTargetLang] = useState("Inglés");
  const [redlineInstruction, setRedlineInstruction] = useState("");
  const [saving, setSaving] = useState(false);
  const [showReplayModal, setShowReplayModal] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);

  const [versions, setVersions] = useState<DocVersion[]>([
    {
      version: 1,
      timestamp: new Date(Date.now() - 3600_000).toISOString(),
      author: "Plantilla Playbook Paraguay",
      summary: "Borrador inicial con cláusulas base del Código Civil (Ley 1183/85)",
      content: activeDocContent,
      hash: "a4e91c8f",
    },
  ]);

  const handleSearchJuris = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!jurisQuery.trim() || jurisLoading) return;
    setJurisLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: jurisQuery, category: "jurisprudencia", thinking: "high" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al consultar pj.gov.py");
      setJurisResult(data.answer);
      setJurisSources(data.sources || []);
      setJurisVerifiedAt(data.verifiedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de consulta");
    } finally {
      setJurisLoading(false);
    }
  };

  const runEditorAssist = async (action: "review_clause" | "redline" | "translate" | "draft") => {
    if (!activeDocContent.trim() || editorLoading) return;
    setEditorLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/editor-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          text: activeDocContent,
          docType,
          targetLang,
          instruction: redlineInstruction,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error en asistente de editor");
      setEditorOutput(data.result);
      setEditorSources(data.sources || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error en editor");
    } finally {
      setEditorLoading(false);
    }
  };

  const commitNewVersion = async (summary: string) => {
    const hashBuffer = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(activeDocContent)
    );
    const hashHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 12);
    const nextVer: DocVersion = {
      version: versions.length + 1,
      timestamp: new Date().toISOString(),
      author: authorName,
      summary,
      content: activeDocContent,
      hash: hashHex,
    };
    setVersions((prev) => [...prev, nextVer]);
    setReplayIndex(versions.length);

    if (uid) {
      setSaving(true);
      try {
        await onSaveDocument(docId, {
          titulo: activeDocTitle,
          tipo: docType,
          contenido: activeDocContent,
          version: nextVer.version,
          estadoFirma,
          fuentesCitadas: editorSources.map((s) => s.url).slice(0, 20),
          hashSha256: hashHex,
        });
      } finally {
        setSaving(false);
      }
    }
  };

  // Split document into clauses and A4 pages (approx 1800 chars per page)
  const clauses = activeDocContent
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter(Boolean);

  const pages: string[][] = [];
  let current: string[] = [];
  let charCount = 0;
  for (const cl of clauses) {
    if (charCount + cl.length > 1800 && current.length > 0) {
      pages.push(current);
      current = [cl];
      charCount = cl.length;
    } else {
      current.push(cl);
      charCount += cl.length;
    }
  }
  if (current.length > 0 || pages.length === 0) pages.push(current);

  const exportTextFile = () => {
    const blob = new Blob([`${activeDocTitle}\n\n${activeDocContent}`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeDocTitle.replace(/\s+/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* Header bar */}
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Jurisprudencia CSJ y Editor Paginado por Cláusulas
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Fallos de pj.gov.py · Revisión por cláusulas, Redline, Traducción, Replay y Blame
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          <button
            onClick={() => setSubTab("jurisprudencia")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "jurisprudencia"
                ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                : "text-zinc-600 dark:text-zinc-300"
            }`}
          >
            Jurisprudencia CSJ (pj.gov.py)
          </button>
          <button
            onClick={() => setSubTab("editor")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === "editor"
                ? "bg-white dark:bg-zinc-950 text-red-700 dark:text-red-400 shadow-sm"
                : "text-zinc-600 dark:text-zinc-300"
            }`}
          >
            Editor Paginado y Redline
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto lex-scroll p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {subTab === "jurisprudencia" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-4">
              <form
                onSubmit={handleSearchJuris}
                className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4"
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Búsqueda de Acuerdos, Sentencias y Acordadas CSJ
                  </label>
                  <textarea
                    rows={4}
                    value={jurisQuery}
                    onChange={(e) => setJurisQuery(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={jurisLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                >
                  {jurisLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scale className="w-4 h-4" />}
                  {jurisLoading ? "Consultando pj.gov.py..." : "Buscar Jurisprudencia Oficial"}
                </button>
              </form>

              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Salas y Acordadas rápidas
                </div>
                {[
                  "Acordada CSJ N° 1107/2016 y expediente judicial electrónico en Paraguay",
                  "Sala Civil CSJ criterio sobre daño moral y responsabilidad extracontractual",
                  "Sala Constitucional CSJ acción de inconstitucionalidad contra resoluciones administrativas",
                  "Sala Penal CSJ recurso de casación y plazos de duración máxima del proceso Art. 136 CPP",
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => setJurisQuery(q)}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 min-h-[460px] flex flex-col">
                {jurisResult ? (
                  <div className="flex-1 space-y-4">
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {jurisResult}
                    </div>
                    <SourceCitations sources={jurisSources} verifiedAt={jurisVerifiedAt} />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
                    <Scale className="w-8 h-8 text-red-700 dark:text-red-400" />
                    <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                      Precedentes Judiciales Verificados
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Consulta fallos de la Corte Suprema de Justicia (pj.gov.py / csj.gov.py), Tribunales de Apelación y Acordadas vigentes con enlaces oficiales.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "editor" && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Left: Paginated Document & Toolbar */}
            <div className="xl:col-span-7 space-y-4">
              <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={activeDocTitle}
                    onChange={(e) => setActiveDocTitle(e.target.value)}
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-sm font-semibold rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    {["Contrato", "Demanda", "Dictamen", "Poder", "Recurso", "Acta", "Otros"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    value={estadoFirma}
                    onChange={(e) => setEstadoFirma(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="Borrador">Borrador</option>
                    <option value="Firma Electrónica Ley 6822">Firma Electrónica Ley 6822/2021</option>
                    <option value="Ante Escribano">Ante Escribano Público</option>
                  </select>
                </div>

                {/* Action Toolbar */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    onClick={() => runEditorAssist("review_clause")}
                    disabled={editorLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-red-700 hover:bg-red-800 text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Revisar Cláusulas
                  </button>
                  <button
                    onClick={() => runEditorAssist("redline")}
                    disabled={editorLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <GitCompare className="w-3.5 h-3.5" /> Redline
                  </button>
                  <button
                    onClick={() => runEditorAssist("draft")}
                    disabled={editorLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> Redactar Completo
                  </button>
                  <button
                    onClick={() => runEditorAssist("translate")}
                    disabled={editorLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Languages className="w-3.5 h-3.5" /> Traducir ({targetLang})
                  </button>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="px-2 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  >
                    <option value="Inglés">Inglés</option>
                    <option value="Guaraní Jurídico">Guaraní Jurídico</option>
                    <option value="Portugués">Portugués</option>
                  </select>
                  <button
                    onClick={() => setShowReplayModal((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <History className="w-3.5 h-3.5" /> Replay / Blame ({versions.length})
                  </button>
                  <button
                    onClick={() => commitNewVersion("Revisión manual en editor paginado")}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? "Guardando..." : "Guardar Versión"}
                  </button>
                  <button
                    onClick={exportTextFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700"
                  >
                    <Download className="w-3.5 h-3.5" /> Exportar
                  </button>
                </div>

                {documents.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 text-xs text-zinc-500">
                    <span>Documentos guardados:</span>
                    {documents.slice(0, 4).map((d) => (
                      <button
                        key={d.id}
                        onClick={() => {
                          setDocId(d.id);
                          setActiveDocTitle(d.titulo);
                          setActiveDocContent(d.contenido);
                          setDocType(d.tipo);
                          setEstadoFirma(d.estadoFirma);
                        }}
                        className="underline hover:text-red-700"
                      >
                        {d.titulo} (v{d.version})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Paginated A4 Sheet + Live Clause Editor */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    Fuente Editable (separar cláusulas con doble salto de línea)
                  </div>
                  <textarea
                    rows={20}
                    value={activeDocContent}
                    onChange={(e) => setActiveDocContent(e.target.value)}
                    className="w-full p-4 text-xs font-mono-tabular leading-relaxed rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                    <span>Vista Paginada A4 ({pages.length} {pages.length === 1 ? "foja" : "fojas"})</span>
                    <span className="font-mono-tabular">{estadoFirma}</span>
                  </div>
                  <div className="space-y-4 max-h-[460px] overflow-y-auto lex-scroll pr-1">
                    {pages.map((pageClauses, pIdx) => (
                      <div
                        key={pIdx}
                        className="legal-page-sheet p-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono-tabular text-zinc-500">
                          <span>{activeDocTitle}</span>
                          <span>Foja {pIdx + 1} / {pages.length}</span>
                        </div>
                        {pageClauses.map((clause, cIdx) => (
                          <div
                            key={cIdx}
                            className="p-2.5 rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 transition-colors"
                          >
                            <div className="text-[10px] font-mono-tabular text-amber-700 dark:text-amber-400 mb-1">
                              CLÁUSULA {cIdx + 1} · {clause.split(/\s+/).length} palabras
                            </div>
                            <p className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                              {clause}
                            </p>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Clause Analysis / Redline / Replay & Blame */}
            <div className="xl:col-span-5 space-y-4">
              {showReplayModal && (
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Replay, Blame e Historial de Versiones
                    </span>
                    <span className="text-xs font-mono-tabular text-zinc-500">
                      v{versions[replayIndex]?.version || 1} / {versions.length}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, versions.length - 1)}
                    value={replayIndex}
                    onChange={(e) => setReplayIndex(Number(e.target.value))}
                    className="w-full accent-red-700"
                  />
                  {versions[replayIndex] && (
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs">
                      <div className="font-mono-tabular text-red-700 dark:text-red-400">
                        SHA-256: {versions[replayIndex].hash} · Autor (Blame): {versions[replayIndex].author}
                      </div>
                      <div className="text-zinc-500">
                        {new Date(versions[replayIndex].timestamp).toLocaleString("es-PY")} — {versions[replayIndex].summary}
                      </div>
                      <button
                        onClick={() => setActiveDocContent(versions[replayIndex].content)}
                        className="mt-1 px-2.5 py-1 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-medium"
                      >
                        Restaurar esta versión al editor
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 min-h-[420px] flex flex-col">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    <FileText className="w-4 h-4 text-red-700 dark:text-red-400" />
                    Análisis por Cláusulas y Redline Verificado
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                    <Shield className="w-3.5 h-3.5" /> Playbook PY
                  </span>
                </div>

                <input
                  value={redlineInstruction}
                  onChange={(e) => setRedlineInstruction(e.target.value)}
                  placeholder="Instrucción opcional de redline (ej. adaptar a Ley 6822/2021 y fuero Asunción)..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />

                {editorLoading ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 gap-2 py-16">
                    <RefreshCw className="w-4 h-4 animate-spin text-red-700" />
                    Verificando normas vigentes en bacn.gov.py y pj.gov.py...
                  </div>
                ) : editorOutput ? (
                  <div className="flex-1 space-y-3 overflow-y-auto lex-scroll max-h-[420px]">
                    <div className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {editorOutput}
                    </div>
                    <SourceCitations sources={editorSources} />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-zinc-500 dark:text-zinc-400 py-16 space-y-2">
                    <p>
                      Haz clic en <strong>Revisar Cláusulas</strong>, <strong>Redline</strong> o <strong>Traducir</strong> para auditar el documento en tiempo real frente al Derecho Paraguayo vigente.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
