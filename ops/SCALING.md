# Shopora Scaling Guide (v1)

## Current (Docker Compose)

- Single replica per service: `shopora-db`, `shopora-backend`, `shopora-frontend`
- Manual scale is limited: `docker compose up --scale backend=2` requires nginx upstream changes (not configured in v1)

## Health-based operations

- Use `/health.json` for load balancer and orchestrator probes
- Ops monitor: `ops/shopora-health-monitor.js`
- Auto-restart runbook: `runbooks/shopora-docker-restart.md` (backend/frontend only)

## Production path

### Azure Container Apps

- Deploy backend as container app with min/max replicas
- HTTP scale rule on CPU + concurrent requests
- Health probe: `GET /health.json` (expect 200)
- Postgres: Azure Database for PostgreSQL Flexible Server with `pgvector` extension

### AKS

- Deployment with HPA on CPU (target 70%)
- Liveness/readiness: `/health.json`
- Separate stateful Postgres (managed service or dedicated node pool)

## Ops agent policy

- Agent **may** restart stateless services in staging/local per auto-heal policy
- Agent **must not** auto-scale without human approval
- Saturation incidents → escalate to `#platform-oncall` with metrics snapshot

## Semantic search at scale

- pgvector sufficient for catalogs up to ~100k products on modest Postgres
- For larger catalogs, consider dedicated vector index or batch re-index jobs via `search_index_jobs` queue (future)
