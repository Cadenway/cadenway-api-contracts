---
'@cadenway/contracts': patch
---

Match header names without regard to case in every generated header validator, as HTTP does: a
header received as `if-match` or `idempotency-key`, the way Node exposes it, is now validated and
returned under its declared name instead of being stripped. Each validator keeps its `ZodObject`
type and `shape`. A correctly valued header is accepted in any case; a header in another case
whose value breaks the contract, previously dropped silently, is now refused.
