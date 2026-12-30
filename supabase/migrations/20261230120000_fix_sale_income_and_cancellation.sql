-- KasirQ: align sale income and cancellation reversal.
-- Cash/transfer income is the sale total, never the tender amount including change.
-- Debt income is only the amount actually received (initial payment + later installments).
-- Cancellation reverses the amount actually recognized as income.

CREATE OR REPLACE FUNCTION public.kasirq_create_sale(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_invoice text := nullif(trim(p_payload->>'invoiceNo'), '');
  v_customer text := coalesce(nullif(trim(p_payload->>'customerName'), ''), 'Umum / Tunai');
  v_customer_id text := nullif(trim(p_payload->>'customerId'), '');
  v_customer_price_tier text := 'retail';
  v_method text := lower(coalesce(p_payload->>'paymentMethod', 'tunai'));
  v_is_debt boolean;
  v_method_label text;
  v_paid numeric := coalesce(nullif(p_payload->>'pay','')::numeric, nullif(p_payload->>'payAmount','')::numeric, 0);
  v_total numeric := 0;
  v_change numeric := 0;
  v_remaining numeric := 0;
  v_date text := coalesce(p_payload->>'date', now()::text);
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_sku text;
  v_qty numeric;
  v_mode text;
  v_product record;
  v_price numeric;
  v_subtotal numeric;
  v_finance_income numeric := 0;
begin
  if v_invoice is null then raise exception 'INVALID_INVOICE'; end if;
  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_array_length(p_payload->'items') = 0 then
    raise exception 'INVALID_ITEMS';
  end if;
  if exists(select 1 from tw_sales_history where id = v_invoice) then raise exception 'DUPLICATE_INVOICE'; end if;

  if v_customer_id is not null then
    select name, price_tier into v_customer, v_customer_price_tier
    from tw_customers where id = v_customer_id;
    if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
    v_customer_price_tier := case when v_customer_price_tier = 'wholesale' then 'wholesale' else 'retail' end;
  end if;

  v_is_debt := v_method in ('piutang','bon');
  v_method_label := case when v_is_debt then 'Piutang' when v_method = 'transfer' then 'Transfer' else 'Tunai' end;
  if v_is_debt and v_customer_id is null then raise exception 'CUSTOMER_REQUIRED'; end if;

  for v_item in select value from jsonb_array_elements(p_payload->'items')
  loop
    v_sku := trim(coalesce(v_item->>'skuCode', v_item->>'productId', v_item->>'id', ''));
    v_qty := coalesce(nullif(v_item->>'qty','')::numeric, nullif(v_item->>'quantity','')::numeric, 0);
    v_mode := v_customer_price_tier;
    if v_sku = '' or v_qty <= 0 then raise exception 'INVALID_ITEM'; end if;

    select * into v_product from tw_products where "skuCode" = v_sku and coalesce(isactive,true) = true for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
    if coalesce(v_product.stock,0) < v_qty then raise exception 'INSUFFICIENT_STOCK'; end if;

    v_price := case when v_mode = 'wholesale'
      then coalesce(nullif(v_product."wholesalePrice",0), v_product."retailPrice", 0)
      else coalesce(v_product."retailPrice",0) end;
    if v_price < 0 then raise exception 'INVALID_PRICE'; end if;
    v_subtotal := round(v_price * v_qty, 2);
    v_total := v_total + v_subtotal;

    update tw_products set stock = coalesce(stock,0) - v_qty, updated_at = now() where "skuCode" = v_sku;
    insert into tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
      values ('MOV-' || gen_random_uuid()::text, v_sku, 'OUT', -v_qty, 'Penjualan ' || v_invoice, 'SALE', v_invoice);

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'skuCode',v_sku,'productId',v_sku,'name',v_product.name,'qty',v_qty,'quantity',v_qty,
      'unit',coalesce(v_product.unit,'kg'),'priceMode',v_mode,'sellPrice',v_price,
      'price',v_price,'buyPrice',coalesce(v_product."buyPrice",0),'subtotal',v_subtotal
    ));
  end loop;

  v_total := round(v_total,2);
  if p_payload ? 'total' and abs((p_payload->>'total')::numeric - v_total) > 0.01 then raise exception 'TOTAL_MISMATCH'; end if;
  if v_is_debt then
    if v_paid < 0 or v_paid > v_total then raise exception 'INVALID_PAYMENT'; end if;
  else
    if v_method_label = 'Transfer' then v_paid := v_total; end if;
    if v_paid < v_total then raise exception 'PAYMENT_INSUFFICIENT'; end if;
  end if;
  v_change := case when v_method_label = 'Tunai' then round(v_paid-v_total,2) else 0 end;
  v_remaining := round(v_total-v_paid,2);

  insert into tw_sales_history(id,date,items,total,paymentmethod,customername,customer_id,pay,"change",status)
    values(v_invoice,v_date,v_items,v_total,v_method_label,v_customer,v_customer_id,v_paid,v_change,case when v_is_debt then 'Bon' else v_method_label end);

  if v_customer <> 'Umum / Tunai' and v_customer_id is null and not exists(select 1 from tw_customers where lower(name)=lower(v_customer)) then
    insert into tw_customers(id,name) values('CUST-' || gen_random_uuid()::text,v_customer);
  end if;

  if v_is_debt then
    insert into tw_debts(id,trxid,customername,amount,paidamount,remainingamount,date,status)
      values('PIU-' || gen_random_uuid()::text,v_invoice,v_customer,v_total,v_paid,v_remaining, v_date,case when v_remaining <= 0 then 'Lunas' else 'Belum Lunas' end);
  end if;

  -- For cash and transfer, the full sale total is received; cash change is not income.
  -- For debt, only the initial payment is income at sale time.
  v_finance_income := case when v_is_debt then v_paid else v_total end;
  if v_finance_income > 0 then
    insert into tw_finances(id,date,type,category,amount,description,source_type,source_id)
      values('FIN-' || gen_random_uuid()::text,v_date,'Masuk','Penjualan',v_finance_income,'Pembayaran ' || v_invoice || ' - ' || v_customer,'SALE',v_invoice);
  end if;

  return jsonb_build_object('invoiceNo',v_invoice,'total',v_total,'paid',v_paid,'change',v_change,'remainingDebt',v_remaining,'customerId',v_customer_id,'priceTier',v_customer_price_tier,'items',v_items);
