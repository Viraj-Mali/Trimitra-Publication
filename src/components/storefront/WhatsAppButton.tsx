import { MessageCircle } from "lucide-react";

export function WhatsAppButton({ whatsappNumber }: { whatsappNumber: string }) {
  const digits = whatsappNumber.replace(/\D/g, "") || "919999999999";
  const href = `https://wa.me/${digits}?text=${encodeURIComponent(
    "Namaste Trimitra Publication, I have a question about your BAMS books."
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Trimitra Publication on WhatsApp"
      className="fixed bottom-4 right-4 z-40 inline-flex h-12 w-12 items-center justify-center gap-2 rounded-full bg-emerald-700 text-sm font-semibold text-white shadow-lg ring-2 ring-white/80 transition hover:bg-emerald-800 sm:h-11 sm:w-auto sm:px-4"
    >
      <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp Support</span>
    </a>
  );
}
