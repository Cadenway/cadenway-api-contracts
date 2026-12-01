---
'@cadenway/contracts': minor
'@cadenway/api-client': patch
---

Specify how realtime-gateway relays identity-service's `user.status-message-changed.v1`. The
gateway consumes the fact (new event name, payload type and validator in the realtime-gateway events
module) and sends the browser notice `user.status-message-changed.v1`, without data and with the
producer's event ID, time and status message `version`, to the personal room of every ready
connection of the account, in each of its organizations, and to nobody else. A client reads
`GET /v1/me/status-message` again only when the notice's `version` is greater than the one it holds.
Other members receive no status message: no screen shows one. The description of
`GET /v1/me/status-message` mentions the notice.
