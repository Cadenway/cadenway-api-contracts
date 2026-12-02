---
'@cadenway/contracts': patch
'@cadenway/api-client': patch
---

Remove the transitional note on the creation of a personal API token now that the gateway applies the translation (Cadenway/cadenway-api-gateway#73): `createApiToken` in `openapi/public/api-tokens.yaml` and `createApiTokenInternal` in `openapi/internal/identity-service.yaml` no longer say that the gateway answers a removed membership or a scheduled deletion as `503 upstream.failed`; the translation itself (`404 organization.not-found` to `403 organization.not-selected`, `503 organization.unavailable` to `503 upstream.unavailable`) is unchanged. Description only.
