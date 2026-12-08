// api/consulta.js
// Se llama cuando alguien toca "Consultar por nuevo stock" de un producto agotado.
// Solo anota la fecha y cuenta cuántas consultas hubo (para saber si hay interés).

import { PRODUCTOS } from "./_catalogo.js";
import { redisConfigurado, pipeline } from "./_redis.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  const id = Number((req.body || {}).id);
  if (!PRODUCTOS.find((p) => p.id === id)) return res.status(400).json({ error: "Producto no válido" });
  if (!redisConfigurado()) return res.status(200).json({ ok: true });
  try {
    await pipeline([
      ["INCR", `consultas:${id}`],
      ["SET", `lastconsulta:${id}`, new Date().toISOString()],
    ]);
  } catch (e) {}
  return res.status(200).json({ ok: true });
}
