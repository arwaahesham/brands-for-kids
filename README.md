# Brands for Kids — Inventory & Orders Management System

A full-stack, production-ready inventory, orders, customers, and analytics web application built for **Brands for Kids**, a children's clothing Facebook business.

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Lucide React
- **Backend & Database**: Supabase (PostgreSQL, Auth, Storage, Row Level Security, Atomic RPCs)
- **Deployment**: Vercel-ready (`vercel.json` included for SPA routing)

---

## Key Features

- **Authentication & Role-Based Access Control**:
  - Supabase Auth with persistent sessions across devices.
  - **Admin** and **Moderator** roles with configurable per-moderator permissions in `/settings`.
- **Dashboard (`/dashboard`)**:
  - Live KPI cards calculated from Supabase (Total Products, Available Pieces, Sold Pieces, Total Orders, Pending Orders, Low Stock Products).
  - 14-day Sales Overview chart, Recent Orders, Best-Selling Products, Low Stock Alerts, and Quick Actions.
- **Products Management (`/products`, `/products/add`, `/products/:id`)**:
  - **Type A (Multiple Sizes)**: Independent stock tracking per age/size (e.g., `2 Years`, `3 Years`, `4 Years`).
  - **Type B (Unique Individual Items)**: One-of-a-kind items with single SKU, quantity, and availability status.
  - Image upload to Supabase Storage (`product-images`), search by name/SKU, filter by category/color/type, sorting, pagination, and delete confirmation.
- **Inventory Management (`/inventory`)**:
  - Per-size stock view, low-stock and out-of-stock filters, atomic restock & manual stock adjustments (`adjust_stock` RPC), and full `inventory_movements` audit log.
- **Orders Management (`/orders`, `/orders/create`, `/orders/:id`)**:
  - Automatic customer matching & reuse by phone number.
  - Atomic order creation (`create_order_atomic`), editing (`update_order_atomic`), and status transitions (`update_order_status`).
  - Safe stock deduction on confirmation and automatic stock restoration on cancellation without double deduction.
  - Print-ready order slip (`Print Slip`) and full status change history.
- **Customers Management (`/customers`, `/customers/:id`)**:
  - Search by name/phone, total orders, total spending, last order date, customer notes, and full order history.
- **Reports & Analytics (`/reports`)**:
  - Date filters (`Today`, `This Week`, `This Month`, `Custom Range`), total sales, best-selling products & sizes, orders by status, and revenue over time.

---

## 1. Local Installation

```bash
npm install
cp .env.example .env
```

Fill in `.env` with your Supabase project credentials:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_LOW_STOCK_THRESHOLD=3
VITE_CURRENCY=EGP
```

> **Security Note**: Never put your Supabase `service_role` key in `.env` or frontend code. Only use the public `anon` key.

Start the development server:

```bash
npm run dev
```

---

## 2. Supabase Database & Storage Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase Dashboard.
3. Copy the entire contents of [`supabase/schema.sql`](./supabase/schema.sql) and run it.
   This script creates:
   - Tables: `profiles`, `store_settings`, `products`, `product_sizes`, `customers`, `orders`, `order_items`, `order_status_history`, `inventory_movements`
   - Indexes, constraints, and `updated_at` triggers
   - `handle_new_user` trigger (the **first** registered user automatically becomes `admin`; subsequent users start as `moderator`)
   - Atomic PostgreSQL RPCs: `adjust_stock`, `create_order_atomic`, `update_order_status`, `update_order_atomic`
   - Row Level Security (RLS) policies for `admin` and `moderator` permissions
   - Public storage bucket `product-images` and authenticated staff upload policies
4. *(Optional for faster staff onboarding)*: In **Authentication -> Providers -> Email**, you can toggle **Confirm email** off if you want moderators to sign in immediately without email confirmation, or keep it enabled for email verification.

---

## 3. Creating Your First Admin & Moderators

1. Run the app and open `/login`.
2. Switch to **Create Account** and register your Admin account. The database trigger automatically assigns the very first user the `admin` role.
3. Additional team members can register via **Create Account** (or be added in Supabase Auth -> Users). They start as `moderator` and can be customized or activated/deactivated from **Settings** (`/settings`) by an Admin.

---

## 4. Production Build & Vercel Deployment

Verify production build locally:

```bash
npm run build
```

Deploy to Vercel:

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the project in [Vercel](https://vercel.com).
3. Framework Preset: **Vite** (Build Command: `npm run build`, Output Directory: `dist`).
4. Add the environment variables from `.env.example` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_LOW_STOCK_THRESHOLD`, `VITE_CURRENCY`) in Vercel Project Settings -> Environment Variables.
5. Deploy. `vercel.json` is already configured so React Router deep links (e.g. `/orders/123`) resolve cleanly.

