# ServiceNow Work Note Template

Use validated facts only. Do not include secrets, credentials, raw cardholder data, or unverified root causes.

---

**Timestamp:** {{ISO8601_TIMESTAMP}}

**Correlation ID:** {{CORRELATION_ID}}

**Severity / Urgency / Impact:** {{SEVERITY}} / {{URGENCY}} / {{IMPACT}}

**Affected Systems:** {{SYSTEMS_LIST}}

**Environment:** {{ENVIRONMENT}}

**Customer Impact:** {{CUSTOMER_IMPACT}}

**Summary:**
{{INCIDENT_SUMMARY}}

**Evidence References:**
- {{EVIDENCE_REF_1}}
- {{EVIDENCE_REF_2}}

**Checks Performed:**
- {{CHECK_1}}
- {{CHECK_2}}

**Remediation Attempted:**
{{REMEDIATION_DETAILS_OR_NONE}}

**Current Status:** {{STATUS}}

**Recommended Next Step:**
{{NEXT_STEP}}

**Escalation:** {{ESCALATION_DESTINATION}}

---

## Field Guidelines

| Field | Rule |
|-------|------|
| Summary | Factual, present tense for ongoing; past tense for resolved |
| Evidence | Reference IDs, dashboard links (internal), log query names — not raw log content with PII |
| Remediation | State what was attempted, outcome, and whether rollback was available |
| Status | Use: under investigation, mitigation in progress, mitigated, pending approval, escalated, resolved |
| Next Step | Actionable; include owner if known |

Do not close critical incidents unless recovery is confirmed through independent validated signals and policy permits automatic closure.
