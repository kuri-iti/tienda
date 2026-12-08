// api/productos.js
// La tienda llama a esta dirección para saber qué productos mostrar.
// Los agotados SÍ se envían (con disponible: 0) para mostrarlos como "Sin stock".
// Solo se omiten los que tú decidiste quitar (ver pedidos.html).

import { PRODUCTOS, COSTO_ENVIO, ZONAS_GRATIS } from "./_catalogo.js";
import { redisConfigurado, vendidos, pipeline } from "./_redis.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Método no permitido" });

  const ids = PRODUCTOS.map((p) => p.id);
  let vend = {};
  let ocultos = {};
  const inventario = redisConfigurado();
  try {
    if (inventario) {
      vend = await vendidos(ids);
      const o = await pipeline(ids.map((id) => ["GET", `oculto:${id}`]));
      ids.forEach((id, i) => (ocultos[id] = Boolean(o[i])));
    }
  } catch (e) {
    return res.status(503).json({ error: "No se pudo leer el inventario." });
  }

  const productos = PRODUCTOS
    .filter((p) => !ocultos[p.id])
    .map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      path: p.path,
      img: p.img,
      xmas: Boolean(p.xmas),
      disponible: Math.max(0, p.stock - (vend[p.id] || 0)),
    }));

  return res.status(200).json({
    productos,
    inventario,
    envio: { costo: COSTO_ENVIO, zonasGratis: ZONAS_GRATIS },
  });
}
