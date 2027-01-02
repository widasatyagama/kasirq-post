"use client";

import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function PWAInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        setMessage("Layanan instalasi belum siap. Periksa koneksi lalu muat ulang halaman.");
      });
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setMessage("KasirQ berhasil terpasang. Tombol instalasi tetap tersedia di halaman login.");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstall() {
    setMessage("");
    if (installed) {
      setMessage("KasirQ sudah terpasang pada perangkat atau profil browser ini. Untuk memasang ulang, hapus instalasi KasirQ dari perangkat terlebih dahulu.");
      return;
    }

    if (installPrompt) {
      setBusy(true);
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstalled(true);
          setMessage("Permintaan instalasi diterima. KasirQ akan tersedia dari perangkat Anda.");
        } else {
          setMessage("Instalasi belum dilakukan. Anda dapat menekan tombol ini kembali kapan saja.");
        }
        setInstallPrompt(null);
      } catch {
        setMessage("Prompt instalasi tidak dapat dibuka. Gunakan menu browser untuk memilih Instal aplikasi.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setMessage(isIOS
      ? "Untuk memasang di iPhone/iPad: tekan Bagikan, lalu pilih Tambahkan ke Layar Utama."
      : "Instalasi belum ditawarkan oleh browser. Buka menu browser (⋮ atau ⋯), lalu pilih Instal aplikasi atau Tambahkan ke layar utama. Pastikan halaman dibuka melalui HTTPS.");
  }

  return (
    <div style={{ width: "auto", margin: 0, textAlign: "right" }}>
      <button
        type="button"
        onClick={handleInstall}
        disabled={busy}
        aria-label="Instal aplikasi KasirQ"
        style={{
          width: "auto",
          maxWidth: "none",
          padding: "9px 12px",
          fontSize: 12,
          border: "1px solid #0B63CE",
          borderRadius: 9,
          background: "#0B63CE",
          color: "#FFFFFF",
          fontWeight: 700,
          cursor: busy ? "wait" : "pointer",
          opacity: busy ? 0.7 : 1,
          boxShadow: "0 4px 12px rgba(11,99,206,.18)",
        }}
      >
        {busy ? "Menyiapkan instalasi..." : "↓  Instal Aplikasi KasirQ"}
      </button>
      {message && (
        <p role="status" aria-live="polite" style={{ maxWidth: 260, margin: "8px 0 0 auto", color: installed ? "#15803D" : "#475569", fontSize: 12, lineHeight: 1.5 }}>
          {message}
        </p>
      )}
    </div>
  );
}
