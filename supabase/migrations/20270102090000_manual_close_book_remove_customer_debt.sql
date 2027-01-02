-- Close Book manual and remove the retired customer-debt sales path.
-- Historical sales and finance rows are preserved.
create table if not exists public.tw_close_books (
  id uuid primary key default gen_random_uuid(),
  period_start timestamptz not null,
  period_end timestamptz not null,
  sales_cash numeric not null default 0,
  sales_transfer numeric not null default 0,
  sales_total numeric not null default 0,
  purchase_cash numeric not null default 0,
  purchase_tempo numeric not null default 0,
  finance_income numeric not null default 0,
  finance_expense numeric not null default 0,
  system_cash numeric not null default 0,
  physical_cash numeric not null,
  cash_difference numeric not null,
  snapshot jsonb not null default '{}'::jsonb,
  closed_at timestamptz not null default now(),
  closed_by text,
  constraint tw_close_books_period_check check (period_end > period_start)
);
create index if not exists tw_close_books_closed_at_idx on public.tw_close_books(closed_at desc);

create or replace function public.kasirq_create_sale(p_payload jsonb)
returns jsonb language plpgsql set search_path=public as $$
declare
  v_invoice text := nullif(trim(p_payload->>'invoiceNo'),'');
  v_customer text := coalesce(nullif(trim(p_payload->>'customerName'),''),'Umum / Tunai');
  v_customer_id text := nullif(trim(p_payload->>'customerId'),'');
  v_tier text := 'retail';
  v_method text := lower(coalesce(p_payload->>'paymentMethod','tunai'));
  v_method_label text;
  v_paid numeric := coalesce(nullif(p_payload->>'pay','')::numeric,nullif(p_payload->>'payAmount','')::numeric,0);
  v_total numeric := 0;
  v_change numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_sku text;
  v_qty numeric;
  v_product record;
  v_price numeric;
  v_subtotal numeric;
begin
  if v_invoice is null then raise exception 'INVALID_INVOICE'; end if;
  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_array_length(p_payload->'items')=0 then raise exception 'INVALID_ITEMS'; end if;
  if v_method not in ('tunai','cash','terbayar','transfer') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  v_method_label := case when v_method='transfer' then 'Transfer' else 'Tunai' end;
  if exists(select 1 from tw_sales_history where id=v_invoice) then raise exception 'DUPLICATE_INVOICE'; end if;
  if v_customer_id is not null then
    select name,price_tier into v_customer,v_tier from tw_customers where id=v_customer_id;
    if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
    v_tier := case when v_tier='wholesale' then 'wholesale' else 'retail' end;
  end if;
  for v_item in select value from jsonb_array_elements(p_payload->'items') loop
    v_sku := trim(coalesce(v_item->>'skuCode',v_item->>'productId',v_item->>'id',''));
    v_qty := coalesce(nullif(v_item->>'qty','')::numeric,nullif(v_item->>'quantity','')::numeric,0);
    if v_sku='' or v_qty<=0 then raise exception 'INVALID_ITEM'; end if;
    select * into v_product from tw_products where "skuCode"=v_sku and coalesce(isactive,true)=true for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
    if coalesce(v_product.stock,0)<v_qty then raise exception 'INSUFFICIENT_STOCK'; end if;
    v_price := case when v_tier='wholesale' then coalesce(nullif(v_product."wholesalePrice",0),v_product."retailPrice",0) else coalesce(v_product."retailPrice",0) end;
    if v_price<0 then raise exception 'INVALID_PRICE'; end if;
    v_subtotal := round(v_price*v_qty,2);
    v_total := v_total+v_subtotal;
    update tw_products set stock=coalesce(stock,0)-v_qty,updated_at=now() where "skuCode"=v_sku;
    insert into tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
      values('MOV-'||gen_random_uuid()::text,v_sku,'OUT',-v_qty,'Penjualan '||v_invoice,'SALE',v_invoice);
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'skuCode',v_sku,'productId',v_sku,'name',v_product.name,'qty',v_qty,'quantity',v_qty,
      'unit',coalesce(v_product.unit,'kg'),'priceMode',v_tier,'sellPrice',v_price,'price',v_price,
      'buyPrice',coalesce(v_product."buyPrice",0),'subtotal',v_subtotal));
  end loop;
  v_total := round(v_total,2);
  if p_payload ? 'total' and abs((p_payload->>'total')::numeric-v_total)>0.01 then raise exception 'TOTAL_MISMATCH'; end if;
  if v_method_label='Transfer' then v_paid:=v_total; end if;
  if v_paid<v_total or v_paid<0 then raise exception 'PAYMENT_INSUFFICIENT'; end if;
  v_change := case when v_method_label='Tunai' then round(v_paid-v_total,2) else 0 end;
  insert into tw_sales_history(id,date,items,total,paymentmethod,customername,customer_id,pay,"change",status)
    values(v_invoice,coalesce(p_payload->>'date',now()::text),v_items,v_total,v_method_label,v_customer,v_customer_id,v_paid,v_change,v_method_label);
  if v_customer<>'Umum / Tunai' and v_customer_id is null and not exists(select 1 from tw_customers where lower(name)=lower(v_customer)) then
    insert into tw_customers(id,name) values('CUST-'||gen_random_uuid()::text,v_customer);
  end if;
  insert into tw_finances(id,date,type,category,amount,description,source_type,source_id)
    values('FIN-'||gen_random_uuid()::text,coalesce(p_payload->>'date',now()::text),'Masuk','Penjualan',v_total,'Pembayaran '||v_invoice||' - '||v_customer,'SALE',v_invoice);
  return jsonb_build_object('invoiceNo',v_invoice,'total',v_total,'paid',v_paid,'change',v_change,'remainingDebt',0,'customerId',v_customer_id,'priceTier',v_tier,'items',v_items);
