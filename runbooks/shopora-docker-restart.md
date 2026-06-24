# Shopora Docker Restart Runbook

## Scope

Restart approved **stateless** Shopora containers when health probes fail repeatedly.

## Approved targets

| Service | Container | Auto-restart |
|---------|-----------|--------------|
| Backend API | `shopora-backend` | Yes (local/staging) |
| Storefront nginx | `shopora-frontend` | Yes (local/staging) |
| PostgreSQL | `shopora-db` | **Never** without human approval |

## Preconditions

- Environment is `development` or `staging` (see `config/auto-heal-policy.yaml`)
- At least 3 consecutive probe failures on `/health.json` or API
- Scenario `shopora-docker-restart` is on the auto-heal allowlist

## Procedure

1. Confirm failure via `curl -s http://localhost:8050/health.json` — expect `503` or timeout.
2. Restart backend first (most common fix):
   ```bash
   docker compose restart backend
   ```
3. Wait 15s, re-check:
   ```bash
   curl -sf http://localhost:8050/health.json | jq .
   ```
4. If storefront static fails but API is healthy:
   ```bash
   docker compose restart frontend
   ```
5. Log outcome to `ops/logs/health-*.jsonl` using audit schema.

## Rollback

- If restart worsens state, capture `docker compose logs backend --tail=100`
- Escalate to human operator; do **not** restart database automatically
- Restore previous image tag only with explicit approval

## Verification

- `/health.json` returns `200` with `checks.database: connected`
- `GET /api/products` returns product list
- Storefront loads at `/`

## Never do

- `docker compose restart database` without human approval
- `docker compose down -v` (destroys data volume)
- Schema migrations or env secret changes during incident
