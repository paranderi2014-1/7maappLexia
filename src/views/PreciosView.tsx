import React, { useState } from "react";
import { Shield, Lock, Users, Check, KeyRound } from "lucide-react";
import type { AuditLogRecord, UserProfileData } from "../types/legal";

interface PreciosViewProps {
  profile: UserProfileData | null;
  auditLogs: AuditLogRecord[];
}

const PLANS = [
  {
    name: "Free",
    audience: "Para estudiantes y consultas puntuales",
    priceGs: "0 Gs./mes",
    priceUsd: "USD 0",
    limits: "25 consultas web/mes · 31 herramientas PDF/texto · 1 expediente",
    features: [
      "Búsqueda en bacn.gov.py y pj.gov.py",
      "31 herramientas documentales locales",
      "Cálculo básico de plazos CPC/CPT",
      "Política de cero retención (store=false)",
    ],
  },
  {
    name: "Plus",
    audience: "Para abogados independientes iniciales",
    priceGs: "185.000 Gs./mes + IVA",
    priceUsd: "USD 24",
    limits: "250 consultas/mes · 15 expedientes · 5 normas Watch",
    features: [
      "Editor paginado por cláusulas y Redline",
      "LexIA Watch Paraguay (Git normativo)",
      "Main Agent + 6 Sub-Agentes jurídicos",
      "Exportación Word y PDF A4 foliado",
    ],
  },
  {
    name: "Individual",
    audience: "Para litigantes y escribanos de ejercicio pleno",
    priceGs: "390.000 Gs./mes + IVA",
    priceUsd: "USD 49",
    limits: "Consultas ilimitadas · 100 expedientes · Live Voz",
    features: [
      "Consultas por Voz Live API y transcripción",
      "Facturación Gs. con IVA 10% y Timbrado DNIT",
      "Firma electrónica Ley 6822/2021 + Escribano",
      "Portal del Cliente y Cuestionarios Intake",
    ],
  },
  {
    name: "Firm starter",
    audience: "Para estudios jurídicos de hasta 10 profesionales",
    priceGs: "1.450.000 Gs./mes + IVA",
    priceUsd: "USD 185",
    limits: "10 asientos RBAC · Expedientes ilimitados · API + MCP",
    features: [
      "Roles Socio, Abogado, Pasante y Cliente",
      "Bitácora inmutable de auditoría",
      "API REST 200 operaciones + MCP completo",
      "Complementos Word, Outlook, Chrome y Android",
    ],
  },
  {
    name: "Enterprise",
    audience: "Para grandes firmas, bancos y gerencias legales",
    priceGs: "A medida (SIFEN / SSO)",
    priceUsd: "Custom",
    limits: "Asientos ilimitados · SLA 99.9% · Clúster dedicado",
    features: [
      "Cero retención contractual + AES-256-GCM dedicado",
      "Cumplimiento auditado Ley 6534/2020 y SEPRELAD",
      "Playbook interno personalizado del estudio",
      "Soporte jurídico-técnico 24/7 en Asunción",
    ],
  },
];

const ROLES_MATRIX = [
  { role: "Socio", expedientes: "Lectura / Escritura / Archivo", documentos: "Aprobar / Protocolizar", facturacion: "Emitir / Anular", auditoria: "Acceso total" },
  { role: "Abogado", expedientes: "Lectura / Escritura", documentos: "Redactar / Redline / Ley 6822", facturacion: "Registrar horas / Borradores", auditoria: "Propios" },
  { role: "Pasante", expedientes: "Lectura / Actuaciones", documentos: "Borradores (sin firma)", facturacion: "Registrar horas", auditoria: "Sin acceso" },
  { role: "Cliente", expedientes: "Solo Portal asignado", documentos: "Lectura compartida / Firma", facturacion: "Ver estado de cuenta", auditoria: "Sin acceso" },
];