end;
$$;

create or replace function public.kasirq_cancel_sale(p_sale_id text)
returns jsonb language plpgsql set search_path=public as $$
declare
  v_sale tw_sales_history%rowtype;
  v_item jsonb;
  v_sku text;
  v_qty numeric;
  v_refund numeric := 0;
begin
  select * into v_sale from tw_sales_history where id=p_sale_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if upper(coalesce(v_sale.status,'')) in ('CANCELLED','DIBATALKAN') then raise exception 'ALREADY_CANCELLED'; end if;
  if jsonb_typeof(v_sale.items)<>'array' then raise exception 'INVALID_HISTORY'; end if;
  for v_item in select value from jsonb_array_elements(v_sale.items) loop
    v_sku:=coalesce(v_item->>'skuCode',v_item->>'productId',v_item->>'id','');
    v_qty:=coalesce(nullif(v_item->>'qty','')::numeric,nullif(v_item->>'quantity','')::numeric,0);
    if v_sku='' or v_qty<=0 then raise exception 'INVALID_HISTORY'; end if;
    update tw_products set stock=coalesce(stock,0)+v_qty,updated_at=now() where "skuCode"=v_sku;
    if not found then raise exception 'INVALID_HISTORY'; end if;
    insert into tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
      values('MOV-'||gen_random_uuid()::text,v_sku,'IN',v_qty,'Pembatalan penjualan '||p_sale_id,'SALE_REVERSAL',p_sale_id);
  end loop;
  v_refund:=case when v_sale.paymentmethod='Transfer' then coalesce(v_sale.total,0) else coalesce(v_sale.pay,0) end;
  if v_refund>0 then
    insert into tw_finances(id,date,type,category,amount,description,source_type,source_id)
      values('REV-'||gen_random_uuid()::text,now()::text,'Keluar','Pembatalan Penjualan',v_refund,'Pengembalian pembayaran transaksi '||p_sale_id,'SALE_REVERSAL',p_sale_id);
  end if;
  update tw_sales_history set status='CANCELLED' where id=p_sale_id;
  return jsonb_build_object('id',p_sale_id,'status','CANCELLED','reversedAmount',v_refund);
end;
$$;

