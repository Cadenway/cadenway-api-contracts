---
'@cadenway/contracts': minor
'@cadenway/api-client': patch
---

Add `releaseImportUploadInternal` (`DELETE /internal/v1/import-uploads/{uploadId}`) to
task-service: the gateway releases an unused import upload reservation whose Storage signing
failed or was refused, so that a failed attempt frees its slot at once instead of counting toward
the limit of 5 until it lapses. Idempotent (`204` for an absent or released reservation),
`409 import.upload-used` once an import was created from it; a released id is never signed. The
`startImportUpload` description states that a failed signing leaves no reservation.