export const PreciosView: React.FC<PreciosViewProps> = ({ profile, auditLogs }) => {
  const [subTab, setSubTab] = useState<"planes" | "seguridad" | "roles">("planes");
  const [aesSample, setAesSample] = useState("Contrato Confidencial Art. 147 Código Penal Paraguay");
  const [aesResult, setAesResult] = useState<any>(null);

  const runAesDemo = async () => {
    const res = await fetch("/api/security/aes256-verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: aesSample }),
    });
    setAesResult(await res.json());
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      <div className="shrink-0 px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50 leading-tight">
            Planes, Seguridad Jurídica, Roles y Auditoría
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Free, Plus, Individual, Firm starter y Enterprise · Cero retención, AES-256, Secreto Profesional y Ley 6534/2020
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
          {[
            ["planes", "Planes y Precios"],
            ["seguridad", "Seguridad y Ley 6534/2020"],
            ["roles", "Roles, Permisos y Auditoría"],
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
        {subTab === "planes" && (
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {PLANS.map((plan) => {
              const isCurrent = profile?.plan === plan.name;
              return (
                <div
                  key={plan.name}
                  className={`p-5 rounded-xl border flex flex-col justify-between gap-4 bg-white dark:bg-zinc-900 ${
                    plan.name === "Individual"
                      ? "border-red-700 dark:border-red-500"
                      : "border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400">
                        {isCurrent ? "PLAN ACTUAL" : plan.priceUsd}
                      </div>
                      <h2 className="font-display text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
                        {plan.name}
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">{plan.audience}</p>
                    </div>
                    <div className="text-base font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                      {plan.priceGs}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-zinc-500 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                      {plan.limits}
                    </div>
                    <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    className={`w-full py-2 text-xs font-semibold rounded-lg transition-colors ${
                      plan.name === "Individual"
                        ? "bg-red-700 hover:bg-red-800 text-white"
                        : "border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {plan.name === "Enterprise" ? "Solicitar Propuesta" : `Seleccionar ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {subTab === "seguridad" && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: "Cero Retención en Modelos IA",
                  norma: "Política técnica store: false",
                  desc: "Todas las consultas jurídicas, redlines y dictados se envían con store: false para impedir almacenamiento persistente en servidores de inferencia y entrenamiento.",
                },
                {
                  title: "Cifrado AES-256-GCM y TLS 1.3",
                  norma: "Estándar criptográfico bancario/legal",
                  desc: "Cifrado autenticado en reposo AES-256-GCM con verificación SHA-256 y transporte TLS 1.3 obligatorio en todas las rutas REST y WebSockets.",
                },
                {
                  title: "Secreto Profesional Garantizado",
                  norma: "Art. 36 Constitución Nacional · Art. 147 Código Penal",
                  desc: "Aislamiento estricto por UID propietario en Firestore, PII separado en subcolecciones privadas y procesamiento local para las 31 herramientas.",
                },
                {
                  title: "Protección de Datos Personales",
                  norma: "Ley N° 6534/2020 (Paraguay)",
                  desc: "Anonimizador de C.I./RUC, trazabilidad de consentimiento informado en Intake, derechos ARCO y limpieza de metadatos de PDFs.",
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    <Shield className="w-4 h-4 text-red-700 dark:text-red-400" />
                    {card.title}
                  </div>
                  <div className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400">
                    {card.norma}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="w-4 h-4 text-red-700" /> Verificación Técnica en Vivo: Cifrado AES-256-GCM
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={aesSample}
                  onChange={(e) => setAesSample(e.target.value)}
                  className="flex-1 min-w-[260px] px-3 py-2 text-xs font-mono-tabular rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <button
                  onClick={runAesDemo}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white"
                >
                  Cifrar con AES-256-GCM
                </button>
              </div>
              {aesResult && (
                <pre className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-tabular overflow-x-auto">
                  {JSON.stringify(aesResult, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        {subTab === "roles" && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Users className="w-4 h-4 text-red-700" /> Matriz de Roles y Permisos (RBAC Firestore)
                </div>
                {profile && (
                  <span className="text-xs font-mono-tabular text-amber-700 dark:text-amber-400">
                    Tu rol activo: {profile.role.toUpperCase()}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-2 pr-4">Rol</th>
                      <th className="py-2 pr-4">Expedientes</th>
                      <th className="py-2 pr-4">Editor y Firmas</th>
                      <th className="py-2 pr-4">Facturación Gs.</th>
                      <th className="py-2">Auditoría</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {ROLES_MATRIX.map((r) => (
                      <tr key={r.role}>
                        <td className="py-2.5 pr-4 font-semibold">{r.role}</td>
                        <td className="py-2.5 pr-4">{r.expedientes}</td>
                        <td className="py-2.5 pr-4">{r.documentos}</td>
                        <td className="py-2.5 pr-4">{r.facturacion}</td>
                        <td className="py-2.5">{r.auditoria}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="w-4 h-4 text-red-700" /> Bitácora Inmutable de Auditoría ({auditLogs.length})
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">
                  Inicia sesión y realiza operaciones sobre clientes, expedientes o documentos para registrar eventos inmutables en audit_logs.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs font-mono-tabular max-h-[260px] overflow-y-auto lex-scroll">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="py-2 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-semibold text-red-700 dark:text-red-400">{log.accion}</span>{" "}
                        <span>· {log.entidad}</span>{" "}
                        <span className="text-zinc-500">{log.detalle}</span>
                      </div>
                      <span className="text-zinc-400 shrink-0">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString("es-PY") : "Reciente"}
                      </span>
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
