-- PostgreSQL baseline migration.
-- Idempotent: on an existing database these CREATE TABLE IF NOT EXISTS statements
-- leave all current tables and all current rows (including SKU records) untouched.
CREATE TABLE IF NOT EXISTS public.tw_products (
  "skuCode" text PRIMARY KEY,
  name text NOT NULL,
  category text,
  "buyPrice" numeric DEFAULT 0,
  "retailPrice" numeric DEFAULT 0,
  "wholesalePrice" numeric DEFAULT 0,
  stock numeric DEFAULT 0,
  unit text DEFAULT 'kg',
  isactive boolean DEFAULT true,
  status text DEFAULT 'active',
  updated_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.tw_sales_history (
  id text PRIMARY KEY,
  date text,
  items jsonb,
  total numeric,
  paymentmethod text,
  customername text,
  pay numeric,
  change numeric,
  status text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.tw_customers (
  id text PRIMARY KEY,
  name text NOT NULL,
  phone text,
  address text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.tw_suppliers (
  id text PRIMARY KEY,
  name text NOT NULL,
  contact text,
  address text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.tw_debts (
  id text PRIMARY KEY,
  trxid text,
  customername text,
  amount numeric DEFAULT 0,
  paidamount numeric DEFAULT 0,
  remainingamount numeric DEFAULT 0,
  date text,
  status text DEFAULT 'Belum Lunas',
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.tw_finances (
  id text PRIMARY KEY,
  date text,
  type text,
  category text,
  amount numeric DEFAULT 0,
  description text,
  created_at timestamptz DEFAULT now()
);
