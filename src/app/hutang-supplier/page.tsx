"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Purchase = {
  id: string; invoice_number?: string; total?: number; paid_amount?: number; remaining_amount?: number;
  due_date?: string | null; status?: string; created_at?: string; supplier?: { name?: string } | null;
};

const money = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);

export default function HutangSupplierPage() {
  const [rows, setRows] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [amounts, setAmounts] = useState<Record<string,string>>({});
  const [methods, setMethods] = useState<Record<string,"TUNAI"|"TRANSFER">>({});
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/purchases", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || "Data hutang supplier gagal dimuat.");
      setRows(result.data);
    } catch (e) { setError(e instanceof Error ? e.message : "Data hutang supplier gagal dimuat."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const outstanding = useMemo(() => rows.filter(x => x.status !== "CANCELLED" && Number(x.remaining_amount || 0) > 0), [rows]);
  const totalDebt = outstanding.reduce((sum,x) => sum + Number(x.remaining_amount || 0),0);
  const submit = async (purchase: Purchase) => {
    const amount = Number(amounts[purchase.id]);
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(purchase.remaining_amount || 0)) { setError("Nominal pembayaran harus lebih dari nol dan tidak melebihi sisa hutang."); return; }
    setError(""); setMessage("");
    try {
      const response = await fetch("/api/purchases/" + encodeURIComponent(purchase.id) + "/payments", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ amount, paymentMethod:methods[purchase.id] || "TUNAI" })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Pembayaran gagal dicatat.");
      setMessage("Pembayaran supplier berhasil dicatat.");
      setAmounts(current => ({...current,[purchase.id]:""}));
      await load();
    } catch(e) { setError(e instanceof Error ? e.message : "Pembayaran gagal dicatat."); }
  };
  return <main className="tw-main" style={{padding:24,display:"flex",flexDirection:"column",gap:18}}>
    <header className="tw-card" style={{padding:18,background:"#fff",border:"1px solid #CBD5E1",borderRadius:10}}>
      <h1 style={{margin:0,fontSize:"1.1rem",fontWeight:700,color:"#0F172A"}}>HUTANG &amp; PIUTANG SUPPLIER</h1>
      <p style={{margin:"6px 0 0",fontSize:".82rem",color:"#64748B"}}>Daftar pembelian tempo, pembayaran sebagian, dan sisa kewajiban kepada supplier.</p>
    </header>
    <section className="tw-card" style={{padding:18,background:"#fff",border:"1px solid #CBD5E1",borderRadius:10}}>
      <span style={{fontSize:".8rem",color:"#64748B"}}>TOTAL HUTANG SUPPLIER BELUM LUNAS</span>
      <div style={{fontSize:"1.5rem",fontWeight:800,color:"#B45309",marginTop:5}}>{money(totalDebt)}</div>
      <small style={{color:"#64748B"}}>{outstanding.length} invoice masih memiliki saldo hutang.</small>
    </section>
    {(error || message) && <div role="status" style={{padding:12,borderRadius:8,background:error?"#FEF2F2":"#ECFDF5",color:error?"#991B1B":"#065F46"}}>{error || message}</div>}
    <section className="tw-card" style={{padding:18,background:"#fff",border:"1px solid #CBD5E1",borderRadius:10}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
        <h2 style={{margin:0,fontSize:"1rem",color:"#0F172A"}}>DAFTAR HUTANG SUPPLIER</h2>
        <button type="button" onClick={() => void load()} style={{padding:"7px 11px",border:"1px solid #CBD5E1",borderRadius:6,background:"#fff",color:"#334155"}}>Muat ulang</button>
      </div>
      {loading ? <p>Memuat data...</p> : outstanding.length === 0 ? <p style={{color:"#64748B"}}>Belum ada hutang supplier yang belum lunas.</p> :
      <div style={{overflowX:"auto",marginTop:12}}>
        <table style={{width:"100%",borderCollapse:"collapse",minWidth:850,fontSize:".8rem"}}>
          <thead><tr style={{background:"#F8FAFC",textAlign:"left"}}>{["Invoice","Supplier","Tanggal Jatuh Tempo","Total","Terbayar","Sisa Hutang","Pembayaran"].map(x=><th key={x} style={{padding:10,borderBottom:"1px solid #E2E8F0"}}>{x}</th>)}</tr></thead>
          <tbody>{outstanding.map(p=><tr key={p.id}>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9"}}>{p.invoice_number || p.id}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9"}}>{p.supplier?.name || "Supplier tidak tercatat"}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9"}}>{p.due_date ? new Date(p.due_date+"T00:00:00").toLocaleDateString("id-ID") : "-"}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9",whiteSpace:"nowrap"}}>{money(Number(p.total || 0))}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9",whiteSpace:"nowrap"}}>{money(Number(p.paid_amount || 0))}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9",whiteSpace:"nowrap",fontWeight:700,color:"#B45309"}}>{money(Number(p.remaining_amount || 0))}</td>
            <td style={{padding:10,borderBottom:"1px solid #F1F5F9",minWidth:180}}>
              <input type="number" min="1" max={Number(p.remaining_amount)} placeholder="Nominal bayar" value={amounts[p.id] || ""} onChange={e=>setAmounts(current=>({...current,[p.id]:e.target.value}))} style={{width:135,padding:7,border:"1px solid #CBD5E1",borderRadius:6,color:"#0F172A"}}/>
              <select value={methods[p.id] || "TUNAI"} onChange={e=>setMethods(current=>({...current,[p.id]:e.target.value as "TUNAI"|"TRANSFER"}))} style={{marginLeft:5,padding:7,border:"1px solid #CBD5E1",borderRadius:6,background:"#fff",color:"#0F172A"}}><option value="TUNAI">Tunai</option><option value="TRANSFER">Transfer</option></select>
              <button type="button" onClick={()=>void submit(p)} style={{marginTop:6,padding:"7px 10px",border:0,borderRadius:6,background:"#059669",color:"#fff",fontWeight:600}}>Catat Pembayaran</button>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </main>;
}
