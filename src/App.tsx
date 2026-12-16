import React, { useState, useEffect } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { Sun, Moon, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LeyesView } from "./views/LeyesView";
import { JurisprudenciaView } from "./views/JurisprudenciaView";
import { ExpedientesView } from "./views/ExpedientesView";
import { PlazosView } from "./views/PlazosView";
import { AsistenteView } from "./views/AsistenteView";
import { TramitesView } from "./views/TramitesView";
import { PreciosView } from "./views/PreciosView";
import { ContactoView } from "./views/ContactoView";
import {
  auth,
  testConnection,
  loginWithGoogle,
  logoutFirebase,
  ensureUserProfile,
  listUserCollection,
  createClientDoc,
  createMatterDoc,
  saveLegalDocumentDoc,
  createWatchItemDoc,
  createInvoiceDoc,
  deleteUserDoc,
  logAudit,
} from "./lib/firebase";
import type {
  NavSection,
  UserProfileData,
  ClientRecord,
  MatterRecord,
  LegalDocumentRecord,
  WatchItemRecord,
  InvoiceRecord,
  AuditLogRecord,
} from "./types/legal";

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: "leyes", label: "Leyes" },
  { id: "jurisprudencia", label: "Jurisprudencia" },
  { id: "expedientes", label: "Expedientes" },
  { id: "plazos", label: "Plazos" },
  { id: "asistente", label: "Asistente IA" },
  { id: "tramites", label: "Trámites" },
  { id: "precios", label: "Precios" },
  { id: "contacto", label: "Contacto" },
];

const INITIAL_CONTRACT_TEXT = `CONTRATO DE PRESTACIÓN DE SERVICIOS PROFESIONALES

PRIMERA (Objeto y Alcance): En la ciudad de Asunción, República del Paraguay, las partes acuerdan la prestación de servicios jurídicos y de consultoría estratégica conforme a las disposiciones del Libro III del Código Civil Paraguayo (Ley N° 1183/1985, Arts. 845 y concordantes).

SEGUNDA (Honorarios, Guaraníes e IVA 10%): Los honorarios profesionales se fijan en Guaraníes (PYG) e incluyen el Impuesto al Valor Agregado (IVA 10%) conforme a la Ley N° 6380/2019, respaldados por comprobante legal con Timbrado vigente expedido por la DNIT.

TERCERA (Protección de Datos y Secreto Profesional): El tratamiento de los datos personales recabados cumplirá estrictamente la Ley N° 6534/2020 y el deber de secreto profesional consagrado en el Art. 36 de la Constitución Nacional y Art. 147 del Código Penal.

CUARTA (Firma Electrónica Cualificada): Las partes reconocen plena validez jurídica y probatoria a la suscripción electrónica cualificada emitida por Prestador acreditado ante el MIC conforme a la Ley N° 6822/2021.`;

