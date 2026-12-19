-- Additive-only migration for Kasirq.
-- Existing tw_products/tw_sales_history/tw_customers/tw_suppliers/tw_debts/tw_finances
-- are NOT dropped, renamed, truncated, or rewritten. Existing SKU values remain intact.

ALTER TABLE public.tw_suppliers ADD COLUMN IF NOT EXISTS phone text;

CREATE TABLE IF NOT EXISTS public.tw_categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed category lookup values from existing product rows; never alter product rows.
INSERT INTO public.tw_categories (id, name)
SELECT 'CAT-' || md5(trim(category)), trim(category)
FROM (
  SELECT DISTINCT ON (trim(category)) category
  FROM public.tw_products
  WHERE category IS NOT NULL AND trim(category) <> ''
  ORDER BY trim(category)
) AS existing_categories
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.tw_stock_movements (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES public.tw_products("skuCode") ON DELETE RESTRICT,
  type text NOT NULL CHECK (type IN ('IN', 'OUT', 'ADJUSTMENT')),
  quantity numeric NOT NULL CHECK (quantity <> 0),
  source_type text,
  source_id text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tw_stock_movements ADD COLUMN IF NOT EXISTS source_type text;
ALTER TABLE public.tw_stock_movements ADD COLUMN IF NOT EXISTS source_id text;
CREATE INDEX IF NOT EXISTS tw_stock_movements_product_created_idx
  ON public.tw_stock_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tw_stock_movements_source_idx
  ON public.tw_stock_movements (source_type, source_id);

CREATE TABLE IF NOT EXISTS public.tw_purchases (
  id text PRIMARY KEY,
  invoice_number text NOT NULL UNIQUE,
  supplier_id text REFERENCES public.tw_suppliers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'CANCELLED')),
  subtotal numeric NOT NULL CHECK (subtotal >= 0),
  total numeric NOT NULL CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tw_purchases_created_idx ON public.tw_purchases (created_at DESC);
CREATE INDEX IF NOT EXISTS tw_purchases_supplier_idx ON public.tw_purchases (supplier_id);

CREATE TABLE IF NOT EXISTS public.tw_purchase_items (
  id text PRIMARY KEY,
  purchase_id text NOT NULL REFERENCES public.tw_purchases(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES public.tw_products("skuCode") ON DELETE RESTRICT,
  quantity numeric NOT NULL CHECK (quantity > 0),
  unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
  subtotal numeric NOT NULL CHECK (subtotal >= 0)
);
CREATE INDEX IF NOT EXISTS tw_purchase_items_purchase_idx ON public.tw_purchase_items (purchase_id);
CREATE INDEX IF NOT EXISTS tw_purchase_items_product_idx ON public.tw_purchase_items (product_id);

-- Link cash ledger entries to their originating module so reconciliation/reset
-- never depends on parsing free-text descriptions.
ALTER TABLE public.tw_finances ADD COLUMN IF NOT EXISTS source_type text;
ALTER TABLE public.tw_finances ADD COLUMN IF NOT EXISTS source_id text;
CREATE INDEX IF NOT EXISTS tw_finances_source_idx ON public.tw_finances (source_type, source_id);

-- New tables are private to the server-side Prisma connection by default.
-- The verified Prisma role has BYPASSRLS; no browser-facing policies are created.
ALTER TABLE public.tw_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tw_purchase_items ENABLE ROW LEVEL SECURITY;
