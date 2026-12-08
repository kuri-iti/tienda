// api/_auth.js — valida la clave de administrador (variable ADMIN_KEY en Vercel)
import { timingSafeEqual } from "node:crypto";

export function claveValida(recibida) {
  const esperada = process.env.ADMIN_KEY || "";
  if (!esperada || !recibida) return false;
  const a = Buffer.from(String(recibida));
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}
