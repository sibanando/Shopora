# Shopora — Enterprise Commerce Operations + Full-Stack Quick Commerce

Safety-first enterprise commerce ops agent workspace **plus** a containerized full-stack grocery storefront with quick-commerce UX.

## Architecture

```mermaid
flowchart LR
  subgraph containers [Docker Containers]
    FE["frontend :8050\n(store + /admin)"]
    BE[backend :3001]
    DB[(PostgreSQL :5432)]
  end
  FE --> BE
  BE --> DB
```

| Service | Container | URL | Purpose |
|---------|-----------|-----|---------|
| **Frontend** | `shopora-frontend` | http://localhost:8050 | Customer storefront, cart, login, profile |
| **Admin** | (served by frontend) | http://localhost:8050/admin | Admin panel — products, orders, categories, **storefront content**, users |
| **Backend** | `shopora-backend` | http://localhost:3001 | REST API + JWT auth |
| **Database** | `shopora-db` | localhost:5432 | PostgreSQL 16 |

## Quick Start (Docker — recommended)

```bash
docker compose up --build -d
```

Then open:

- **Storefront:** http://localhost:8050
- **Admin panel:** http://localhost:8050/admin
- **API health:** http://localhost:3001/health

### Accounts (Ayush Nayak)

| Role | Name | Email | Password |
|------|------|-------|----------|
| Customer | Ayush Nayak | `customer@shopora.com` | `admin123` |
| Admin | Shopora Admin | `admin@shopora.com` | `admin123` |

### Stop

```bash
docker compose down
```

## Local development (without Docker)

```bash
# 1. Start PostgreSQL (or use docker compose up database -d)
export DATABASE_URL=postgres://shopora:shopora_secret@localhost:5432/shopora

# 2. Backend
cd backend && npm install && npm run dev

# 3. Frontend (customer)
cd frontend && npm install && npm run dev   # http://localhost:5173

# 4. Admin panel
cd admin && npm install && npm run dev      # http://localhost:5174/admin
```

## Customer features

- Quick-commerce storefront (categories, search, deals, cart)
- Register / login / profile (name, phone, address)
- Order history on profile page
- Checkout creates real orders in PostgreSQL

## Admin features

- Dashboard (customers, products, orders, revenue)
- Product CRUD (add, edit, deactivate)
- Category management
- Order status updates (pending → delivered)
- Customer list
- **User management** (customers & admin accounts):
  - Create customer or admin with password
  - Edit profile, role, contact details
  - Reset password
  - Delete accounts (with safeguards for last admin / self-delete)
- **Storefront content** (single point of management for customer-facing UI):
  - Site settings (search placeholder, headings, footer tagline, delivery rules)
  - Promo banners (title, subtitle, gradient, tag)
  - Delivery locations (label, ETA minutes)
  - Product filter chips
  - Trust badges (icon, title, subtitle)

Changes in **Admin → Storefront** appear on the customer site immediately after refresh — no frontend redeploy needed.

## Project structure

```
Shopora/
├── docker-compose.yml      # All 4 containers
├── database/init/          # PostgreSQL schema + seed
├── backend/                # Express API
├── frontend/               # Customer Vite app
├── admin/                  # Admin Vite app
├── config/                 # Enterprise ops agent policies
├── runbooks/               # Approved auto-heal playbooks
├── .cursor/skills/         # Commerce ops agent skill
└── web/                    # Legacy dev storefront (use frontend/ instead)
```

## Enterprise ops agent

The repo root still contains the safety-first commerce operations agent:

- Governance: `config/`, `runbooks/`, `templates/`
- Always-on rule: `.cursor/rules/enterprise-commerce-ops-governance.mdc`
- Skill: `.cursor/skills/enterprise-commerce-ops/SKILL.md`

The storefront **Platform health** panel and `/health.json` are signals the ops agent can monitor.

## Environment

Copy `.env.example` to `.env` for local overrides. Docker Compose uses built-in defaults for PostgreSQL credentials.

## API overview

| Endpoint | Auth | Description |
|----------|------|-------------|
| `POST /api/auth/login` | — | Login |
| `POST /api/auth/register` | — | Customer register |
| `GET /api/products` | — | Product catalog |
| `POST /api/orders` | Customer | Place order |
| `GET /api/profile` | Customer | Profile + orders |
| `GET /api/storefront` | — | Public storefront content (settings, promos, locations, filters, trust badges) |
| `GET /api/admin/dashboard/stats` | Admin | Dashboard |
| `GET/POST/PUT /api/admin/products` | Admin | Product management |
| `GET/PUT /api/admin/storefront/settings` | Admin | Site settings |
| `GET/POST/PUT/DELETE /api/admin/storefront/promos` | Admin | Promo banners |
| `GET/POST/PUT/DELETE /api/admin/storefront/locations` | Admin | Delivery locations |
| `GET/POST/PUT/DELETE /api/admin/storefront/filter-chips` | Admin | Filter chips |
| `GET/POST/PUT/DELETE /api/admin/users` | Admin | User management (customers & admins) |
| `PATCH /api/admin/users/:id/password` | Admin | Reset user password |
