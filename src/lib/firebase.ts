import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type {
  ClientRecord,
  MatterRecord,
  LegalDocumentRecord,
  WatchItemRecord,
  InvoiceRecord,
  AuditLogRecord,
  UserProfileData,
} from "../types/legal";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
    return false;
  }
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, "");
}

function formatTs(val: unknown): string | undefined {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return undefined;
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function logoutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserProfileData> {
  const pubRef = doc(db, "users", user.uid);
  const privRef = doc(db, "users", user.uid, "private", "info");

  let pubData: any = null;
  try {
    const snap = await getDoc(pubRef);
    if (snap.exists()) {
      pubData = snap.data();
    } else {
      const role = user.email === "jurispyparanderi@gmail.com" ? "socio" : "abogado";
      const payload = {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split("@")[0] || "Jurista").slice(0, 120),
        role,
        plan: "Free",
        estudio: "Estudio Jurídico Paraguay",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(pubRef, payload);
      pubData = payload;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  let privData: any = null;
  try {
    const pSnap = await getDoc(privRef);
    if (pSnap.exists()) {
      privData = pSnap.data();
    } else {
      const privPayload = {
        uid: user.uid,
        email: (user.email || "sin-correo@lexiaparaguay.py").slice(0, 160),
        matriculaCSJ: "",
        ruc: "",
        telefono: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privRef, privPayload);
      privData = privPayload;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
  }

  return {
    uid: user.uid,
    displayName: pubData?.displayName || user.displayName || "Abogado",
    email: privData?.email || user.email || "",
    role: pubData?.role || "abogado",
    plan: pubData?.plan || "Free",
    estudio: pubData?.estudio || "",
    matriculaCSJ: privData?.matriculaCSJ || "",
    ruc: privData?.ruc || "",
    telefono: privData?.telefono || "",
  };
}

export async function logAudit(
  uid: string,
  actorEmail: string | null | undefined,
  accion: string,
  entidad: string,
  entidadId?: string,
  detalle?: string
): Promise<void> {
  const id = makeSafeId("log");
  try {
    await setDoc(doc(db, "audit_logs", id), {
      ownerId: uid,
      actorEmail: (actorEmail || "").slice(0, 160),
      accion: accion.slice(0, 120),
      entidad: entidad.slice(0, 64),
      entidadId: (entidadId || "").slice(0, 128),
      detalle: (detalle || "").slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log fallback
  }
}

export async function listUserCollection<T>(
  collectionName: string,
  uid: string
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        ...raw,
        id: d.id,
        createdAt: formatTs(raw.createdAt),
        updatedAt: formatTs(raw.updatedAt),
      } as T;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export async function createClientDoc(uid: string, input: Omit<ClientRecord, "id" | "ownerId" | "createdAt" | "updatedAt">): Promise<ClientRecord> {
  const id = makeSafeId("cli");
  const payload = {
    ownerId: uid,
    nombre: input.nombre.trim().slice(0, 160),
    tipoPersona: input.tipoPersona,
    documentoTipo: input.documentoTipo,
    documentoNumero: input.documentoNumero.trim().slice(0, 32),
    email: (input.email || "").slice(0, 160),
    telefono: (input.telefono || "").slice(0, 40),
    domicilio: (input.domicilio || "").slice(0, 240),
    intakeStatus: input.intakeStatus,
    intakeRespuestas: (input.intakeRespuestas || "").slice(0, 8000),
    portalCodigo: (input.portalCodigo || `LEX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`).slice(0, 32),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "clients", id), payload);
    return { ...payload, id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `clients/${id}`);
  }
}

export async function createMatterDoc(uid: string, input: Omit<MatterRecord, "id" | "ownerId" | "createdAt" | "updatedAt">): Promise<MatterRecord> {
  const id = makeSafeId("mat");
  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    caratula: input.caratula.trim().slice(0, 260),
    nroExpediente: input.nroExpediente.trim().slice(0, 64),
    juzgado: (input.juzgado || "").slice(0, 180),
    fuero: input.fuero,
    etapa: (input.etapa || "Inicio").slice(0, 120),
    estado: input.estado,
    proximoPlazo: (input.proximoPlazo || "").slice(0, 64),
    descripcion: (input.descripcion || "").slice(0, 4000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "matters", id), payload);
    return { ...payload, id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `matters/${id}`);
  }
}

export async function saveLegalDocumentDoc(
  uid: string,
  idOrNull: string | null,
  input: Omit<LegalDocumentRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<LegalDocumentRecord> {
  const id = idOrNull || makeSafeId("doc");
  const baseFields = {
    matterId: (input.matterId || "").slice(0, 128),
    titulo: input.titulo.trim().slice(0, 220),
    tipo: input.tipo,
    contenido: input.contenido.slice(0, 60000),
    version: Math.max(1, Math.min(9999, Math.floor(input.version))),
    estadoFirma: input.estadoFirma,
    fuentesCitadas: (input.fuentesCitadas || []).slice(0, 20).map((s) => String(s).slice(0, 300)),
    hashSha256: (input.hashSha256 || "").slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  try {
    if (idOrNull) {
      await updateDoc(doc(db, "documents", id), baseFields);
    } else {
      await setDoc(doc(db, "documents", id), {
        ownerId: uid,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
    return {
      ...baseFields,
      id,
      ownerId: uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, idOrNull ? OperationType.UPDATE : OperationType.CREATE, `documents/${id}`);
  }
}

export async function createWatchItemDoc(uid: string, input: Omit<WatchItemRecord, "id" | "ownerId" | "createdAt" | "updatedAt">): Promise<WatchItemRecord> {
  const id = makeSafeId("wat");
  const payload = {
    ownerId: uid,
    norma: input.norma.trim().slice(0, 120),
    titulo: input.titulo.trim().slice(0, 240),
    fuenteOficial: (input.fuenteOficial || "bacn.gov.py").slice(0, 240),
    estado: input.estado,
    ultimoCommit: (input.ultimoCommit || "HEAD").slice(0, 80),
    resumenCambio: (input.resumenCambio || "").slice(0, 2000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "watchlist", id), payload);
    return { ...payload, id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `watchlist/${id}`);
  }
}

export async function createInvoiceDoc(uid: string, input: Omit<InvoiceRecord, "id" | "ownerId" | "createdAt" | "updatedAt">): Promise<InvoiceRecord> {
  const id = makeSafeId("inv");
  const payload = {
    ownerId: uid,
    clientId: input.clientId,
    matterId: (input.matterId || "").slice(0, 128),
    timbrado: input.timbrado.trim().slice(0, 16),
    nroFactura: input.nroFactura.trim().slice(0, 24),
    rucReceptor: input.rucReceptor.trim().slice(0, 32),
    concepto: input.concepto.trim().slice(0, 240),
    montoGravado10: Number(input.montoGravado10),
    iva10: Number(input.iva10),
    totalGs: Number(input.totalGs),
    estado: input.estado,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, "invoices", id), payload);
    return { ...payload, id, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invoices/${id}`);
  }
}

export async function deleteUserDoc(collectionName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export type { AuditLogRecord };
