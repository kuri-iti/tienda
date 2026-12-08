// api/pedidos.js
// Lista los pedidos pagados (con los datos de entrega) y los productos agotados
// que conviene revisar. Solo para ti: requiere la clave ADMIN_KEY de Vercel.

import { PRODUCTOS, MAX_STOCK_REVISAR, DIAS_SIN_CONSULTAS } from "./_catalogo.js";
import { claveValida } from "./_auth.js";
import { redisConfigurado, cmd, pipeline, vendidos } from "./_redis.js";

const DIA = 24 * 60 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Método no permitido" });
  if (!process.env.ADMIN_KEY) return res.status(500).json({ error: "Falta configurar ADMIN_KEY en Vercel." });
  if (!claveValida(req.headers["x-admin-key"])) return res.status(401).json({ error: "Clave incorrecta." });
  if (!redisConfigurado()) return res.status(503).json({ error: "Base de datos no configurada." });

  try {
    const refs = await cmd("LRANGE", "orders:paid", 0, 199);
    const datos = await pipeline(refs.map((r) => ["GET", `order:${r}`]));
    const pedidos = datos.filter(Boolean).map((d) => JSON.parse(d));

    // Productos agotados
    const ids = PRODUCTOS.map((p) => p.id);
    const vend = await vendidos(ids);
    const extra = await pipeline(
      ids.flatMap((id) => [
        ["GET", `oculto:${id}`],
        ["GET", `lastsale:${id}`],
        ["GET", `lastconsulta:${id}`],
        ["GET", `revision:${id}`],
        ["GET", `consultas:${id}`],
      ])
    );
    const ahora = Date.now();
    const revisar = [];
    const ocultos = [];
    ids.forEach((id, i) => {
      const [oculto, ultimaVenta, ultimaConsulta, revision, consultas] = extra.slice(i * 5, i * 5 + 5);
      const p = PRODUCTOS.find((x) => x.id === id);
      if (oculto) { ocultos.push({ id, name: p.name }); return; }
      const agotado = p.stock - (vend[id] || 0) <= 0;
      if (!agotado || p.stock > MAX_STOCK_REVISAR || !ultimaVenta) return;
      const ultimoMovimiento = Math.max(
        Date.parse(ultimaVenta) || 0,
        Date.parse(ultimaConsulta) || 0,
        Date.parse(revision) || 0
      );
      const dias = Math.floor((ahora - ultimoMovimiento) / DIA);
      if (dias < DIAS_SIN_CONSULTAS) return;
      revisar.push({
        id, name: p.name, img: p.img, vendido: ultimaVenta,
        consultas: parseInt(consultas, 10) || 0, diasSinMovimiento: dias,
      });
    });

    return res.status(200).json({ pedidos, revisar, ocultos, diasRevision: DIAS_SIN_CONSULTAS });
  } catch (e) {
    return res.status(500).json({ error: "No se pudieron leer los pedidos." });
  }
}
