# StockPulse — Smart Inventory & Order Management Platform

A production-oriented **MERN stack** (MongoDB, Express.js, React.js, Node.js) operations platform for multi-warehouse inventory tracking, atomic stock reservation, cross-warehouse stock transfers, order lifecycle fulfillment, and real-time operational analytics.

---

## Project Overview

**StockPulse** solves two critical distributed-operations problems in inventory and order management:
1. **Preventing Overselling Under Concurrency:** Order reservations, stock deductions, and cross-warehouse transfers execute using atomic conditional MongoDB updates (`findOneAndUpdate` with `$expr` preconditions) and compensating rollbacks for multi-item orders.
2. **Full Operational Visibility:** Tracks on-hand, reserved, and available stock per `(product, warehouse)` pair alongside an immutable `StockMovement` audit ledger, low-stock alerts, and timestamped order status transitions.

---

## Features

- **Authentication & JWT Security:**
  - User registration, login, and server-side logout (`tokenVersion` rotation + TTL-indexed `TokenBlacklist` collection).
  - Passwords hashed with `bcryptjs` (cost factor 12).
  - Brute-force rate limiting (`express` sliding-window limiter) on `/api/auth/login` and `/api/auth/register`.
- **Role-Based Access Control (`admin` & `staff`):**
  - `admin`: Manage users/roles/activation, product catalog CRUD, warehouse CRUD, inventory, orders, and dashboard analytics.
  - `staff`: Read catalog/warehouses/analytics, adjust/transfer stock, create orders, transition fulfillment statuses, and cancel orders.
- **Product Catalog Management:**
  - Create, read, update, and delete SKUs with unit/cost pricing, reorder points, and active status.
  - Deletion protection blocks deleting products that still hold stock or appear in historical orders.
- **Multi-Warehouse Management:**
  - Manage regional fulfillment hubs with capacity tracking, SKU counts, and utilization bars.
- **Inventory Tracking & Atomic Stock Transfers:**
  - Per-warehouse `quantity`, `reserved`, and `available` (`quantity - reserved`) tracking.
  - Atomic stock additions, reductions (guarded against reducing below `reserved`), and cross-warehouse transfers with `StockMovement` audit logs.
- **Order Creation, Fulfillment & Cancellation:**
  - Atomic multi-item stock reservation on order creation with automatic rollback if any item lacks available stock.
  - Enforced lifecycle state machine: `PENDING -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED`, or `CANCELLED` prior to shipment.
  - Shipping atomically fulfills stock (`quantity` and `reserved` decremented); cancellation atomically releases reserved stock back to `available`.
- **Search, Filtering, Sorting & Pagination:**
  - Server-side pagination, multi-field search, sorting, and filtering across products, warehouses, inventory, stock movements, orders, and users.
- **Operations Dashboard:**
  - MongoDB aggregation metrics for retail & cost inventory valuation, unit totals, order revenue (excluding cancelled orders), warehouse capacity breakdown, and low-stock alerts.
- **Validation & Centralized Error Handling:**
  - Request `body`, `query`, and `params` validated with Zod schemas; normalized JSON errors for malformed JSON, invalid ObjectIds, duplicate keys, and operational conflicts.

---

## MERN Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router v6, Tailwind CSS 3, Lucide React |
| **Backend** | Node.js, Express.js, Zod, Helmet, CORS, structured JSON logger |
| **Database** | MongoDB, Mongoose ODM (compound, text, and TTL indexes) |
| **Auth & Security** | JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, server-side token revocation |
| **Testing** | Jest, Supertest, `mongodb-memory-server` |

---

## Architecture

```text
┌────────────────────────┐       HTTP /api/*        ┌──────────────────────────────┐
│  React + Tailwind UI   │ ───────────────────────► │   Express REST API (Node)    │
│  (client/src/pages)    │  Vite proxy in dev       │  Helmet · CORS · RateLimit   │
└────────────────────────┘                          └──────────────┬───────────────┘
                                                                   │
                                                    ┌──────────────▼───────────────┐
                                                    │  Auth & Zod Validation Layer │
                                                    └──────────────┬───────────────┘
                                                                   │
                                                    ┌──────────────▼───────────────┐
                                                    │  Domain Services & Atomic    │
                                                    │  Stock Engine (Mongoose)     │
                                                    └──────────────┬───────────────┘
                                                                   │
                                                    ┌──────────────▼───────────────┐
                                                    │    MongoDB (MONGODB_URI)     │
                                                    │  Users · Products · Orders   │
                                                    │  Warehouses · Inventory      │
                                                    │  StockMovements · Blacklist  │
                                                    └──────────────────────────────┘
```

