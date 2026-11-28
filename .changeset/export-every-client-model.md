---
'@cadenway/api-client': patch
---

Export every service, result type and model generated from the public documents. The entry of the
package is now generated, so models that the public documents share through a component, such as
`CurrentStatusMessage`, `StatusMessage`, `StatusMessageInput`, `StatusMessageClearAfter`,
`StatusMessageIcon` and their `*Value` read types, are published like the others. Names already
exported keep their declarations; no export is removed.
