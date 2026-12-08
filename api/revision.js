// api/revision.js
// Guarda tu decisión sobre un producto agotado (solo con la clave de administrador):
//   quitar    -> deja de mostrarse en la tienda
//   mantener  -> sigue como "Sin stock" y se vuelve a preguntar en unos días
//   restaurar -> vuelve a mostrarse un producto que habías quitado

import { PRODUCTOS } from "./_catalogo.js";
import { claveValida } from "./_auth.js";
import { redisConfigurado, cmd } from "./_redis.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!process.env.ADMIN_KEY) return res.status(500).json({ error: "Falta configurar ADMIN_KEY en Vercel." });
  if (!claveValida(req.headers["x-admin-key"])) return res.status(401).json({ error: "Clave incorrecta." });
  if (!redisConfigurado()) return res.status(503).json({ error: "Base de datos no configurada." });

  const { id, accion } = req.body || {};
  if (!PRODUCTOS.find((p) => p.id === Number(id))) return res.status(400).json({ error: "Producto no válido" });

  try {
    if (accion === "quitar") await cmd("SET", `oculto:${Number(id)}`, "1");
    else if (accion === "restaurar") await cmd("DEL", `oculto:${Number(id)}`);
    else if (accion === "mantener") await cmd("SET", `revision:${Number(id)}`, new Date().toISOString());
    else return res.status(400).json({ error: "Acción no válida" });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "No se pudo guardar." });
  }
}
