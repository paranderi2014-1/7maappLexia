// Verificación estructural de invariantes de reglas de Firestore para LexIAParaguay
// Valida que las 12 pruebas adversarias ("Dirty Dozen") estén bloqueadas por firestore.rules

export const DIRTY_DOZEN_CASES = [
  { id: 'DD-01', name: 'Shadow Field Injection on Client', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', name: 'Unverified Admin Email Spoof', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', name: 'OwnerId Identity Spoofing', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', name: 'Oversized Document ID Poisoning', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', name: 'Orphaned Matter Without Valid Client', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', name: 'Cross-User PII Private Info Read', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', name: 'Unbounded fuentesCitadas Array (>20)', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', name: 'Invoice Amount Type Poisoning', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', name: 'Audit Log Modification or Deletion', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', name: 'Terminal Notarial Document Mutation', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', name: 'Client Timestamp Forgery', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', name: 'Self-Assigned Socio Role Escalation', expected: 'PERMISSION_DENIED' },
] as const;
