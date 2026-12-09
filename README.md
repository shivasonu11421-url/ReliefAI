# RELIEFAI — Intelligent Disaster Response & Autonomous Supply Chain Coordination Network

> **"One Network. Multiple AI Agents. Faster Relief. More Lives Saved."**

RELIEFAI is a full-stack, multi-agent emergency response and disaster relief coordination platform connecting governments, responders, NGOs, hospitals, regional suppliers, fleet operators, and citizens.

## Quick Start (Zero-Config Local Run)

```bash
# 1. Install dependencies (already installed if built locally)
npm install
npm --prefix server install
npm --prefix client install

# 2. Start Backend API + WebSocket (port 4000) and Frontend Vite (port 5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

### Demo Accounts (Password: `reliefai123`)
- **Commander (Admin)**: `admin@reliefai.demo`
- **Field Responder**: `responder@reliefai.demo`
- **MedCare Supplier**: `supplier@reliefai.demo`
- **Seva NGO**: `ngo@reliefai.demo`
- **Citizen User**: `citizen@reliefai.demo`

## Architecture Highlights
- **8 Collaborative AI Agents** (`server/src/agents/multiAgentEngine.ts`): Disaster Intelligence, Emergency Request Triage, Smart Inventory, Route Optimization, Fleet Coordination, Relief Distribution, Multilingual Communication (EN/TE/HI), and Central Command Synthesis with **Explainable AI (XAI)** and **Human-in-the-Loop (HITL)** dispatch approval.
- **18-Table Database**: Zero-config `node:sqlite` runtime (`server/src/db/database.ts`) + production PostgreSQL/PostGIS schema (`database/postgres_postgis_schema.sql`).
- **3 Integrated Portals**:
  1. **Command Center** (12 sections + Interactive OpenStreetMap + Recharts Analytics + Digital Twin + 10-Step Flood Demo).
  2. **Citizen SOS App** (One-click SOS, multilingual EN/TE/HI, GPS permission, photo/voice upload, Offline/Low-Bandwidth retry queue).
  3. **Supplier & NGO Portal** (Organization/warehouse registration, stock management, order fulfillment).

## Testing & Build Verification

```bash
npm run test
npm run build
```
