---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the personal status message of the current user: the public and internal routes to read, set
and clear it, the shared status message schemas (a pictogram, one line of text and a `clearAfter`
choice that identity-service turns into `clearsAt`, with the version of the message), and the
`user.status-message-changed.v1` event of identity-service.
