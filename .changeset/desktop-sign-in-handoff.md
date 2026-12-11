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
`Cadenway Desktop`. Issuing a code requires and consumes a recent authentication of the browser
session, with a two-step proof for an account with two-step verification
(`403 auth.reauthentication-required` otherwise), and turning two-step verification on refuses the
codes issued before. A redemption from a new device emits `session.opened-on-new-device.v1`.
