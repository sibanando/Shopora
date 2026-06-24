# ServiceNow Integration (ITSM Stub)

Phase 1 stub — documents incident/task creation fields and work-note requirements. No live API calls until credentials are configured.

## Purpose

Create and update ServiceNow incidents, tasks, and work notes with validated facts and full audit correlation.

## Approved Operations

| Operation | Risk Level | Autonomous |
|-----------|------------|------------|
| Create incident | low | Yes |
| Add work note | low | Yes |
| Update incident fields (status, severity) | low–medium | Yes with validated facts |
| Create task | low | Yes |
| Close critical incident | high | No — requires human approval and verified recovery |

## Not Approved (Phase 1)

- Automatic closure of critical/production incidents
- Suppression or deletion of incidents
- Modification of audit history
- Change request approval without human sign-off

## Environment Variables

Set in `.env` (never commit). See `.env.example` at repo root.

| Variable | Description |
|----------|-------------|
| `SERVICENOW_INSTANCE_URL` | Instance URL (e.g., `https://company.service-now.com`) |
| `SERVICENOW_USERNAME` | Service account username (read/write scoped) |
| `SERVICENOW_PASSWORD` | Service account password or use OAuth token |
| `SERVICENOW_ASSIGNMENT_GROUP` | Default assignment group for commerce incidents |

## Required Incident Fields

When creating incidents, include:

- **Short description:** Factual summary, no speculation
- **Description:** Systems, environment, customer impact, correlation ID
- **Urgency / Impact:** Per severity classification
- **Category / Subcategory:** Commerce, checkout, payment, infrastructure, etc.
- **Assignment group:** Per [`config/escalation-matrix.yaml`](../../config/escalation-matrix.yaml)
- **Correlation ID:** Links to audit event in `schemas/audit-event.schema.json`

## Work Note Template

Use [`templates/servicenow-work-note.md`](../../templates/servicenow-work-note.md) for all work notes. Validated facts only — no secrets, no unverified root causes.

## Escalation Routing

| Condition | Route |
|-----------|-------|
| Checkout / payment failure | `#commerce-oncall` |
| Infrastructure / CDN / DNS | `#platform-oncall` |
| Security / compromise suspected | `#security-incidents` |
| Refund above threshold | `#payments-ops` |
| Default | ServiceNow Incident Queue |

## Phase 2 Wiring

1. Create ServiceNow service account with incident create/update scopes
2. Store credentials in secrets manager
3. Add incident creation script with correlation ID generation
4. Validate work note format against template

## Audit Requirement

Every ServiceNow action must produce an audit event matching [`schemas/audit-event.schema.json`](../../schemas/audit-event.schema.json).
