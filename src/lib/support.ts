// Support contact details, read from the WHATSAPP_NUMBER setting (country code + digits, e.g. 919876543210).
export function whatsappInfo() {
  let d = (process.env.WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  if (d.length === 10) d = "91" + d; // 10-digit Indian number: assume +91
  const shown =
    d.startsWith("91") && d.length === 12
      ? `+91 ${d.slice(2, 7)} ${d.slice(7)}`
      : `+${d}`;
  return {
    digits: d,
    shown,
    link: (message: string) =>
      `https://wa.me/${d}?text=${encodeURIComponent(message)}`,
  };
}
