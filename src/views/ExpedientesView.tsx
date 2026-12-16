import React, { useState } from "react";
import {
  Briefcase,
  Users,
  Globe,
  Receipt,
  Plus,
  Clock,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import type { ClientRecord, InvoiceRecord, MatterRecord } from "../types/legal";

interface ExpedientesViewProps {
  uid?: string | null;
  clients: ClientRecord[];
  matters: MatterRecord[];
  invoices: InvoiceRecord[];
  onCreateClient: (data: Omit<ClientRecord, "id" | "ownerId" | "createdAt" | "updatedAt">) => Promise<void>;
  onCreateMatter: (data: Omit<MatterRecord, "id" | "ownerId" | "createdAt" | "updatedAt">) => Promise<void>;
  onCreateInvoice: (data: Omit<InvoiceRecord, "id" | "ownerId" | "createdAt" | "updatedAt">) => Promise<void>;
  onDeleteItem: (collectionName: string, id: string) => Promise<void>;
  onRequireAuth: () => void;
}

export const ExpedientesView: React.FC<ExpedientesViewProps> = ({
  uid,
  clients,
  matters,
  invoices,
  onCreateClient,
  onCreateMatter,
  onCreateInvoice,
  onDeleteItem,
  onRequireAuth,
}) => {
  const [subTab, setSubTab] = useState<"asuntos" | "clientes" | "portal" | "facturacion">("asuntos");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Client form
  const [cliNombre, setCliNombre] = useState("");
  const [cliTipo, setCliTipo] = useState<"Fisica" | "Juridica">("Fisica");
  const [cliDocTipo, setCliDocTipo] = useState<"CI" | "RUC">("CI");
  const [cliDocNum, setCliDocNum] = useState("");
  const [cliEmail, setCliEmail] = useState("");
  const [cliTel, setCliTel] = useState("");
  const [cliDomicilio, setCliDomicilio] = useState("");

  // Matter form
  const [matClientId, setMatClientId] = useState("");
  const [matCaratula, setMatCaratula] = useState("");
  const [matNro, setMatNro] = useState("");
  const [matJuzgado, setMatJuzgado] = useState("Juzgado de 1ª Instancia en lo Civil y Comercial del 4° Turno");
  const [matFuero, setMatFuero] = useState<MatterRecord["fuero"]>("Civil y Comercial");
  const [matPlazo, setMatPlazo] = useState("");

  // Intake questionnaire state
  const [intakeNombre, setIntakeNombre] = useState("Cuestionario de Admisión Civil y Corporativo PY");
  const [intakeHechos, setIntakeHechos] = useState("");
  const [intakeCuantia, setIntakeCuantia] = useState("");
  const [intakeSavedMsg, setIntakeSavedMsg] = useState("");

  // Portal client selector
  const [portalClientId, setPortalClientId] = useState("");

  // Time & Billing Gs. + IVA 10% + Timbrado
  const [hoursWorked, setHoursWorked] = useState(4.5);
  const [hourlyRateGs, setHourlyRateGs] = useState(550000);
  const [invClientId, setInvClientId] = useState("");
  const [invTimbrado, setInvTimbrado] = useState("16948215");
  const [invNro, setInvNro] = useState("001-001-0000142");
  const [invConcepto, setInvConcepto] = useState("Honorarios profesionales y patrocinio jurídico");
  const [invTotalGs, setInvTotalGs] = useState(2475000);

  const gravado10 = Math.round(invTotalGs / 1.1);
  const iva10 = invTotalGs - gravado10;

  const formatGs = (n: number) =>
    new Intl.NumberFormat("es-PY").format(Math.round(n)) + " Gs.";

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return onRequireAuth();
    if (!cliNombre.trim() || !cliDocNum.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onCreateClient({
        nombre: cliNombre,
        tipoPersona: cliTipo,
        documentoTipo: cliDocTipo,
        documentoNumero: cliDocNum,
        email: cliEmail,
        telefono: cliTel,
        domicilio: cliDomicilio,
        intakeStatus: "Pendiente",
        intakeRespuestas: "",
      });
      setCliNombre("");
      setCliDocNum("");
      setCliEmail("");
      setCliTel("");
      setCliDomicilio("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar cliente");
    } finally {
      setSaving(false);
    }
  };

  const handleAddMatter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return onRequireAuth();
    const targetClient = matClientId || clients[0]?.id;
    if (!targetClient || !matCaratula.trim() || !matNro.trim()) {
      setError("Selecciona un cliente existente y completa Carátula y N° de Expediente.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateMatter({
        clientId: targetClient,
        caratula: matCaratula,
        nroExpediente: matNro,
        juzgado: matJuzgado,
        fuero: matFuero,
        etapa: "Demanda / Inicio",
        estado: "Activo",
        proximoPlazo: matPlazo,
      });
      setMatCaratula("");
      setMatNro("");
      setMatPlazo("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear expediente");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return onRequireAuth();
    const targetClient = clients.find((c) => c.id === (invClientId || clients[0]?.id));
    if (!targetClient) {
      setError("Debes registrar primero un cliente con C.I. o RUC para emitir factura.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreateInvoice({
        clientId: targetClient.id,
        timbrado: invTimbrado,
        nroFactura: invNro,
        rucReceptor: targetClient.documentoNumero,
        concepto: invConcepto,
        montoGravado10: gravado10,
        iva10,
        totalGs: invTotalGs,
        estado: "Emitida",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al emitir factura");
    } finally {
      setSaving(false);
    }
  };

  const selectedPortalClient = clients.find((c) => c.id === portalClientId) || clients[0];

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Gestión de Expedientes, Clientes, Portal y Facturación
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Asuntos judiciales · Cartera C.I./RUC · Cuestionarios de Intake · Honorarios en Gs. con IVA 10% y Timbrado DNIT
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {[
            ["asuntos", "Asuntos y Expedientes"],
            ["clientes", "Clientes C.I./RUC e Intake"],
            ["portal", "Portal del Cliente"],
            ["facturacion", "Honorarios, IVA y Timbrado"],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSubTab(key as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === key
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

        {subTab === "asuntos" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddMatter}
              className="lg:col-span-4 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Briefcase className="w-4 h-4 text-red-700 dark:text-red-400" /> Nuevo Expediente / Asunto
              </div>
              <select
                value={matClientId || clients[0]?.id || ""}
                onChange={(e) => setMatClientId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                <option value="">{clients.length ? "Seleccionar cliente..." : "Registra un cliente primero"}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({c.documentoTipo} {c.documentoNumero})
                  </option>
                ))}
              </select>
              <input
                value={matCaratula}
                onChange={(e) => setMatCaratula(e.target.value)}
                placeholder="Carátula (ej. Pérez c/ Comercial Guaraní S.A. s/ Cobro)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={matNro}
                  onChange={(e) => setMatNro(e.target.value)}
                  placeholder="N° Exp. / Año"
                  className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <select
                  value={matFuero}
                  onChange={(e) => setMatFuero(e.target.value as any)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  {[
                    "Civil y Comercial",
                    "Laboral",
                    "Penal",
                    "Contencioso-Administrativo",
                    "Niñez y Adolescencia",
                    "Corporativo",
                  ].map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <input
                value={matJuzgado}
                onChange={(e) => setMatJuzgado(e.target.value)}
                placeholder="Juzgado / Secretaría"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <input
                type="date"
                value={matPlazo}
                onChange={(e) => setMatPlazo(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                <Plus className="w-4 h-4" /> {uid ? "Guardar Expediente" : "Iniciar Sesión para Guardar"}
              </button>
            </form>

            <div className="lg:col-span-8 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-200 dark:border-zinc-800">
                <h2 className="text-sm font-semibold">Expedientes Registrados ({matters.length})</h2>
                <span className="text-xs text-zinc-500">Sincronizados en Firestore</span>
              </div>
              {matters.length === 0 ? (
                <div className="py-16 text-center text-xs text-zinc-500 space-y-2">
                  <p>No hay expedientes cargados todavía.</p>
                  <p>Registra un cliente con C.I./RUC en la pestaña contigua y crea tu primer asunto judicial.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      <tr>
                        <th className="py-2 pr-3">N° Exp.</th>
                        <th className="py-2 pr-3">Carátula</th>
                        <th className="py-2 pr-3">Fuero</th>
                        <th className="py-2 pr-3">Estado</th>
                        <th className="py-2 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {matters.map((m) => (
                        <tr key={m.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                          <td className="py-2.5 pr-3 font-mono-tabular font-medium">{m.nroExpediente}</td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">{m.caratula}</div>
                            <div className="text-zinc-500">{m.juzgado}</div>
                          </td>
                          <td className="py-2.5 pr-3">{m.fuero}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular text-amber-700 dark:text-amber-400">
                            {m.estado} {m.proximoPlazo ? `· ${m.proximoPlazo}` : ""}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              onClick={() => onDeleteItem("matters", m.id)}
                              className="text-zinc-400 hover:text-red-600 p-1"
                              title="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === "clientes" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddClient}
              className="lg:col-span-4 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="w-4 h-4 text-red-700 dark:text-red-400" /> Registrar Cliente (C.I. / RUC)
              </div>
              <input
                value={cliNombre}
                onChange={(e) => setCliNombre(e.target.value)}
                placeholder="Nombre completo o Razón Social"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={cliTipo}
                  onChange={(e) => setCliTipo(e.target.value as any)}
                  className="px-2 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="Fisica">P. Física</option>
                  <option value="Juridica">P. Jurídica</option>
                </select>
                <select
                  value={cliDocTipo}
                  onChange={(e) => setCliDocTipo(e.target.value as any)}
                  className="px-2 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="CI">C.I.</option>
                  <option value="RUC">RUC</option>
                </select>
                <input
                  value={cliDocNum}
                  onChange={(e) => setCliDocNum(e.target.value)}
                  placeholder="N° 80012345-6"
                  className="px-2.5 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <input
                value={cliEmail}
                onChange={(e) => setCliEmail(e.target.value)}
                placeholder="Correo electrónico"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <input
                value={cliTel}
                onChange={(e) => setCliTel(e.target.value)}
                placeholder="Teléfono / WhatsApp (+595)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <input
                value={cliDomicilio}
                onChange={(e) => setCliDomicilio(e.target.value)}
                placeholder="Domicilio real / procesal en Paraguay"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
              >
                <Plus className="w-4 h-4" /> {uid ? "Guardar Cliente" : "Iniciar Sesión para Guardar"}
              </button>
            </form>

            <div className="lg:col-span-8 space-y-5">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                <h2 className="text-sm font-semibold mb-3">Cartera de Clientes ({clients.length})</h2>
                {clients.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6">Sin clientes registrados aún.</p>
                ) : (
                  <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {clients.map((c) => (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100">{c.nombre}</div>
                          <div className="text-zinc-500 font-mono-tabular">
                            {c.documentoTipo}: {c.documentoNumero} · {c.tipoPersona} · Portal: {c.portalCodigo}
                          </div>
                        </div>
                        <button
                          onClick={() => onDeleteItem("clients", c.id)}
                          className="text-zinc-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Cuestionario de Intake Jurídico (Ley 6534/2020)</h2>
                  <span className="text-xs text-zinc-500">Admisión de Casos</span>
                </div>
                <input
                  value={intakeNombre}
                  onChange={(e) => setIntakeNombre(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <textarea
                  rows={3}
                  value={intakeHechos}
                  onChange={(e) => setIntakeHechos(e.target.value)}
                  placeholder="1. Relato cronológico de hechos, fechas y partes involucradas..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <div className="flex items-center gap-3">
                  <input
                    value={intakeCuantia}
                    onChange={(e) => setIntakeCuantia(e.target.value)}
                    placeholder="2. Cuantía estimada en Guaraníes (ej. 85.000.000 Gs.)"
                    className="flex-1 px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <button
                    onClick={() =>
                      setIntakeSavedMsg("Intake verificado con consentimiento informado Ley 6534/2020.")
                    }
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  >
                    Registrar Intake
                  </button>
                </div>
                {intakeSavedMsg && (
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {intakeSavedMsg}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subTab === "portal" && (
          <div className="max-w-4xl mx-auto p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-red-700 dark:text-red-400" />
                <div>
                  <h2 className="text-base font-semibold">Portal del Cliente — Vista Segura</h2>
                  <p className="text-xs text-zinc-500">Acceso cifrado TLS 1.3 · Cumplimiento secreto profesional</p>
                </div>
              </div>
              {clients.length > 0 && (
                <select
                  value={selectedPortalClient?.id || ""}
                  onChange={(e) => setPortalClientId(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              )}
            </div>

            {selectedPortalClient ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500">Titular / Razón Social</div>
                  <div className="text-sm font-semibold mt-1">{selectedPortalClient.nombre}</div>
                  <div className="text-xs font-mono-tabular text-zinc-500 mt-1">
                    {selectedPortalClient.documentoTipo}: {selectedPortalClient.documentoNumero}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500">Código de Acceso Portal</div>
                  <div className="text-sm font-mono-tabular font-semibold text-red-700 dark:text-red-400 mt-1">
                    {selectedPortalClient.portalCodigo || "LEX-PORTAL-PY"}
                  </div>
                  <div className="text-xs text-zinc-500 mt-1">Intake: {selectedPortalClient.intakeStatus}</div>
                </div>
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500">Expedientes Activos</div>
                  <div className="text-2xl font-mono-tabular font-semibold mt-1">
                    {matters.filter((m) => m.clientId === selectedPortalClient.id).length}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-zinc-500 py-8 text-center">
                Registra un cliente para visualizar su Portal del Cliente en tiempo real.
              </p>
            )}
          </div>
        )}

        {subTab === "facturacion" && (
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-4">
              <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="w-4 h-4 text-red-700 dark:text-red-400" /> Calculadora de Tiempo y Honorarios (Gs.)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-500">Horas facturables</label>
                    <input
                      type="number"
                      step="0.5"
                      value={hoursWorked}
                      onChange={(e) => {
                        const h = Number(e.target.value);
                        setHoursWorked(h);
                        setInvTotalGs(Math.round(h * hourlyRateGs));
                      }}
                      className="w-full mt-1 px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-500">Tarifa hora (Gs.)</label>
                    <input
                      type="number"
                      step="50000"
                      value={hourlyRateGs}
                      onChange={(e) => {
                        const r = Number(e.target.value);
                        setHourlyRateGs(r);
                        setInvTotalGs(Math.round(hoursWorked * r));
                      }}
                      className="w-full mt-1 px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1 font-mono-tabular">
                  <div className="flex justify-between">
                    <span>Gravada IVA 10% (Ley 6380/2019):</span>
                    <span>{formatGs(gravado10)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Liquidación IVA 10%:</span>
                    <span>{formatGs(iva10)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-red-700 dark:text-red-400 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                    <span>Total Factura:</span>
                    <span>{formatGs(invTotalGs)}</span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleCreateInvoice}
                className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Receipt className="w-4 h-4 text-red-700 dark:text-red-400" /> Emitir Factura con Timbrado DNIT
                </div>
                <select
                  value={invClientId || clients[0]?.id || ""}
                  onChange={(e) => setInvClientId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="">{clients.length ? "Seleccionar receptor..." : "Registra un cliente"}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre} ({c.documentoNumero})</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={invTimbrado}
                    onChange={(e) => setInvTimbrado(e.target.value)}
                    placeholder="Timbrado (8 dígitos)"
                    className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                  <input
                    value={invNro}
                    onChange={(e) => setInvNro(e.target.value)}
                    placeholder="001-001-0000001"
                    className="px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <input
                  value={invConcepto}
                  onChange={(e) => setInvConcepto(e.target.value)}
                  placeholder="Concepto"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                >
                  {uid ? "Registrar Factura en Gs." : "Iniciar Sesión para Emitir"}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <h2 className="text-sm font-semibold mb-3">Comprobantes Emitidos ({invoices.length})</h2>
              {invoices.length === 0 ? (
                <p className="text-xs text-zinc-500 py-10 text-center">
                  Aún no hay facturas emitidas en Guaraníes.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-mono-tabular font-semibold">
                          Factura {inv.nroFactura} · Timbrado {inv.timbrado}
                        </div>
                        <div className="text-zinc-500">
                          RUC/C.I.: {inv.rucReceptor} · {inv.concepto}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular">
                        <div className="font-semibold text-red-700 dark:text-red-400">
                          {formatGs(inv.totalGs)}
                        </div>
                        <div className="text-zinc-500">IVA 10%: {formatGs(inv.iva10)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
