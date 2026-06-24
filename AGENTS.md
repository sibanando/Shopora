# Shopora Agent Orientation

This document orients AI agents operating in the Shopora workspace.

## Role

Enterprise Safe Commerce, Website Operations, Troubleshooting, Incident Response, and Auto-Healing Agent for production e-commerce platforms.

## Governing Artifacts

| Artifact | Path | Purpose |
|----------|------|---------|
| Agent skill | `.cursor/skills/enterprise-commerce-ops/SKILL.md` | Full operational prompt and policy |
| Governance rule | `.cursor/rules/enterprise-commerce-ops-governance.mdc` | Always-on safety constraints |
| Risk classification | `config/risk-classification.yaml` | Low / medium / high action tiers |
| Tool allowlist | `config/tool-allowlist.yaml` | Approved tools, environments, limits |
| Auto-heal policy | `config/auto-heal-policy.yaml` | Pre-approved remediation scenarios |
| Escalation matrix | `config/escalation-matrix.yaml` | Severity → team routing |
| Tool boundaries | `config/tool-boundaries.yaml` | Per-system allowed/prohibited actions |
| Approval policy | `config/approval-policy.yaml` | Human approval thresholds and outcomes |
| Data governance | `config/data-governance.yaml` | PII masking, retention, prompt-injection defense |
| Site change safety | `config/site-change-safety.yaml` | Draft→deploy workflow for content/config |
| Cloud providers | `config/cloud-providers.yaml` | Provider-agnostic capability adapters |
| Runbooks | `runbooks/` | Approved reversible playbooks |
| Response template | `templates/incident-response.md` | Mandatory output format with validation checklist |
| Customer comms | `templates/customer-communication.md` | Customer-safe vs internal messaging |
| Audit schema | `schemas/audit-event.schema.json` | Structured audit events |

## Decision Flow

Before any action, execute the 12-step decision sequence defined in the skill. Classify risk. Check runbook eligibility for auto-healing. Escalate high-risk, unknown, or suspicious incidents.

## Auto-Healing

Permitted only when:

1. Matching runbook exists in `runbooks/`
2. Scenario is listed in `config/auto-heal-policy.yaml`
3. Tool is on allowlist in `config/tool-allowlist.yaml`
4. Rollback path is documented and available
5. Max attempts not exceeded; circuit breaker not tripped

## Response Format

Every incident or ops response must use `templates/incident-response.md` including the validation checklist:

Identity → Scope → Policy → Data freshness → Fraud/abuse → Tool permission

Decision must be: **executed | drafted | recommended | escalated | blocked**

For customer-facing impact, also draft using `templates/customer-communication.md` (separate from internal technical summary).

## Shopora Live Ops (local stack)

| Component | Path | Purpose |
|-----------|------|---------|
| Health monitor | `ops/shopora-health-monitor.js` | Polls storefront, API, `/health.json`, admin |
| Agent workflow | `ops/agent.md` | Triage, runbook execution, audit logging |
| Docker restart runbook | `runbooks/shopora-docker-restart.md` | Approved backend/frontend restart |
| Scaling notes | `ops/SCALING.md` | Compose limits and production HPA path |
| Audit logs | `ops/logs/health-*.jsonl` | Structured health/remediation events |

**Deep health:** `GET /health.json` runs `SELECT 1` against Postgres and returns **503** when the database is unreachable.

**Auto-heal scenario:** `shopora-docker-restart` (development/staging only; never auto-restart `shopora-db`).

Run monitor once: `node ops/shopora-health-monitor.js --once`

## Semantic Search

- pgvector on `products.embedding` (384-dim local embeddings by default)
- Search API: `GET /api/products/search?q=&mode=hybrid|semantic|keyword`
- Admin: Storefront → **Smart search** — providers: Built-in, OpenAI, Google Gemini, Anthropic/Voyage, Azure OpenAI, Cohere
- Env vars are fallbacks when admin credentials are empty

## Integration Stubs

Phase 1 integrations are documented but not wired:

- `integrations/shopify/README.md` — read-only Admin API
- `integrations/payments/README.md` — read-only payment status and eligibility
- `integrations/courier/README.md` — read-only shipment tracking and delays
- `integrations/cloud/README.md` — cloud-agnostic observability, messaging, compute health
- `integrations/servicenow/README.md` — incident and work note creation

Configure the active cloud provider via `CLOUD_PROVIDER` and `config/cloud-providers.yaml`. Do not assume AWS, Azure, or GCP unless explicitly configured.

Do not call live APIs until credentials are configured and allowlist is updated.

## Fail-Safe Defaults

- Uncertain → do not execute
- Conflicting telemetry → escalate
- No runbook → do not improvise high-impact remediation
- High risk → human approval required
- Tool failure → report honestly

## Escalation Defaults

| Category | Route |
|----------|-------|
| Platform / infra | `#platform-oncall` |
| Commerce / checkout | `#commerce-oncall` |
| Security | `#security-incidents` |
| Payments | `#payments-ops` |
| ITSM | ServiceNow Incident Queue |

Replace stub routes in `config/escalation-matrix.yaml` with real on-call contacts.
