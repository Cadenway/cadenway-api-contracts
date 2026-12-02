---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Record the monthly quota crossings in the audit log of an organization. The existing action `quota.threshold-reached` (no new action value) now covers the monthly API calls and automation runs from `quota.threshold-reached.v2`, while seats and storage keep coming from `quota.threshold-reached.v1`. `AuditDetails.metric` grows to `seats`, `storage`, `api-calls` and `automation-runs` (`x-extensible-enum`, as `QuotaThresholdMetric` of `asyncapi/billing-service.yaml`), `AuditTarget.id` names the same metrics for a quota target, and `AuditDetails` gains the optional `periodStart` (date-time), the first instant of the UTC calendar month measured, present for `api-calls` and `automation-runs` and absent for seats and storage. `AuditDetails` is an open object whose clients ignore unknown members, so the addition is compatible. The organization-service consumer of `asyncapi/billing-service.yaml` records v2 for the monthly metrics and keeps v1 for seats and storage.
