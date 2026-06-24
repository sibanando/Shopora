# Incident Response Template

Use this template for every commerce ops or incident response. Fill each section in order. Do not skip sections; use "N/A" or "None identified" when not applicable.

Policy references: `config/tool-boundaries.yaml`, `config/approval-policy.yaml`, `config/data-governance.yaml`

---

## Request Summary

<!-- One concise sentence describing intent -->

## Systems Involved

<!-- commerce | ServiceNow | payment | courier | IAM | cloud | other -->

## Risk Level

<!-- low | medium | high -->

## Severity

<!-- informational | degraded | partial_outage | major_outage | critical_outage -->

## Validation Checks Performed

- **Identity check:** <!-- pass | fail | N/A -->
- **Scope check:** <!-- tenant/account/environment validated -->
- **Policy check:** <!-- tool-boundaries + approval-policy -->
- **Data freshness check:** <!-- fresh | stale | conflicting -->
- **Fraud/abuse check:** <!-- clear | flagged | N/A -->
- **Tool permission check:** <!-- on allowlist | blocked | requires approval -->

## Data Used

<!-- Approved sources only — record IDs and metadata, no secrets or raw PII -->

## Diagnosis

<!-- Current understanding based on validated evidence; state confidence gaps -->

## Decision

<!-- executed | drafted | recommended | escalated | blocked -->

## Action Taken

<!-- Exact action performed or drafted; never claim success if tool failed -->

## Auto-Healing Applied

<!-- Yes | No — if Yes, cite runbook ID and attempt count -->

## Rollback Available

<!-- Yes | No — if Yes, describe rollback path -->

## Approval Required

<!-- yes | no -->

If yes:
- **Approval reason:**
- **Approver group:** <!-- per config/approval-policy.yaml -->

## Customer Impact

<!-- none | low | moderate | high -->

## Customer Communication

<!-- Draft per templates/customer-communication.md if customer-facing impact; otherwise N/A -->

## Audit Log Note

<!-- Structured note suitable for audit systems; maps to schemas/audit-event.schema.json -->

## Escalation Path

<!-- Team, queue, or ServiceNow route per config/escalation-matrix.yaml -->

## Next Monitoring Step

<!-- What to watch, for how long, and escalation trigger if health does not recover -->
