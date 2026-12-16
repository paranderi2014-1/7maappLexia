import React, { useState } from "react";
import { Calendar, Calculator, RefreshCw } from "lucide-react";
import { SourceCitations } from "../components/SourceCitations";
import type { GroundedSource } from "../types/legal";

export const PlazosView: React.FC = () => {
  const [codigo, setCodigo] = useState("Código Procesal Civil (Ley 1337/88)");
  const [actoProcesal, setActoProcesal] = useState("Contestación de demanda ordinaria (18 días hábiles)");
  const [fechaNotificacion, setFechaNotificacion] = useState(() => new Date().toISOString().slice(0, 10));
  const [diasPlazo, setDiasPlazo] = useState(18);
  const [circunscripcion, setCircunscripcion] = useState("Capital (Asunción)");
  const [loading, setLoading] = useState(false);
  const [calculation, setCalculation] = useState("");
  const [sources, setSources] = useState<GroundedSource[]>([]);
  const [verifiedAt, setVerifiedAt] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  // Laboral calculator state
  const [salarioMensual, setSalarioMensual] = useState(3500000);
  const [aniosAntiguedad, setAniosAntiguedad] = useState(4);
  const [sinPreaviso, setSinPreaviso] = useState(true);

  const jornalDiario = salarioMensual / 30;
  const diasPreaviso = aniosAntiguedad <= 1 ? 30 : aniosAntiguedad <= 5 ? 45 : aniosAntiguedad <= 10 ? 60 : 90;
  const montoPreaviso = sinPreaviso ? Math.round(jornalDiario * diasPreaviso) : 0;
  const montoIndemnizacion = Math.round(jornalDiario * 15 * aniosAntiguedad);
  const totalEstimado = montoPreaviso + montoIndemnizacion;

  const formatGs = (n: number) => new Intl.NumberFormat("es-PY").format(n) + " Gs.";

  const handleCalculateDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/deadlines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo,
          actoProcesal,
          fechaNotificacion,
          diasPlazo,
          circunscripcion,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error calculando plazo");
      setCalculation(data.calculation);
      setSources(data.sources || []);
      setVerifiedAt(data.verifiedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de red");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
          Motor de Plazos Procesales y Cálculos Jurídicos
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Verificación web de Acordadas CSJ, feriados, Feria Judicial de enero y plazo de gracia 09:00 hs (Art. 145 CPC)
        </p>
      </div>

      <div className="flex-1 overflow-y-auto lex-scroll p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleCalculateDeadline}
              className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Calendar className="w-4 h-4 text-red-700 dark:text-red-400" />
                Cómputo de Plazo Procesal Verificado
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Código / Fuero</label>
                <select
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="Código Procesal Civil (Ley 1337/88)">Código Procesal Civil (Ley 1337/88)</option>
                  <option value="Código Procesal Penal (Ley 1286/98)">Código Procesal Penal (Ley 1286/98)</option>
                  <option value="Código Procesal del Trabajo (Ley 742/61)">Código Procesal del Trabajo (Ley 742/61)</option>
                  <option value="Contencioso-Administrativo (Ley 1462/35)">Contencioso-Administrativo (Ley 1462/35)</option>
                  <option value="Código de la Niñez y Adolescencia (Ley 1680/01)">Niñez y Adolescencia (Ley 1680/01)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Acto o Resolución Notificada</label>
                <input
                  value={actoProcesal}
                  onChange={(e) => setActoProcesal(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-500">Fecha de Notificación</label>
                  <input
                    type="date"
                    value={fechaNotificacion}
                    onChange={(e) => setFechaNotificacion(e.target.value)}
                    className="w-full mt-1 px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-500">Días de Plazo</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={diasPlazo}
                    onChange={(e) => setDiasPlazo(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Circunscripción Judicial</label>
                <select
                  value={circunscripcion}
                  onChange={(e) => setCircunscripcion(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="Capital (Asunción)">Capital (Asunción)</option>
                  <option value="Central (San Lorenzo / Luque)">Central (San Lorenzo / Luque)</option>
                  <option value="Alto Paraná (Ciudad del Este)">Alto Paraná (Ciudad del Este)</option>
                  <option value="Itapúa (Encarnación)">Itapúa (Encarnación)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                {loading ? "Verificando feriados y acordadas..." : "Calcular Vencimiento Oficial"}
              </button>
            </form>

            {/* Quick Laboral Liquidación */}
            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Calculator className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                Estimador Indemnización Laboral (Arts. 87 y 91 CT)
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-500">Salario mensual (Gs.)</label>
                  <input
                    type="number"
                    step="100000"
                    value={salarioMensual}
                    onChange={(e) => setSalarioMensual(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-500">Años de antigüedad</label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={aniosAntiguedad}
                    onChange={(e) => setAniosAntiguedad(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={sinPreaviso}
                  onChange={(e) => setSinPreaviso(e.target.checked)}
                  className="accent-red-700"
                />
                Incluir omisión de preaviso ({diasPreaviso} días · Art. 87 CT)
              </label>
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular space-y-1">
                <div className="flex justify-between">
                  <span>Preaviso:</span>
                  <span>{formatGs(montoPreaviso)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Indemnización (15 días/año):</span>
                  <span>{formatGs(montoIndemnizacion)}</span>
                </div>
                <div className="flex justify-between font-semibold text-red-700 dark:text-red-400 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                  <span>Subtotal Base:</span>
                  <span>{formatGs(totalEstimado)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 min-h-[480px] flex flex-col">
              {calculation ? (
                <div className="flex-1 space-y-4">
                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {calculation}
                  </div>
                  <SourceCitations sources={sources} verifiedAt={verifiedAt} />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-12">
                  <Calendar className="w-8 h-8 text-red-700 dark:text-red-400" />
                  <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                    Cómputo Exacto con Feriados y Acordadas CSJ
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Antes de mostrar el vencimiento, LexIAParaguay verifica en pj.gov.py y csj.gov.py los feriados nacionales, asuetos judiciales y la vigencia del plazo de gracia hasta las 09:00 hs.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