create or replace function public.kasirq_close_book(p_physical_cash numeric, p_closed_by text default null)
returns jsonb language plpgsql set search_path=public as $$
declare
  v_end timestamptz := clock_timestamp();
  v_start timestamptz;
  v_sales_cash numeric := 0;
  v_sales_transfer numeric := 0;
  v_sales_total numeric := 0;
  v_purchase_cash numeric := 0;
  v_purchase_tempo numeric := 0;
  v_income numeric := 0;
  v_expense numeric := 0;
  v_system_cash numeric := 0;
  v_id uuid;
  v_snapshot jsonb;
begin
  if p_physical_cash is null or p_physical_cash<0 then raise exception 'INVALID_PHYSICAL_CASH'; end if;
  perform pg_advisory_xact_lock(hashtext('kasirq_close_book'));
  select coalesce(max(period_end),'-infinity'::timestamptz) into v_start from tw_close_books;
  if v_start='-infinity'::timestamptz then
    select coalesce(min(created_at),v_end) into v_start from (
      select created_at from tw_sales_history
      union all select created_at from tw_finances
      union all select created_at from tw_purchases
    ) activity;
  end if;
  if v_end<=v_start then raise exception 'EMPTY_PERIOD'; end if;
  select
    coalesce(sum(case when lower(paymentmethod)='tunai' then total else 0 end),0),
    coalesce(sum(case when lower(paymentmethod)='transfer' then total else 0 end),0),
    coalesce(sum(total),0)
  into v_sales_cash,v_sales_transfer,v_sales_total
  from tw_sales_history where created_at>v_start and created_at<=v_end
    and upper(coalesce(status,'')) not in ('CANCELLED','DIBATALKAN');
  select coalesce(sum(case when upper(coalesce(status,'')) in ('TEMPO','UNPAID','BELUM LUNAS') then total else 0 end),0),
         coalesce(sum(case when upper(coalesce(status,'')) not in ('TEMPO','UNPAID','BELUM LUNAS') then total else 0 end),0)
  into v_purchase_tempo,v_purchase_cash
  from tw_purchases where created_at>v_start and created_at<=v_end;
  select coalesce(sum(case when lower(type) in ('masuk','pemasukan') then amount else 0 end),0),
         coalesce(sum(case when lower(type) in ('keluar','pengeluaran') then amount else 0 end),0)
  into v_income,v_expense from tw_finances where created_at>v_start and created_at<=v_end;
  -- Transfer receipts are not physical cash and must be excluded from the drawer balance.
  v_system_cash:=v_income-v_expense-v_sales_transfer;
  v_snapshot:=jsonb_build_object(
    'periodStart',v_start,'periodEnd',v_end,
    'sales',jsonb_build_object('cash',v_sales_cash,'transfer',v_sales_transfer,'total',v_sales_total),
    'purchases',jsonb_build_object('cash',v_purchase_cash,'tempo',v_purchase_tempo),
    'finance',jsonb_build_object('income',v_income,'expense',v_expense),
    'systemCash',v_system_cash,'physicalCash',p_physical_cash,'difference',p_physical_cash-v_system_cash
  );
  insert into tw_close_books(period_start,period_end,sales_cash,sales_transfer,sales_total,purchase_cash,purchase_tempo,finance_income,finance_expense,system_cash,physical_cash,cash_difference,snapshot,closed_by)
  values(v_start,v_end,v_sales_cash,v_sales_transfer,v_sales_total,v_purchase_cash,v_purchase_tempo,v_income,v_expense,v_system_cash,p_physical_cash,p_physical_cash-v_system_cash,v_snapshot,nullif(trim(p_closed_by),'')) returning id into v_id;
  return jsonb_build_object('id',v_id,'snapshot',v_snapshot,'closedAt',v_end);
end;
$$;

drop function if exists public.kasirq_record_debt_payment(text,numeric);
-- Safe because this project currently has zero rows in tw_debts. RESTRICT prevents
-- removal if an undiscovered database object still depends on this legacy table.
drop table if exists public.tw_debts restrict;
