---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Let accounts of the company SSO only confirm who they are at their SAML identity provider instead of
with an email code. `403 auth.reauthentication-required` can now list the methods `sso` and
`sso-and-authenticator-app` for an account without a password or configured social link whose only
sign-in method is an active SAML link. `POST /v1/auth/reauthentication/sso` starts a SAML
`AuthnRequest` with `ForceAuthn="true"`, bound to the session, the browser and the re-authentication
purpose, with a single-use RelayState that expires within 10 minutes. The identity provider returns to
the existing assertion consumer `POST /v1/auth/sign-in/federated/saml/callback`, which redirects to
the new re-authentication continuation page; `POST /v1/auth/reauthentication/sso/finish`, with the
app code for `sso-and-authenticator-app`, opens the 10-minute window of the session. The assertion is
verified as for a SAML sign-in, and must report an authentication no earlier than the request and
name the same account; otherwise the finish answers `422 auth.sso-reauthentication-failed`, and a
missing, used or foreign receipt `422 auth.sso-reauthentication-expired`. identity-service gains
`POST /internal/v1/sessions/{sessionId}/reauthentication/sso` and its `/finish`, and its callback
receipts the optional `purpose` (`reauthentication`), which the gateway reads before `intent`.
identity-service keeps these methods off behind a deployment setting until the gateway and the web
application that serve them are deployed.
