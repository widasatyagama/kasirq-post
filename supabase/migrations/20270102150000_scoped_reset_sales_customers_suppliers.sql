-- Scoped reset: only sales history, customer master, supplier master and supplier-product links.
-- The product master, prices, stock, categories, finances, debts, purchases and stock ledger are untouched.
create or replace function public.kasirq_reset_sales_customers_suppliers()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sku_count integer;
  v_supplier_products integer := 0;
  v_suppliers integer := 0;
  v_sales integer := 0;
  v_customers integer := 0;
begin
  select count(*) into v_sku_count from public.tw_products;
  if v_sku_count <> 242 then
    raise exception 'SKU_COUNT_MISMATCH: expected 242 master SKU rows, found %', v_sku_count;
  end if;

  if exists (select 1 from public.tw_purchases where supplier_id is not null) then
    raise exception 'SUPPLIER_PURCHASE_DEPENDENCY: supplier records are referenced by purchase history';
  end if;

  delete from public.tw_supplier_products;
  get diagnostics v_supplier_products = row_count;

  delete from public.tw_suppliers;
  get diagnostics v_suppliers = row_count;

  delete from public.tw_sales_history;
  get diagnostics v_sales = row_count;

  delete from public.tw_customers;
  get diagnostics v_customers = row_count;

  if (select count(*) from public.tw_products) <> 242 then
    raise exception 'SKU_PROTECTION_CHECK_FAILED';
  end if;

  return jsonb_build_object(
    'success', true,
    'deleted', jsonb_build_object(
      'supplierProducts', v_supplier_products,
      'suppliers', v_suppliers,
      'sales', v_sales,
      'customers', v_customers
    ),
    'preserved', jsonb_build_object('products', v_sku_count, 'categories', (select count(*) from public.tw_categories))
  );
end;
$$;

revoke all on function public.kasirq_reset_sales_customers_suppliers() from public, anon, authenticated;
grant execute on function public.kasirq_reset_sales_customers_suppliers() to service_role;
