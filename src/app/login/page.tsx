"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/login", { method: "GET", cache: "no-store" })
      .then(async response => {
        const status = await response.json();
        if (active) setSetupRequired(!response.ok || status.configured !== true);
      })
      .catch(() => { if (active) setSetupRequired(true); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Login gagal.");
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Login gagal.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, boxSizing: "border-box", background: "#F1F5F9" }}>
      <div style={{ width: "100%", maxWidth: 400 }}>
        <form onSubmit={submit} style={{ width: "100%", background: "#fff", border: "1px solid #E2E8F0", borderRadius: 16, padding: 28, boxShadow: "0 12px 36px rgba(15,23,42,.08)", boxSizing: "border-box" }}>
          <div style={{ textAlign: "center", marginBottom: 26 }}>
            <h1 aria-label="KasirQ" style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-1.2px", marginBottom: 26 }}>
              <span style={{ color: "#0F172A" }}>Kasir</span><span style={{ color: "#16A34A" }}>Q</span>
            </h1>
          </div>
          {setupRequired && <p role="alert" style={{ color: "#92400E", fontSize: 13, marginBottom: 12 }}>Login belum aktif: konfigurasi password owner belum tersedia di Preview Vercel.</p>}
          <label htmlFor="ownerId" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" }}>ID Pemilik</label>
          <input id="ownerId" value={ownerId} readOnly autoComplete="username" required style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 16, boxSizing: "border-box" }} />
          <label htmlFor="password" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" }}>Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 16, boxSizing: "border-box" }} />
          {error && <p role="alert" style={{ color: "#B91C1C", fontSize: 13, marginBottom: 12 }}>{error}</p>}
          <button type="submit" disabled={loading} style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: "#0F172A", color: "#fff", fontWeight: 700 }}>
            {loading ? "Memeriksa..." : "Login"}
          </button>
        </form>
        <footer style={{ marginTop: 18, textAlign: "center", color: "#64748B", fontSize: 12 }}>
          Powered by <span style={{ color: "#16A34A", fontWeight: 700 }}>HexaCore</span>
        </footer>
      </div>
    </main>
  );
}
