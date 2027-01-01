-- Supplier-only payables. Customer receivables are intentionally not used.
alter table public.tw_purchases
  add column if not exists payment_method text not null default 'TUNAI',
  add column if not exists due_date date,
  add column if not exists paid_amount numeric not null default 0,
  add column if not exists remaining_amount numeric not null default 0;

alter table public.tw_purchases drop constraint if exists tw_purchases_payment_method_check;
alter table public.tw_purchases add constraint tw_purchases_payment_method_check
  check (payment_method in ('TUNAI','TEMPO'));
alter table public.tw_purchases drop constraint if exists tw_purchases_tempo_due_date_check;
alter table public.tw_purchases add constraint tw_purchases_tempo_due_date_check
  check ((payment_method = 'TEMPO' and due_date is not null) or payment_method = 'TUNAI');

-- Backfill existing purchases as fully paid to avoid inventing historical supplier debt.
update public.tw_purchases
set payment_method = 'TUNAI', paid_amount = total, remaining_amount = 0
where paid_amount = 0 and remaining_amount = 0;

alter table public.tw_purchases drop constraint if exists tw_purchases_payment_amounts_check;
alter table public.tw_purchases add constraint tw_purchases_payment_amounts_check
  check (paid_amount >= 0 and remaining_amount >= 0 and paid_amount + remaining_amount = total);

create table if not exists public.tw_supplier_payments (
  id text primary key,
  purchase_id text not null references public.tw_purchases(id) on delete restrict,
  amount numeric not null check (amount > 0),
  payment_method text not null default 'TUNAI' check (payment_method in ('TUNAI','TRANSFER')),
  paid_at timestamptz not null default now(),
  note text
);
create index if not exists tw_supplier_payments_purchase_id_idx on public.tw_supplier_payments(purchase_id);
alter table public.tw_supplier_payments enable row level security;
drop policy if exists kasirq_single_owner_anon_all on public.tw_supplier_payments;
create policy kasirq_single_owner_anon_all on public.tw_supplier_payments for all to anon using (true) with check (true);
drop policy if exists kasirq_single_owner_authenticated_all on public.tw_supplier_payments;
create policy kasirq_single_owner_authenticated_all on public.tw_supplier_payments for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.tw_supplier_payments to anon, authenticated;

create or replace function public.kasirq_create_purchase(p_payload jsonb)
returns jsonb language plpgsql set search_path to 'public' as $function$
declare
  v_purchase_id text := 'PUR-' || gen_random_uuid()::text;
  v_invoice text := nullif(trim(p_payload->>'invoiceNumber'), '');
  v_supplier text := nullif(trim(p_payload->>'supplierId'), '');
  v_payment_method text := upper(coalesce(nullif(p_payload->>'paymentMethod',''),'TUNAI'));
  v_due_date date := nullif(p_payload->>'dueDate','')::date;
  v_total numeric;
  v_subtotal numeric := 0;
  v_item jsonb;
  v_sku text;
  v_qty numeric;
  v_cost numeric;
  v_product public.tw_products%rowtype;
  v_items jsonb := '[]'::jsonb;
  v_paid numeric;
  v_remaining numeric;
