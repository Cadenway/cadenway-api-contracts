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
exact challenge, which `POST /v1/auth/reauthentication` (or its company SSO flow) records when it
receives the new optional `desktopHandoff`, instead of opening the recent-authentication window;
the issue consumes it, and no other proof counts (`403 auth.reauthentication-required`
otherwise). An issue with an unknown outcome is never retried. Turning two-step verification on
refuses the codes issued before and ends unused approvals. A redemption whose device fingerprint
the account has not used lately emits `session.opened-on-new-device.v1`.