end;
$function$;

CREATE OR REPLACE FUNCTION public.kasirq_cancel_sale(p_sale_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_sale public.tw_sales_history%rowtype;
  v_item jsonb;
  v_sku text;
  v_qty numeric;
  v_debt public.tw_debts%rowtype;
  v_reversal_amount numeric := 0;
begin
  select * into v_sale from public.tw_sales_history where id = p_sale_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if upper(coalesce(v_sale.status,'')) in ('CANCELLED','DIBATALKAN') then raise exception 'ALREADY_CANCELLED'; end if;
  if jsonb_typeof(v_sale.items) <> 'array' then raise exception 'INVALID_HISTORY'; end if;

  -- Restore every sold item and record the reversal in the stock ledger.
  for v_item in select value from jsonb_array_elements(v_sale.items)
  loop
    v_sku := coalesce(v_item->>'skuCode',v_item->>'productId',v_item->>'id','');
    v_qty := coalesce(nullif(v_item->>'qty','')::numeric,nullif(v_item->>'quantity','')::numeric,0);
    if v_sku='' or v_qty<=0 then raise exception 'INVALID_HISTORY'; end if;
    update public.tw_products
      set stock=coalesce(stock,0)+v_qty, updated_at=now()
      where "skuCode"=v_sku;
    if not found then raise exception 'INVALID_HISTORY'; end if;
    insert into public.tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
      values('MOV-'||gen_random_uuid()::text,v_sku,'IN',v_qty,
        'Pembatalan penjualan '||p_sale_id,'SALE_REVERSAL',p_sale_id);
  end loop;

  -- For a debt sale, reverse only money actually collected (down-payment + installments).
  -- For cash/transfer, reverse the full sale total, not the tender amount that includes change.
  select * into v_debt from public.tw_debts where trxid=p_sale_id for update;
  if found then
    v_reversal_amount := coalesce(v_debt.paidamount,0);
    update public.tw_debts
      set status='Dibatalkan', remainingamount=0
      where id=v_debt.id;
  elsif lower(coalesce(v_sale.paymentmethod,''))='piutang'
        or upper(coalesce(v_sale.status,''))='BON' then
    v_reversal_amount := coalesce(v_sale.pay,0);
  else
    v_reversal_amount := coalesce(v_sale.total,0);
  end if;

  if v_reversal_amount > 0 then
    insert into public.tw_finances(id,date,type,category,amount,description,source_type,source_id)
      values('REV-'||gen_random_uuid()::text,now()::text,'Keluar','Pembatalan Penjualan',
        v_reversal_amount,'Pengembalian pembayaran transaksi '||p_sale_id,'SALE_REVERSAL',p_sale_id);
  end if;

  update public.tw_sales_history set status='CANCELLED' where id=p_sale_id;
  return jsonb_build_object('id',p_sale_id,'status','CANCELLED','reversedAmount',v_reversal_amount);
end;
$function$;