begin
  if v_invoice is null then v_invoice := 'PO-' || extract(epoch from clock_timestamp())::bigint::text; end if;
  if v_payment_method not in ('TUNAI','TEMPO') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  if v_payment_method = 'TEMPO' and v_due_date is null then raise exception 'DUE_DATE_REQUIRED'; end if;
  if v_payment_method = 'TUNAI' then v_due_date := null; end if;
  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_array_length(p_payload->'items') = 0 then raise exception 'ITEMS_REQUIRED'; end if;
  if exists(select 1 from public.tw_purchases where invoice_number = v_invoice) then raise exception 'DUPLICATE_INVOICE'; end if;
  if v_supplier is not null and not exists(select 1 from public.tw_suppliers where id = v_supplier) then raise exception 'SUPPLIER_NOT_FOUND'; end if;
  if v_payment_method = 'TEMPO' and v_supplier is null then raise exception 'SUPPLIER_REQUIRED_FOR_TEMPO'; end if;

  for v_item in select value from jsonb_array_elements(p_payload->'items') loop
    v_sku := nullif(trim(coalesce(v_item->>'skuCode', v_item->>'productId')), '');
    v_qty := nullif(coalesce(v_item->>'quantity', v_item->>'qty', v_item->>'qtyToAdd'), '')::numeric;
    if v_sku is null or v_qty is null or v_qty <= 0 then raise exception 'INVALID_ITEM'; end if;
    select * into v_product from public.tw_products where "skuCode" = v_sku and coalesce(isactive,true) = true for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
    v_cost := coalesce(nullif(v_item->>'unitCost','')::numeric, v_product."buyPrice", 0);
    if v_cost < 0 then raise exception 'INVALID_ITEM'; end if;
    v_subtotal := v_subtotal + (v_qty * v_cost);
    v_items := v_items || jsonb_build_array(jsonb_build_object('sku',v_sku,'quantity',v_qty,'unitCost',v_cost,'name',v_product.name));
  end loop;

  v_total := round(coalesce(nullif(p_payload->>'total','')::numeric, v_subtotal),2);
  if v_total < 0 or abs(v_total-v_subtotal) > 0.01 then raise exception 'INVALID_TOTAL'; end if;
  v_paid := case when v_payment_method = 'TUNAI' then v_total else 0 end;
  v_remaining := v_total-v_paid;
  insert into public.tw_purchases(id,invoice_number,supplier_id,subtotal,total,status,payment_method,due_date,paid_amount,remaining_amount)
  values(v_purchase_id,v_invoice,v_supplier,v_subtotal,v_total,'RECEIVED',v_payment_method,v_due_date,v_paid,v_remaining);

  for v_item in select value from jsonb_array_elements(v_items) loop
    v_sku := v_item->>'sku'; v_qty := (v_item->>'quantity')::numeric; v_cost := (v_item->>'unitCost')::numeric;
    insert into public.tw_purchase_items(id,purchase_id,product_id,quantity,unit_cost,subtotal)
    values(gen_random_uuid()::text,v_purchase_id,v_sku,v_qty,v_cost,v_qty*v_cost);
    update public.tw_products set stock=coalesce(stock,0)+v_qty,
      "buyPrice"=case when v_cost>0 then v_cost else "buyPrice" end, updated_at=now()
    where "skuCode"=v_sku;
    insert into public.tw_stock_movements(id,product_id,type,quantity,source_type,source_id,note)
    values(gen_random_uuid()::text,v_sku,'IN',v_qty,'PURCHASE',v_purchase_id,'Barang masuk dari pembelian '||v_invoice);
  end loop;

  if v_paid > 0 then
    insert into public.tw_supplier_payments(id,purchase_id,amount,payment_method,note)
    values('SPAY-'||gen_random_uuid()::text,v_purchase_id,v_paid,'TUNAI','Pembayaran awal pembelian '||v_invoice);
    insert into public.tw_finances(id,date,type,category,amount,description,source_type,source_id)
    values('FIN-'||gen_random_uuid()::text,now()::text,'Keluar','Pembelian',v_paid,'Pembayaran pembelian '||v_invoice,'PURCHASE',v_purchase_id);
  end if;
  return jsonb_build_object('id',v_purchase_id,'invoiceNumber',v_invoice,'supplierId',v_supplier,'subtotal',v_subtotal,'total',v_total,'status','RECEIVED','paymentMethod',v_payment_method,'dueDate',v_due_date,'paidAmount',v_paid,'remainingAmount',v_remaining,'items',v_items);
end;
$function$;

