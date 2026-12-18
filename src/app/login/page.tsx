"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Login gagal.");
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Login gagal.");
    } finally { setLoading(false); }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#F1F5F9" }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 400, background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 28, boxShadow: "0 12px 36px rgba(15,23,42,.08)" }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#0F172A", marginBottom: 6 }}>Masuk KasirQ</h1>
        <p style={{ color: "#64748B", fontSize: 14, marginBottom: 24 }}>Akses khusus pemilik.</p>
        <label htmlFor="ownerId" style={{ display: "block", color: "#334155", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>ID Pemilik</label>
        <input id="ownerId" value={ownerId} onChange={e => setOwnerId(e.target.value)} autoComplete="username" required style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 16 }} />
        <label htmlFor="password" style={{ display: "block", color: "#334155", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Password</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} style={{ width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 16 }} />
        {error && <p role="alert" style={{ color: "#B91C1C", fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <button type="submit" disabled={loading} style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: loading ? "#94A3B8" : "#0F172A", color: "#FFFFFF", fontWeight: 700, cursor: loading ? "wait" : "pointer" }}>{loading ? "Memeriksa..." : "Masuk"}</button>
      </form>
    </main>
  );
}
