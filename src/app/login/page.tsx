"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import PWAInstallButton from "./PWAInstallButton";

const fieldStyle = { width: "100%", padding: 12, border: "1px solid #CBD5E1", borderRadius: 8, marginBottom: 14, boxSizing: "border-box" as const };
const labelStyle = { display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6, color: "#334155" };
const cardStyle = { width: "100%", background: "#fff", border: "1px solid #E2E8F0", borderRadius: 16, padding: 28, boxShadow: "0 12px 36px rgba(15,23,42,.08)", boxSizing: "border-box" as const };

export default function LoginPage() {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState("");
  const [password, setPassword] = useState("");
  const [newOwnerId, setNewOwnerId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [setupError, setSetupError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/login", { method: "GET", cache: "no-store" })
      .then(async response => {
        const status = await response.json();
        if (active) {
          setSetupRequired(response.ok && status.configured !== true);
          if (!response.ok) setError(status.error || "Status akun tidak dapat diperiksa.");
        }
      })
      .catch(() => { if (active) setError("Status akun owner tidak dapat diperiksa."); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ownerId, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Login gagal.");
      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Login gagal.");
    } finally { setLoading(false); }
  }

  async function submitSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSetupError(""); setCreating(true);
    try {
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId: newOwnerId, password: newPassword, confirmPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Akun owner gagal dibuat.");
      setSetupRequired(false);
      setOwnerId(newOwnerId);
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice("ID owner berhasil dibuat. Silakan login menggunakan ID dan password yang baru dibuat.");
    } catch (cause) {
      setSetupError(cause instanceof Error ? cause.message : "Akun owner gagal dibuat.");
    } finally { setCreating(false); }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, boxSizing: "border-box", background: "#F1F5F9" }}>
      <div style={{ width: "100%", maxWidth: setupRequired ? 860 : 400, position: "relative", paddingTop: 48 }}>
        <div style={{ position: "absolute", top: 0, right: 0, zIndex: 2 }}><PWAInstallButton /></div>
        <h1 aria-label="KasirQ" style={{ textAlign: "center", fontSize: 34, fontWeight: 800, letterSpacing: "-1.2px", margin: "0 0 28px" }}>
          <span style={{ color: "#0F172A" }}>Kasir</span><span style={{ color: "#16A34A" }}>Q</span>
        </h1>
        <div style={{ display: "grid", gridTemplateColumns: setupRequired ? "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" : "minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
          <form onSubmit={submitLogin} style={cardStyle}>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "#0F172A", margin: "0 0 20px" }}>Login</h2>
            <label htmlFor="ownerId" style={labelStyle}>ID Owner</label>
            <input id="ownerId" value={ownerId} onChange={e => setOwnerId(e.target.value)} autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" style={fieldStyle} />
            <label htmlFor="password" style={labelStyle}>Password</label>
            <input id="password" type="password" autoComplete="current-password" required maxLength={4} value={password} onChange={e => setPassword(e.target.value)} style={fieldStyle} />
            {error && <p role="alert" style={{ color: "#B91C1C", fontSize: 13, margin: "0 0 12px" }}>{error}</p>}
            {notice && <p role="status" style={{ color: "#15803D", fontSize: 13, margin: "0 0 12px" }}>{notice}</p>}
            <button type="submit" disabled={loading || checking || setupRequired} style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: "#0F172A", color: "#fff", fontWeight: 700, opacity: loading || checking || setupRequired ? .6 : 1 }}>
              {checking ? "Memeriksa akun..." : loading ? "Memeriksa..." : "Login"}
            </button>
            {setupRequired && <p style={{ color: "#64748B", fontSize: 12, margin: "12px 0 0" }}>Belum ada ID owner terdaftar. Buat akun di panel sebelah.</p>}
          </form>

          {setupRequired && (
            <form onSubmit={submitSetup} style={cardStyle}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: "#0F172A", margin: "0 0 8px" }}>Create Owner Account</h2>
              <p style={{ color: "#64748B", fontSize: 13, lineHeight: 1.5, margin: "0 0 18px" }}>Pendaftaran hanya tersedia satu kali. Akun ini memiliki akses owner ke seluruh modul.</p>
              <label htmlFor="newOwnerId" style={labelStyle}>Buat ID Owner</label>
              <input id="newOwnerId" value={newOwnerId} onChange={e => setNewOwnerId(e.target.value)} autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_-]{3,32}" placeholder="Contoh: ownerutama" style={fieldStyle} />
              <label htmlFor="newPassword" style={labelStyle}>Buat Password</label>
              <input id="newPassword" type="password" autoComplete="new-password" required minLength={1} maxLength={4} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Maksimal 4 karakter" style={fieldStyle} />
              <label htmlFor="confirmPassword" style={labelStyle}>Ulangi Password</label>
              <input id="confirmPassword" type="password" autoComplete="new-password" required minLength={1} maxLength={4} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} style={fieldStyle} />
              {setupError && <p role="alert" style={{ color: "#B91C1C", fontSize: 13, margin: "0 0 12px" }}>{setupError}</p>}
              <button type="submit" disabled={creating || checking} style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: "#16A34A", color: "#fff", fontWeight: 700, opacity: creating || checking ? .6 : 1 }}>
                {creating ? "Menyimpan akun..." : "Create ID"}
              </button>
            </form>
          )}
        </div>
        <footer style={{ marginTop: 18, textAlign: "center", color: "#64748B", fontSize: 12 }}>
          Powered by <span style={{ color: "#16A34A", fontWeight: 700 }}>HexaCore</span>
        </footer>
      </div>
    </main>
  );
}