### Folder Structure

```text
smart-inventory-management/
├── package.json                    # Root monorepo convenience scripts
├── .gitignore
├── README.md
├── server/
│   ├── .env.example                # Backend environment template
│   ├── jest.config.js
│   ├── package.json
│   ├── src/
│   │   ├── app.js                  # Express middleware & route registration
│   │   ├── server.js               # Production/persistent entry point (MONGODB_URI)
│   │   ├── server.memory.js        # Optional local dev/eval entry (non-production only)
│   │   ├── config/                 # env.js & db.js
│   │   ├── controllers/            # Thin HTTP request/response handlers
│   │   ├── middleware/             # auth, validate, errorHandler, rateLimit, requestLogger
│   │   ├── models/                 # Mongoose schemas & indexes
│   │   ├── routes/                 # Versioned /api/* Express routers
│   │   ├── seed/                   # Idempotent sample data seeder
│   │   ├── services/               # Business logic & atomic stock operations
│   │   ├── utils/                  # AppError hierarchy, logger, pagination, asyncHandler
│   │   └── validators/             # Zod schemas
│   └── tests/                      # Jest + Supertest integration & concurrency tests
└── client/
    ├── .env.example                # Frontend environment template
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── api/                    # Fetch API wrapper & endpoint modules
        ├── components/             # Layout shell & reusable UI components
        ├── context/                # AuthContext & ToastContext
        ├── pages/                  # Dashboard, Products, Warehouses, Inventory, Orders, Users, Auth
        ├── App.jsx
        └── main.jsx
```

---

## Installation Instructions

### Prerequisites
- **Node.js** v18+ and **npm** v9+
- **MongoDB** (local `mongod` instance or MongoDB Atlas cluster)

### 1. Clone & Install Dependencies

```bash
git clone <your-repository-url>
cd smart-inventory-management
npm run install:all
```

### 2. Configure Environment Variables

Copy the example environment templates:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Edit `server/.env` and replace placeholder secrets before starting the server.

---

## Environment Variable Configuration

### Backend (`server/.env`)

| Variable | Required | Default (Dev Only) | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Yes | `development` | `development`, `production`, or `test` |
| `PORT` | No | `5000` | HTTP port for the Express server |
| `MONGODB_URI` | **Yes (in prod)** | `mongodb://127.0.0.1:27017/smart_inventory` | Persistent MongoDB connection URI |
| `JWT_SECRET` | **Yes (in prod)** | Dev fallback only | Strong 32+ character secret for signing JWTs |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration window |
| `CLIENT_ORIGIN` | **Yes (in prod)** | `http://localhost:5173` | Comma-separated allowed CORS origins (e.g., your Vercel domain) |
| `CORS_ALLOW_VERCEL_PREVIEWS` | No | `false` | Set `true` to also allow `https://*.vercel.app` preview origins |
| `LOG_LEVEL` | No | `info` | Structured log threshold (`error`, `warn`, `info`, `debug`) |

> **Note:** In `NODE_ENV=production`, the server fails fast on startup if `MONGODB_URI`, `JWT_SECRET`, or `CLIENT_ORIGIN` is missing or left as a placeholder.

### Frontend (`client/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | `/api` | API base URL (`/api` uses Vite dev proxy to `127.0.0.1:5000`) |

---

## Startup Instructions

### Development Mode (Persistent MongoDB)

1. Ensure MongoDB is running and `server/.env` points `MONGODB_URI` to your database.
2. *(Optional)* Seed sample warehouses, products, inventory, orders, and demo accounts:
   ```bash
   npm run seed
   ```
   Seeded demo credentials (for local evaluation only — do not use in production):
   - **Admin:** `admin@smartinventory.io` / `Admin123!`
   - **Staff:** `staff@smartinventory.io` / `Staff123!`
3. Start the backend and frontend in separate terminals:
   ```bash
   # Terminal 1 — Backend API (port 5000)
   npm run dev:server

   # Terminal 2 — React + Vite UI (port 5173)
   npm run dev:client
   ```
4. Open `http://localhost:5173`.

### Optional In-Memory Evaluation Mode (No Local `mongod` Required)

