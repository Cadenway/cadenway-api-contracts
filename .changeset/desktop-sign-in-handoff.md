---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the desktop application sign-in handoff: `POST /v1/auth/desktop/handoffs` issues a single-use
code from a browser session for an `S256` PKCE challenge, and
`POST /v1/auth/desktop/handoffs/redemption` redeems it with its verifier to open a persistent
session in the desktop window (`422 auth.desktop-handoff-refused` otherwise). identity-service
gains `POST /internal/v1/sessions/{sessionId}/desktop-handoffs` and
`POST /internal/v1/auth/desktop-handoffs/redemption`; a desktop session's device reads
`Cadenway Desktop`.