create or replace function public.kasirq_record_supplier_payment(
  p_purchase_id text, p_amount numeric, p_payment_method text default 'TUNAI', p_note text default null
) returns jsonb language plpgsql set search_path to 'public' as $function$
declare
  v_purchase public.tw_purchases%rowtype;
  v_method text := upper(coalesce(nullif(p_payment_method,''),'TUNAI'));
  v_paid numeric;
  v_remaining numeric;
  v_payment_id text := 'SPAY-'||gen_random_uuid()::text;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_PAYMENT_AMOUNT'; end if;
  if v_method not in ('TUNAI','TRANSFER') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  select * into v_purchase from public.tw_purchases where id=p_purchase_id for update;
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  if v_purchase.status='CANCELLED' then raise exception 'PURCHASE_CANCELLED'; end if;
  if v_purchase.remaining_amount <= 0 then raise exception 'PURCHASE_ALREADY_PAID'; end if;
  if p_amount > v_purchase.remaining_amount then raise exception 'PAYMENT_EXCEEDS_REMAINING'; end if;
  v_paid := v_purchase.paid_amount + p_amount;
  v_remaining := v_purchase.total - v_paid;
  insert into public.tw_supplier_payments(id,purchase_id,amount,payment_method,note)
  values(v_payment_id,p_purchase_id,p_amount,v_method,nullif(trim(p_note),''));
  update public.tw_purchases set paid_amount=v_paid,remaining_amount=v_remaining,updated_at=now() where id=p_purchase_id;
  insert into public.tw_finances(id,date,type,category,amount,description,source_type,source_id)
  values('FIN-'||gen_random_uuid()::text,now()::text,'Keluar','Pembayaran Hutang Supplier',p_amount,
    'Pembayaran hutang supplier untuk invoice '||v_purchase.invoice_number,'SUPPLIER_PAYMENT',v_payment_id);
  return jsonb_build_object('paymentId',v_payment_id,'purchaseId',p_purchase_id,'paidAmount',v_paid,'remainingAmount',v_remaining,'paymentStatus',case when v_remaining=0 then 'LUNAS' else 'BELUM LUNAS' end);
end;
$function$;

create or replace function public.kasirq_cancel_purchase(p_purchase_id text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_purchase public.tw_purchases%rowtype;
  v_item public.tw_purchase_items%rowtype;
  v_product public.tw_products%rowtype;
begin
  select * into v_purchase from public.tw_purchases where id=p_purchase_id for update;
  if not found then raise exception 'PURCHASE_NOT_FOUND'; end if;
  if v_purchase.status='CANCELLED' then raise exception 'PURCHASE_ALREADY_CANCELLED'; end if;
  for v_item in select * from public.tw_purchase_items where purchase_id=p_purchase_id order by id loop
    select * into v_product from public.tw_products where "skuCode"=v_item.product_id for update;
    if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
    if coalesce(v_product.stock,0)<v_item.quantity then raise exception 'INSUFFICIENT_STOCK'; end if;
    update public.tw_products set stock=coalesce(stock,0)-v_item.quantity,updated_at=now() where "skuCode"=v_item.product_id;
    insert into public.tw_stock_movements(id,product_id,type,quantity,note,source_type,source_id)
    values('MOV-'||gen_random_uuid()::text,v_item.product_id,'OUT',-v_item.quantity,'Pembatalan pembelian '||v_purchase.invoice_number,'PURCHASE_REVERSAL',p_purchase_id);
  end loop;
  if v_purchase.paid_amount > 0 then
    insert into public.tw_finances(id,date,type,category,amount,description,source_type,source_id)
    values('REV-'||gen_random_uuid()::text,now()::text,'Masuk','Pengembalian Pembelian',v_purchase.paid_amount,
      'Pengembalian dana pembelian '||v_purchase.invoice_number,'PURCHASE_REVERSAL',p_purchase_id);
  end if;
  update public.tw_purchases set status='CANCELLED',remaining_amount=0,updated_at=now() where id=p_purchase_id;
  return jsonb_build_object('id',p_purchase_id,'invoiceNumber',v_purchase.invoice_number,'status','CANCELLED','reversedAmount',v_purchase.paid_amount);
end;
$function$;

revoke all on function public.kasirq_record_supplier_payment(text,numeric,text,text) from public;
grant execute on function public.kasirq_record_supplier_payment(text,numeric,text,text) to anon, authenticated;
