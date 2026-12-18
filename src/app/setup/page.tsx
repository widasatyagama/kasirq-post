"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function OwnerSetupPage() {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/setup", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (active) setAvailable(response.ok && result.configured === false);
      })
      .catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId, password, confirmPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Akun owner gagal dibuat.");
      router.replace("/login?created=1");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Akun owner gagal dibuat.");
    } finally { setLoading(false); }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, boxSizing: "border-box", background: "#F1F5F9" }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <form onSubmit={submit} style={{ width: "100%", background: "#fff", border: "1px solid #E2E8F0", borderRadius: 16, padding: 28, boxShadow: "0 12px 36px rgba(15,23,42,.08)", boxSizing: "border-box" }}>
          <div style={{ textAlign: "center", marginBottom: 26 }}>
            <h1 aria-label="KasirQ" style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-1.2px", margin: 0 }}>
              <span style={{ color: "#0F172A" }}>Kasir</span><span style={{ color: "#16A34A" }}>Q</span>
            </h1>
          </div>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: "#0F172A", margin: "0 0 8px" }}>Create Owner Account</h2>
          <p style={{ color: "#64748B", fontSize: 13, lineHeight: 1.5, margin: "0 0 18px" }}>Buat satu ID owner untuk akses seluruh modul. Pendaftaran hanya tersedia satu kali.</p>
          {available === false && <p role="alert" style={{ color: "#92400E", fontSize: 13, marginBottom: 14 }}>Pendaftaran tidak tersedia atau akun owner sudah dibuat. <a href="/login" style={{ color: "#15803D", fontWeight: 700 }}>Kembali ke login</a></p>}
          <label htmlFor="ownerId" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" }}>Buat ID Owner</label>
          <input id="ownerId" value={ownerId} onChange={e => setOwnerId(e.target.value)} autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" placeholder="Contoh: ownerutama" disabled={available !== true} style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 14, boxSizing: "border-box" }} />
          <label htmlFor="password" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" }}>Buat Password</label>
          <input id="password" type="password" autoComplete="new-password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} disabled={available !== true} placeholder="Minimal 12 karakter" style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 14, boxSizing: "border-box" }} />
          <label htmlFor="confirmPassword" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" }}>Ulangi Password</label>
          <input id="confirmPassword" type="password" autoComplete="new-password" required minLength={12} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={available !== true} style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 16, boxSizing: "border-box" }} />
          {error && <p role="alert" style={{ color: "#B91C1C", fontSize: 13, marginBottom: 12 }}>{error}</p>}
          <button type="submit" disabled={loading || available !== true} style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: "#0F172A", color: "#fff", fontWeight: 700, opacity: loading || available !== true ? .6 : 1 }}>
            {loading ? "Menyimpan akun..." : "Buat Owner Account"}
          </button>
          <a href="/login" style={{ display: "block", textAlign: "center", marginTop: 14, color: "#64748B", fontSize: 13 }}>Kembali ke Login</a>
        </form>
        <footer style={{ marginTop: 18, textAlign: "center", color: "#64748B", fontSize: 12 }}>
          Powered by <span style={{ color: "#16A34A", fontWeight: 700 }}>HexaCore</span>
        </footer>
      </div>
    </main>
  );
}
