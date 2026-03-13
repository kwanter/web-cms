"use client";

export function WhatsAppButton({ waNumber }: { waNumber: string }) {
  if (!waNumber.trim()) {
    return null;
  }

  const normalized = waNumber.replace(/[^\d]/g, "");

  return (
    <a
      href={`https://wa.me/${normalized}`}
      target="_blank"
      rel="noreferrer"
      className="whatsapp-float"
      aria-label="Hubungi WhatsApp"
    >
      WhatsApp
    </a>
  );
}
