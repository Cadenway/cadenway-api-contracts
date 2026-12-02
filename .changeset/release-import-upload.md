---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add `releaseImportUploadInternal` (`DELETE /internal/v1/import-uploads/{uploadId}?attemptId=`) to
task-service: the gateway releases, best effort, an unused import upload reservation whose Storage
signing failed or was refused, so that a failed attempt frees its slot at once instead of counting
toward the limit of 5 until it lapses after one hour. Every `reserveImportUploadInternal` answer
carries a fresh `attemptId`, and only the latest attempt may release
(`409 import.upload-attempt-superseded` otherwise), so a failed attempt never releases a
reservation a concurrent retry just received. Idempotent (`204` for an absent or released
reservation), `409 import.upload-used` once an import was created from it; a released id is never
signed. The `startImportUpload` description states the best-effort release.
