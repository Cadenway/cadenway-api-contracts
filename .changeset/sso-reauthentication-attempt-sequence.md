---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Order the starts of the re-authentication at the company SSO (`POST /v1/auth/reauthentication/sso`
and `POST /internal/v1/sessions/{sessionId}/reauthentication/sso`). The start accepts an optional
`attemptSequence` (`SsoReauthenticationStart`, `SsoReauthenticationStartInternal`), which
identity-service keeps with the flow. While a flow of the session that has not expired was started
with a higher `attemptSequence`, a start with a lower one answers the new
`409 auth.sso-reauthentication-superseded` (`SsoReauthenticationSuperseded`) and replaces nothing,
so a start the browser gave up on but that is applied late cannot replace a newer flow. A start
without `attemptSequence` behaves as before. The public start now validates a closed object with
this optional field instead of the strict empty object; `{}` stays valid.