function AppContent() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeNav, setActiveNav] = useState<NavSection>("leyes");
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileData | null>(null);

  // Persistent Firestore Data
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [matters, setMatters] = useState<MatterRecord[]>([]);
  const [documents, setDocuments] = useState<LegalDocumentRecord[]>([]);
  const [watchlist, setWatchlist] = useState<WatchItemRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Shared Editor State (so semantic clauses from Leyes can be inserted directly)
  const [activeDocTitle, setActiveDocTitle] = useState("Contrato de Servicios Profesionales Paraguay");
  const [activeDocContent, setActiveDocContent] = useState(INITIAL_CONTRACT_TEXT);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        try {
          const prof = await ensureUserProfile(u);
          setProfile(prof);
          const [cls, mts, dcs, wts, invs, logs] = await Promise.all([
            listUserCollection<ClientRecord>("clients", u.uid),
            listUserCollection<MatterRecord>("matters", u.uid),
            listUserCollection<LegalDocumentRecord>("documents", u.uid),
            listUserCollection<WatchItemRecord>("watchlist", u.uid),
            listUserCollection<InvoiceRecord>("invoices", u.uid),
            listUserCollection<AuditLogRecord>("audit_logs", u.uid),
          ]);
          setClients(cls);
          setMatters(mts);
          setDocuments(dcs);
          setWatchlist(wts);
          setInvoices(invs);
          setAuditLogs(logs);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setClients([]);
        setMatters([]);
        setDocuments([]);
        setWatchlist([]);
        setInvoices([]);
        setAuditLogs([]);
      }
    });
    return unsub;
  }, []);

  const handleLogin = async () => {
    try {
      await loginWithGoogle();
    } catch (err) {
      console.error("Login error:", err);
    }
  };

  const refreshLogs = async (uid: string) => {
    const logs = await listUserCollection<AuditLogRecord>("audit_logs", uid);
    setAuditLogs(logs);
  };

  const handleInsertClause = (clauseText: string, title: string) => {
    setActiveDocContent((prev) => `${prev.trim()}\n\nCLÁUSULA (${title}): ${clauseText}`);
    setActiveNav("jurisprudencia");
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Ultra-Premium Top Navigation Bar (Red, White, Chrome Silver, Gold, Black) */}
      <header className="shrink-0 h-16 px-4 lg:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-black flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => setActiveNav("leyes")}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none"
        >
          <span className="w-7 h-7 rounded-md bg-gradient-to-br from-red-700 via-red-800 to-zinc-900 border border-amber-500/60 flex items-center justify-center text-white font-display font-bold text-base">
            L
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
            LexIA<span className="text-red-700 dark:text-red-500">Paraguay</span>
          </span>
        </button>

        {/* Zone 2: Button Navigation opening full views without long page scroll */}
        <nav className="flex items-center gap-1 overflow-x-auto lex-scroll py-1">
          {NAV_ITEMS.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-red-700 text-white"
                    : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + Auth Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-amber-500/60 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-zinc-700" />}
          </button>

          {authReady && user ? (
            <button
              onClick={logoutFirebase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-red-700 whitespace-nowrap shrink-0"
              title={user.email || ""}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="max-w-[110px] truncate">{profile?.displayName || user.displayName || "Cuenta"}</span>
              <LogOut className="w-3.5 h-3.5 text-zinc-400" />
            </button>
          ) : (
            <button
              onClick={handleLogin}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 hover:bg-red-700 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              Ingresar
            </button>
          )}
        </div>
      </header>

      {/* Full-Screen Active View (no long scroll) */}
      <main className="flex-1 overflow-hidden">
        {activeNav === "leyes" && (
          <LeyesView
            uid={user?.uid}
            watchlist={watchlist}
            onAddWatchItem={async (item) => {
              if (!user) return;
              const created = await createWatchItemDoc(user.uid, item);
              setWatchlist((prev) => [created, ...prev]);
              await logAudit(user.uid, user.email, "WATCH_ADD", "watchlist", created.id, item.norma);
              await refreshLogs(user.uid);
            }}
            onDeleteWatchItem={async (id) => {
              await deleteUserDoc("watchlist", id);
              setWatchlist((prev) => prev.filter((x) => x.id !== id));
            }}
            onInsertClauseToEditor={handleInsertClause}
          />
        )}

        {activeNav === "jurisprudencia" && (
          <JurisprudenciaView
            uid={user?.uid}
            authorName={profile?.displayName || user?.displayName || "Abogado"}
            documents={documents}
            activeDocContent={activeDocContent}
            setActiveDocContent={setActiveDocContent}
            activeDocTitle={activeDocTitle}
            setActiveDocTitle={setActiveDocTitle}
            onSaveDocument={async (idOrNull, data) => {
              if (!user) return;
              const saved = await saveLegalDocumentDoc(user.uid, idOrNull, data);
              setDocuments((prev) => {
                const exists = prev.some((d) => d.id === saved.id);
                return exists ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev];
              });
              await logAudit(user.uid, user.email, "DOCUMENT_SAVE", "documents", saved.id, `${saved.titulo} v${saved.version}`);
              await refreshLogs(user.uid);
            }}
          />
        )}

        {activeNav === "expedientes" && (
          <ExpedientesView
            uid={user?.uid}
            clients={clients}
            matters={matters}
            invoices={invoices}
            onCreateClient={async (data) => {
              if (!user) return;
              const created = await createClientDoc(user.uid, data);
              setClients((prev) => [created, ...prev]);
              await logAudit(user.uid, user.email, "CLIENT_CREATE", "clients", created.id, created.nombre);
              await refreshLogs(user.uid);
            }}
            onCreateMatter={async (data) => {
              if (!user) return;
              const created = await createMatterDoc(user.uid, data);
              setMatters((prev) => [created, ...prev]);
              await logAudit(user.uid, user.email, "MATTER_CREATE", "matters", created.id, created.caratula);
              await refreshLogs(user.uid);
            }}
            onCreateInvoice={async (data) => {
              if (!user) return;
              const created = await createInvoiceDoc(user.uid, data);
              setInvoices((prev) => [created, ...prev]);
              await logAudit(user.uid, user.email, "INVOICE_ISSUE", "invoices", created.id, `${created.nroFactura} (${created.totalGs} Gs.)`);
              await refreshLogs(user.uid);
            }}
            onDeleteItem={async (col, id) => {
              await deleteUserDoc(col, id);
              if (col === "clients") setClients((p) => p.filter((x) => x.id !== id));
              if (col === "matters") setMatters((p) => p.filter((x) => x.id !== id));
              if (col === "invoices") setInvoices((p) => p.filter((x) => x.id !== id));
            }}
            onRequireAuth={handleLogin}
          />
        )}

        {activeNav === "plazos" && <PlazosView />}
        {activeNav === "asistente" && <AsistenteView />}
        {activeNav === "tramites" && <TramitesView />}
        {activeNav === "precios" && <PreciosView profile={profile} auditLogs={auditLogs} />}
        {activeNav === "contacto" && <ContactoView />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