For quick local evaluation without installing MongoDB, `server/src/server.memory.js` boots an ephemeral `MongoMemoryServer` and seeds sample data (strictly blocked when `NODE_ENV=production`):

```bash
# Terminal 1
npm run dev:memory --prefix server

# Terminal 2
npm run dev:client
```

### Production Startup

1. Set `NODE_ENV=production`, a persistent `MONGODB_URI`, a strong `JWT_SECRET`, and your frontend `CLIENT_ORIGIN` in `server/.env` (or platform environment variables).
2. Set `VITE_API_BASE_URL` in `client/.env` (if hosting frontend and backend on separate origins) and build the static frontend bundle:
   ```bash
   npm run build:client
   ```
   Serve `client/dist/` via your static host, CDN, or reverse proxy (e.g., Nginx).
3. Start the production API server:
   ```bash
   npm run start:server
   ```

### Cloud Deployment (MongoDB Atlas + Render + Vercel)

- **Database (MongoDB Atlas):** Provision a cluster, create a database user, allow network access (`0.0.0.0/0` or Render outbound IPs), and copy the SRV connection string into `MONGODB_URI`.
- **Backend (Render):** Uses [render.yaml](render.yaml) (`rootDir: server`, `buildCommand: npm ci --omit=dev`, `startCommand: npm start`, `healthCheckPath: /api/health`). Configure `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` in Render's environment settings.
- **Frontend (Vercel):** Set Root Directory to `client`. [client/vercel.json](client/vercel.json) configures Vite (`npm run build` -> `dist`) and SPA fallback rewrites for React Router. Set `VITE_API_BASE_URL` to `https://<your-render-service>.onrender.com/api` in Vercel Environment Variables.

---

## API Overview

All endpoints are mounted under `/api` and return JSON responses in the format `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message", "details?" } }`.

| Resource | Endpoints | Access |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login` | Public (rate-limited) |
| **Session** | `POST /api/auth/logout`, `GET /api/auth/me` | Authenticated |
| **Users** | `GET /api/users`, `PATCH /api/users/:id/role`, `PATCH /api/users/:id/status` | Admin only |
| **Products** | `GET /api/products`, `GET /api/products/:id` | Authenticated |
| **Products (Write)** | `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` | Admin only |
| **Warehouses** | `GET /api/warehouses`, `GET /api/warehouses/:id` | Authenticated |
| **Warehouses (Write)** | `POST /api/warehouses`, `PUT /api/warehouses/:id`, `DELETE /api/warehouses/:id` | Admin only |
| **Inventory** | `GET /api/inventory`, `GET /api/inventory/movements`, `POST /api/inventory/adjust`, `POST /api/inventory/transfer` | Authenticated |
| **Orders** | `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/cancel` | Authenticated |
| **Dashboard** | `GET /api/dashboard/summary` | Authenticated |

---

## Testing Instructions

Run the Jest + Supertest integration and concurrency test suite (uses `mongodb-memory-server` automatically):

```bash
npm run test:server
```

To generate a coverage report:

```bash
npm run test:coverage --prefix server
```

Test suites located in `server/tests/`:
- `auth.test.js` — Registration, login, JWT invalidation on logout, RBAC, malformed JSON handling
- `products.test.js` — Product CRUD, search/filtering/sorting/pagination, deletion guards
- `warehouses.test.js` — Warehouse CRUD, RBAC restrictions, stock deletion guards
- `inventory.test.js` — Restocking, negative adjustment guards, atomic warehouse transfers, movement logs
- `orders.test.js` — Reservation, multi-item rollback, concurrent anti-overselling, status lifecycle, cancellation restoration
- `dashboard.test.js` — Inventory valuation, revenue metrics, and low-stock alert aggregations

---

## Screenshots

> Add UI screenshots under `docs/screenshots/` after capturing your running session and update the links below.

| View | Preview |
| :--- | :--- |
| Operations Dashboard | *Add `docs/screenshots/dashboard.png`* |
| Product Catalog & Stock Breakdown | *Add `docs/screenshots/products.png`* |
| Warehouses & Capacity Utilization | *Add `docs/screenshots/warehouses.png`* |
| Inventory & Cross-Warehouse Transfers | *Add `docs/screenshots/inventory.png`* |
| Order Creation & Fulfillment Timeline | *Add `docs/screenshots/orders.png`* |
