# B MANIA — Complete Restaurant Management System (Website + CRM + POS + ERP)

## Overview
B MANIA is an integrated restaurant management platform built with React, TypeScript, Vite, Tailwind CSS, Recharts, and Dexie (IndexedDB).

### Key Capabilities
- **Coming Soon Landing Page (`/`)**: Centered Coming Soon landing page with `PUBLIC_WEBSITE_ENABLED` feature flag.
- **Hidden Online Ordering Storefront (`/order/*`)**: Complete digital menu, customizations, coupon application, delivery zone fee calculation, and checkout synced directly to CRM & KDS.
- **Role-Based CRM Panels (`/crm/login`)**:
  - **Administrator (`/crm/admin`)**: Full ERP, P&L, reports, user roles, system settings.
  - **Manager (`/crm/manager`)**: Daily operations, inventory, suppliers, staff attendance & shifts.
  - **Cashier (`/crm/cashier`, `/crm/pos`)**: Fast POS terminal, cash drawer open/close, receipt printing.
  - **Kitchen Staff (`/crm/kitchen`)**: Dedicated Kanban Kitchen Display System (KDS) with live timers.
- **Centralized Persistence**: Runs on IndexedDB via Dexie.js with transactional recipe-based inventory deduction, idempotent purchase receiving, loyalty points, and financial ledger in PKR.

## Prototype Login Credentials (Demo Only)
- **Administrator**: `admin@bmania.local` / `BMania@123`
- **Manager**: `manager@bmania.local` / `Manager@123`
- **Cashier**: `cashier@bmania.local` / `Cashier@123`
- **Kitchen Staff**: `kitchen@bmania.local` / `Kitchen@123`

## Local Setup
```bash
npm install
npm run dev
```

## Production Build & Vercel Deployment
```bash
npm run build
```
`vercel.json` is preconfigured for React Router v6 SPA routing.
