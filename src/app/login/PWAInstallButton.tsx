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
    const previouslyInstalled = window.localStorage.getItem("kasirq_pwa_installed") === "1";
    setInstalled(standalone || previouslyInstalled);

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
      window.localStorage.setItem("kasirq_pwa_installed", "1");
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
          window.localStorage.setItem("kasirq_pwa_installed", "1");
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
    <div style={{ width: "100%", marginTop: 16, textAlign: "center" }}>
      <button
        type="button"
        onClick={handleInstall}
        disabled={busy}
        aria-label="Instal aplikasi KasirQ"
        style={{
          width: "100%",
          maxWidth: 400,
          padding: "12px 16px",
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
        <p role="status" aria-live="polite" style={{ maxWidth: 400, margin: "9px auto 0", color: installed ? "#15803D" : "#475569", fontSize: 12, lineHeight: 1.5 }}>
          {message}
        </p>
      )}
    </div>
  );
}
