-- Two explicit reset scopes. Both functions are transactional and preserve owner/auth/system schemas.
-- Reset operational data while retaining all SKU rows, prices, stock and categories.
create or replace function public.kasirq_reset_operational_database()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_products integer;
  v_sales integer := 0; v_customers integer := 0; v_suppliers integer := 0;
  v_finances integer := 0; v_debts integer := 0; v_purchases integer := 0;
  v_purchase_items integer := 0; v_stock_movements integer := 0; v_supplier_products integer := 0;
begin
  select count(*) into v_products from public.tw_products;
  if v_products <> 242 then
    raise exception 'SKU_COUNT_MISMATCH: expected 242 master SKU rows, found %', v_products;
  end if;

  delete from public.tw_supplier_products; get diagnostics v_supplier_products = row_count;
  delete from public.tw_purchase_items; get diagnostics v_purchase_items = row_count;
  delete from public.tw_purchases; get diagnostics v_purchases = row_count;
  delete from public.tw_stock_movements; get diagnostics v_stock_movements = row_count;
  delete from public.tw_sales_history; get diagnostics v_sales = row_count;
  delete from public.tw_debts; get diagnostics v_debts = row_count;
  delete from public.tw_finances; get diagnostics v_finances = row_count;
  delete from public.tw_customers; get diagnostics v_customers = row_count;
  delete from public.tw_suppliers; get diagnostics v_suppliers = row_count;

  if (select count(*) from public.tw_products) <> 242 then
    raise exception 'SKU_PROTECTION_CHECK_FAILED';
  end if;
  return jsonb_build_object(
    'success', true, 'scope', 'operational_database',
    'deleted', jsonb_build_object('sales',v_sales,'customers',v_customers,'suppliers',v_suppliers,
      'finances',v_finances,'debts',v_debts,'purchases',v_purchases,'purchaseItems',v_purchase_items,
      'stockMovements',v_stock_movements,'supplierProducts',v_supplier_products),
    'preserved', jsonb_build_object('products',v_products,'categories',(select count(*) from public.tw_categories))
  );
end; $$;

-- Reset all business data, including SKU master and categories. Never touch kasirq_private.owner_account,
-- auth schema, role/owner identity, migrations, functions, policies, or system logic.
create or replace function public.kasirq_reset_all_database()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_products integer := 0; v_categories integer := 0;
  v_sales integer := 0; v_customers integer := 0; v_suppliers integer := 0;
  v_finances integer := 0; v_debts integer := 0; v_purchases integer := 0;
  v_purchase_items integer := 0; v_stock_movements integer := 0; v_supplier_products integer := 0;
begin
  delete from public.tw_supplier_products; get diagnostics v_supplier_products = row_count;
  delete from public.tw_purchase_items; get diagnostics v_purchase_items = row_count;
  delete from public.tw_purchases; get diagnostics v_purchases = row_count;
  delete from public.tw_stock_movements; get diagnostics v_stock_movements = row_count;
  delete from public.tw_sales_history; get diagnostics v_sales = row_count;
  delete from public.tw_debts; get diagnostics v_debts = row_count;
  delete from public.tw_finances; get diagnostics v_finances = row_count;
  delete from public.tw_customers; get diagnostics v_customers = row_count;
  delete from public.tw_suppliers; get diagnostics v_suppliers = row_count;
  delete from public.tw_categories; get diagnostics v_categories = row_count;
  delete from public.tw_products; get diagnostics v_products = row_count;

  if exists (select 1 from public.tw_products) or exists (select 1 from public.tw_categories) then
    raise exception 'FULL_RESET_VERIFICATION_FAILED';
  end if;
  return jsonb_build_object(
    'success', true, 'scope', 'all_database',
    'deleted', jsonb_build_object('products',v_products,'categories',v_categories,'sales',v_sales,
      'customers',v_customers,'suppliers',v_suppliers,'finances',v_finances,'debts',v_debts,
      'purchases',v_purchases,'purchaseItems',v_purchase_items,'stockMovements',v_stock_movements,
      'supplierProducts',v_supplier_products),
    'preserved', jsonb_build_object('ownerAccount','kasirq_private.owner_account','authIdentity','auth schema','systemLogic','database schema and routines')
  );
end; $$;

revoke all on function public.kasirq_reset_operational_database() from public, anon, authenticated;
revoke all on function public.kasirq_reset_all_database() from public, anon, authenticated;
grant execute on function public.kasirq_reset_operational_database() to service_role;
grant execute on function public.kasirq_reset_all_database() to service_role;
