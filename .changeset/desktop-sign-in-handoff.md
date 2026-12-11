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
`Cadenway Desktop`. Issuing a code requires a handoff approval bound to the browser session and the
exact challenge, which the dedicated `POST /v1/auth/desktop/handoffs/approvals` (or its company SSO
flow under `/approvals/sso`) records and names by its `approvalId`; the re-authentication routes are
unchanged, so a version that does not know the handoff refuses the approval instead of opening the
recent-authentication window. The issue names the approval and consumes it, and no other proof
counts (`403 auth.reauthentication-required` otherwise). Approvals and codes carry the session
revocation generation and the handoff epoch of the deployment: closing other sessions, a password
reset, the scheduled deletion of the account and turning two-step verification on end them, and so
does switching the handoff off. An issue with an unknown outcome is never retried. A redemption
whose device fingerprint the account has not used lately emits `session.opened-on-new-device.v1`.
