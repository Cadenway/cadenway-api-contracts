---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Declare `422 auth.sso-reauthentication-failed` on the start of the re-authentication at the
company SSO (`POST /v1/auth/reauthentication/sso` and
`POST /internal/v1/sessions/{sessionId}/reauthentication/sso`). identity-service answers it when
the account still confirms with `sso` or `sso-and-authenticator-app` but every locally eligible
SAML link failed the authoritative membership check of organization-service, or no longer held
when checked again: no flow is created, and the client offers to try again later instead of
starting the SSO again at once. `403 auth.reauthentication-required` with `details.methods` stays
for an account whose methods changed. The gateway forwards the code and its title; the public route
uses the new `SsoReauthenticationStartRefused` response, which sets no cookie.
