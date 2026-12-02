---
'@cadenway/contracts': patch
'@cadenway/api-client': patch
---

Describe the bounded backlog of `api-usage.recorded.v1` instead of a fixed cap of 60 pending windows: each api-gateway instance bounds its unacknowledged windows (closed, in flight or failed), keeps the windows whose publication failed up to a bounded backlog, and drops the oldest beyond its bounds with their call count logged. A stopped or crashed instance loses its unacknowledged windows, so `apiCalls.used` of `getBillingUsage` and `getBillingUsageInternal` stays a lower bound. Descriptions only; no schema changes.
