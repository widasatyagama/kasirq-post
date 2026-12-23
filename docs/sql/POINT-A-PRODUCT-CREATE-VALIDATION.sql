-- Point A: Product creation validation
-- Applied to Supabase project kasirq-db (jkcpmsujxivbmljusdpx).
-- Keeps database-level validation aligned with POST /api/products.
-- The application API validates inputs too; this function is the final DB guard.

create or replace function public.kasirq_create_product(p_payload jsonb)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  v_sku text := nullif(trim(p_payload->>'skuCode'),'');
  v_name text := nullif(trim(p_payload->>'name'),'');
  v_stock numeric := coalesce(nullif(p_payload->>'stock','')::numeric,0);
  v_buy numeric := coalesce(nullif(p_payload->>'buyPrice','')::numeric, nullif(p_payload->>'costPrice','')::numeric, 0);
  v_retail numeric := coalesce(nullif(p_payload->>'retailPrice','')::numeric, nullif(p_payload->>'price','')::numeric, 0);
  v_wholesale numeric := coalesce(nullif(p_payload->>'wholesalePrice','')::numeric,0);
  v_row public.tw_products%rowtype;
begin
  if v_sku is null or v_name is null or v_stock < 0
     or v_buy < 0 or v_retail < 0 or v_wholesale < 0 then
    raise exception 'INVALID_PRODUCT';
  end if;

  insert into public.tw_products("skuCode",name,category,"buyPrice","retailPrice","wholesalePrice",stock,unit,isactive,status,updated_at)
  values(v_sku,v_name,coalesce(nullif(trim(p_payload->>'category'),''),'Umum'),v_buy,v_retail,v_wholesale,v_stock,coalesce(nullif(trim(p_payload->>'unit'),''),'kg'),true,'active',now())
  returning * into v_row;

  if v_stock > 0 then
    insert into public.tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
    values(gen_random_uuid()::text,v_sku,'IN',v_stock,'Stok awal saat SKU didaftarkan','PRODUCT_INITIAL_STOCK',v_sku);
  end if;
  return to_jsonb(v_row);
end
$function$;

-- Verification checklist executed in a transaction and rolled back:
-- duplicate SKU rejected; negative prices rejected on create and edit;
-- stale expectedStock rejected; SKU mutation rejected;
-- valid edit writes stock adjustment movement; archive preserves product
-- and stock movement history; hard delete is restricted by FK.
