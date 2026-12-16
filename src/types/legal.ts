export type NavSection =
  | "leyes"
  | "jurisprudencia"
  | "expedientes"
  | "plazos"
  | "asistente"
  | "tramites"
  | "precios"
  | "contacto";

export interface GroundedSource {
  title: string;
  url: string;
  domain: string;
  official: boolean;
}

export interface ClientRecord {
  id: string;
  ownerId: string;
  nombre: string;
  tipoPersona: "Fisica" | "Juridica";
  documentoTipo: "CI" | "RUC";
  documentoNumero: string;
  email?: string;
  telefono?: string;
  domicilio?: string;
  intakeStatus: "Pendiente" | "Completado";
  intakeRespuestas?: string;
  portalCodigo?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MatterRecord {
  id: string;
  ownerId: string;
  clientId: string;
  caratula: string;
  nroExpediente: string;
  juzgado?: string;
  fuero:
    | "Civil y Comercial"
    | "Laboral"
    | "Penal"
    | "Contencioso-Administrativo"
    | "Niñez y Adolescencia"
    | "Corporativo";
  etapa?: string;
  estado: "Activo" | "En Trámite" | "Con Sentencia" | "Archivado";
  proximoPlazo?: string;
  descripcion?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocVersion {
  version: number;
  timestamp: string;
  author: string;
  summary: string;
  content: string;
  hash: string;
}

export interface LegalDocumentRecord {
  id: string;
  ownerId: string;
  matterId?: string;
  titulo: string;
  tipo: "Demanda" | "Contrato" | "Dictamen" | "Poder" | "Recurso" | "Acta" | "Otros";
  contenido: string;
  version: number;
  estadoFirma: "Borrador" | "Firma Electrónica Ley 6822" | "Ante Escribano";
  fuentesCitadas?: string[];
  hashSha256?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WatchItemRecord {
  id: string;
  ownerId: string;
  norma: string;
  titulo: string;
  fuenteOficial?: string;
  estado: "Vigente" | "Modificada" | "Derogada" | "Proyecto";
  ultimoCommit?: string;
  resumenCambio?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoiceRecord {
  id: string;
  ownerId: string;
  clientId: string;
  matterId?: string;
  timbrado: string;
  nroFactura: string;
  rucReceptor: string;
  concepto: string;
  montoGravado10: number;
  iva10: number;
  totalGs: number;
  estado: "Borrador" | "Emitida" | "Cobrada" | "Anulada";
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  ownerId: string;
  actorEmail?: string;
  accion: string;
  entidad: string;
  entidadId?: string;
  detalle?: string;
  createdAt?: string;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  role: "socio" | "abogado" | "pasante" | "cliente";
  plan: "Free" | "Plus" | "Individual" | "Firm starter" | "Enterprise";
  estudio?: string;
  matriculaCSJ?: string;
  ruc?: string;
  telefono?: string;
}
