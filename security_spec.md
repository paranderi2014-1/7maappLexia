# Especificación de Seguridad Firestore — LexIAParaguay

## 1. Invariantes de Datos (8 Pilares)
1. **Aislamiento de PII**: El correo, matrícula CSJ, RUC personal y teléfono viven únicamente en `/users/{userId}/private/info`, accesibles solo por su titular o administrador verificado.
2. **Propiedad Estricta (`ownerId`)**: Todo cliente, expediente (`matter`), documento, elemento de `watchlist`, factura y registro de auditoría pertenece a un `ownerId` verificado (`request.auth.uid`) y con correo verificado (`email_verified == true`).
3. **Integridad Referencial**: No puede crearse un expediente (`matter`) o factura (`invoice`) sin que exista previamente el cliente (`clientId`) perteneciente al mismo usuario.
4. **Inmutabilidad y Bloqueo Terminal**: `ownerId` y `createdAt` son inmutables. Los documentos protocolizados (`estadoFirma == 'Ante Escribano'`) y las facturas anuladas (`estado == 'Anulada'`) no pueden modificarse posteriormente (salvo por administrador). Los registros de auditoría (`audit_logs`) son inmutables (`update` y `delete` denegados).
5. **Integridad Temporal**: `createdAt` y `updatedAt` deben coincidir con `request.time` (`serverTimestamp()`).
6. **Validación de Llaves y Tamaños**: Cada entidad verifica `keys().hasAll(...)` y `keys().hasOnly(...)` en creación, `affectedKeys().hasOnly(...)` por acción en actualización, y `.size()` explícito en todo `string` y `list`.

## 2. Payloads Adversarios ("Dirty Dozen")
1. **Shadow Field Injection**: `{ ...validClient, isAdmin: true }` -> rechazado por `hasOnly`.
2. **Unverified Email Spoof**: Token con `email: 'jurispyparanderi@gmail.com'`, `email_verified: false` -> rechazado por `email_verified == true`.
3. **Identity Spoofing**: `{ ...validClient, ownerId: 'otro_uid' }` -> rechazado por `ownerId == request.auth.uid`.
4. **ID Poisoning**: Document ID con 2000 caracteres o `/` -> rechazado por `isValidId()`.
5. **Orphan Matter**: Crear expediente con `clientId: 'inexistente'` -> rechazado por `exists(...)`.
6. **PII Cross-Read**: Usuario B leyendo `/users/usuarioA/private/info` -> rechazado.
7. **Unbounded Array**: `fuentesCitadas` con 50 elementos -> rechazado por `size() <= 20`.
8. **Type Poisoning en Update**: Actualizar `totalGs` a string `"gratis"` -> rechazado por `isValidInvoice(incoming())`.
9. **Audit Log Tampering**: Modificar o borrar un documento en `/audit_logs/{id}` -> rechazado.
10. **Terminal Document Mutation**: Editar un documento con `estadoFirma == 'Ante Escribano'` -> rechazado.
11. **Timestamp Forgery**: Enviar `createdAt: "1999-01-01"` en lugar de `request.time` -> rechazado.
12. **Self-Privilege Escalation**: Registrar `/users/{uid}` con `role: 'socio'` sin ser admin -> rechazado.
