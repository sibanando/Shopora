# Shopora Ops Agent Workflow

This document describes how a Cursor agent should monitor and remediate the **local Shopora stack** using existing governance artifacts.

## Prerequisites

- Shopora running via `docker compose up -d` on port **8050**
- Enterprise commerce ops skill: `.cursor/skills/enterprise-commerce-ops/SKILL.md`
- Governance configs in `config/`

## Monitoring loop

1. **Run or read health monitor**
   ```bash
   node ops/shopora-health-monitor.js --once
   ```
   Continuous mode (60s interval):
   ```bash
   node ops/shopora-health-monitor.js --remediate
   ```
   Logs: `ops/logs/health-YYYY-MM-DD.jsonl`

2. **Read latest events** — parse JSONL for `severity`, `decision`, `checks_performed`

3. **Classify severity** per `config/escalation-matrix.yaml`

4. **Check auto-heal eligibility** — scenario must exist in `config/auto-heal-policy.yaml` and tool in `config/tool-allowlist.yaml`

## Approved remediation (local/staging only)

| Scenario | Runbook | Max attempts |
|----------|---------|--------------|
| `shopora-docker-restart` | `runbooks/shopora-docker-restart.md` | 2 |

Steps:

1. Verify 3+ consecutive failures on `/health.json`
2. Execute `docker compose restart backend` from repo root
3. Re-poll health; stop after 2 failed attempts
4. Escalate if still degraded

**Never** auto-restart `shopora-db`.

## Agent response format

Use `templates/incident-response.md` for every triage. Decision must be one of:

`executed` | `drafted` | `recommended` | `escalated` | `blocked`

## Health endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /health.json` | Deep check — probes Postgres, returns 503 when DB down |
| `GET /api/products` | API availability via nginx |
| Admin dashboard | System status card (API, DB, search index) |

## Search ops

- Admin → Storefront → **Search** panel: mode, re-index
- `GET /api/admin/storefront/search/status` — indexed count
- Embedding provider from `SEARCH_EMBEDDING_PROVIDER` env

## Optional automation

Use Cursor loop skill to run monitor on interval — **development/staging only**:

```
/loop 5m node ops/shopora-health-monitor.js --once
```

## Scaling

See `ops/SCALING.md` for production path (Container Apps / AKS). Ops agent escalates saturation; does not auto-scale.
