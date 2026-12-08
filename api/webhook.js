// api/webhook.js
//
// Mercado Pago avisa aquí cuando un pago cambia de estado.
// Solo cuando el pago está APROBADO se descuenta el stock y el pedido
// queda registrado como pagado (para verlo en /pedidos.html).
// No confiamos en lo que llega en el aviso: volvemos a consultar el pago
// directamente a Mercado Pago con nuestra clave.

import { PRODUCTOS } from "./_catalogo.js";
import { redisConfigurado, cmd, pipeline } from "./_redis.js";

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") return res.status(405).end();

  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken || !redisConfigurado()) return res.status(500).json({ error: "Falta configuración" });

  const q = req.query || {};
  const b = req.body || {};
  const tipo = q.type || q.topic || b.type || b.topic;
  const paymentId = q["data.id"] || (b.data && b.data.id) || (tipo === "payment" ? q.id : null);

  // Solo nos interesan los avisos de pagos
  if (!paymentId || (tipo && tipo !== "payment")) return res.status(200).json({ ok: true, ignorado: true });

  try {
    const pr = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!pr.ok) return res.status(502).json({ error: "No se pudo consultar el pago" }); // MP reintenta
    const pago = await pr.json();

    if (pago.status !== "approved") return res.status(200).json({ ok: true, estado: pago.status });

    const ref = pago.external_reference;
    const raw = ref ? await cmd("GET", `order:${ref}`) : null;
    if (!raw) return res.status(200).json({ ok: true, sinPedido: true });
    const orden = JSON.parse(raw);

    // Evita descontar dos veces el mismo pago (MP puede avisar varias veces)
    const primera = await cmd("SET", `paid:${paymentId}`, "1", "NX", "EX", 60 * 60 * 24 * 60);
    if (primera === null) return res.status(200).json({ ok: true, repetido: true });

    // Descuenta stock
    const incrementos = orden.items.map((i) => ["INCRBY", `sold:${i.id}`, i.quantity]);
    const totales = await pipeline(incrementos);
    const sobrevendido = orden.items.some((i, idx) => {
      const p = PRODUCTOS.find((x) => x.id === i.id);
      return p && totales[idx] > p.stock;
    });

    orden.estado = "pagado";
    orden.pagado = new Date().toISOString();
    orden.pagoId = String(paymentId);
    orden.montoPagado = pago.transaction_amount;
    if (pago.transaction_amount !== orden.total) orden.montoDistinto = true;
    if (sobrevendido) orden.sobrevendido = true;

    await pipeline([
      ["SET", `order:${ref}`, JSON.stringify(orden)], // sin vencimiento: los pagados se guardan
      ["LPUSH", "orders:paid", ref],
      ...orden.items.map((i) => ["SET", `lastsale:${i.id}`, orden.pagado]),
    ]);

    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: "Error procesando el aviso" });
  }
}
