# Canteen Management System (CMS)

Production-ready kiosk-based canteen management system for Windows touch-screen displays.

## Architecture

```
canteen-management/
├── backend/          # Node.js + Express + TypeScript REST API
├── frontend/         # React + TypeScript + Redux Toolkit (Vite)
├── electron/         # Electron wrapper for Windows kiosk mode
├── database/         # PostgreSQL DDL, migrations, seeds
└── docs/             # API specs, integration guides
```

## Quick Start

### Prerequisites
- Node.js 20.x LTS
- PostgreSQL 16.x
- Redis 7.x
- pnpm 9.x (`npm i -g pnpm`)

### Backend
```bash
cd backend
cp .env.example .env   # fill in your values
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

### Frontend
```bash
cd frontend
cp .env.example .env
pnpm install
pnpm dev
```

### Electron (Kiosk)
```bash
cd electron
pnpm install
pnpm dev          # dev mode with DevTools
pnpm build        # production NSIS installer
```

## Roles
| Role     | Access Level                              |
|----------|-------------------------------------------|
| Admin    | Full system access + MFA required         |
| Operator | Station-scoped order management           |
| Employee | Self-service ordering via RFID/Guest mode |

## Tech Stack
- **Frontend**: React 18, TypeScript, Redux Toolkit, Vite, TailwindCSS
- **Backend**: Node.js 20, Express 5, TypeScript, Prisma ORM
- **Database**: PostgreSQL 16, Redis 7
- **Kiosk**: Electron 30, electron-builder
- **Payments**: Razorpay SDK
- **Printing**: Web USB / node-thermal-printer



# Backend
cd backend && cp .env.example .env   # fill secrets
npm install && npx prisma generate
npm run db:seed    # needs a running PostgreSQL
npm run dev

# Frontend (separate terminal)
cd frontend && npm install
npm run dev        # → http://localhost:5173

# Login: admin@canteen.local / Admin@1234

