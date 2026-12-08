// api/create-preference.js
//
// Recibe el carrito + los datos del cliente desde la tienda, y:
//   1. valida los datos (nombre, teléfono, correo, región, comuna, dirección),
//   2. revisa el stock y recalcula precios y envío EN EL SERVIDOR (no confía en la página),
//   3. guarda el pedido como "pendiente",
//   4. le pide a Mercado Pago el cobro por el total exacto y devuelve el link de pago.
// El stock se descuenta recién cuando el pago queda aprobado (ver webhook.js).
//
// Variables en Vercel: MP_ACCESS_TOKEN, SITE_URL, y las de la base de datos
// (KV_REST_API_URL / KV_REST_API_TOKEN) que crea Upstash.

import { randomUUID } from "node:crypto";
import { PRODUCTOS, calcularEnvio } from "./_catalogo.js";
import { redisConfigurado, vendidos, cmd } from "./_redis.js";

const limpiar = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function validarCliente(c = {}) {
  const cliente = {
    nombre: limpiar(c.nombre, 80),
    telefono: limpiar(c.telefono, 20),
    correo: limpiar(c.correo, 120).toLowerCase(),
    region: limpiar(c.region, 60),
    comuna: limpiar(c.comuna, 60),
    direccion: limpiar(c.direccion, 160),
  };
  const errores = {};
  if (cliente.nombre.length < 3 || !/\s/.test(cliente.nombre)) errores.nombre = "Escribe tu nombre y apellido.";

  let tel = cliente.telefono.replace(/[\s\-()]/g, "");
  if (tel.startsWith("+56")) tel = tel.slice(3);
  else if (tel.startsWith("56") && tel.length === 11) tel = tel.slice(2);
  if (!/^9\d{8}$/.test(tel)) errores.telefono = "Teléfono chileno de 9 dígitos que parta con 9.";
  else cliente.telefono = "+56" + tel;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cliente.correo)) errores.correo = "Correo no válido.";
  if (!cliente.region) errores.region = "Elige tu región.";
  if (!cliente.comuna) errores.comuna = "Elige tu comuna.";
  if (cliente.direccion.length < 5 || !/\d/.test(cliente.direccion))
    errores.direccion = "Escribe calle y número (ej: Los Aromos 123).";
  return { cliente, errores };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });

  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    return res.status(500).json({ error: "Falta configurar MP_ACCESS_TOKEN en las variables de entorno de Vercel." });
  }
  if (!redisConfigurado()) {
    return res.status(503).json({ error: "Falta activar la base de datos de inventario (Upstash) en Vercel." });
  }

  const { items, cliente: clienteIn } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "El carrito llegó vacío." });
  }

  const { cliente, errores } = validarCliente(clienteIn);
  if (Object.keys(errores).length) {
    return res.status(400).json({ error: "Revisa los datos de entrega.", campos: errores });
  }

  // Une líneas repetidas y valida productos
  const pedido = {};
  for (const it of items) {
    const id = Number(it.id);
    const q = parseInt(it.quantity, 10);
    if (!PRODUCTOS.find((p) => p.id === id) || !(q >= 1)) {
      return res.status(400).json({ error: "Hay un producto no válido en el carrito." });
    }
    pedido[id] = (pedido[id] || 0) + q;
  }

  // Stock
  let vend;
  try {
    vend = await vendidos(Object.keys(pedido).map(Number));
  } catch (e) {
    return res.status(503).json({ error: "No se pudo revisar el inventario. Intenta de nuevo." });
  }
  const lineas = [];
  const sinStock = [];
  for (const [idStr, q] of Object.entries(pedido)) {
    const p = PRODUCTOS.find((x) => x.id === Number(idStr));
    const disp = Math.max(0, p.stock - (vend[p.id] || 0));
    if (q > disp) sinStock.push({ id: p.id, name: p.name, disponible: disp });
    lineas.push({ id: p.id, name: p.name, quantity: q, unit_price: p.price });
  }
  if (sinStock.length) {
    return res.status(409).json({
      error: "Algunos productos ya no tienen el stock pedido. Actualiza tu carrito o escríbenos por WhatsApp.",
      sinStock,
    });
  }

  // Totales calculados aquí
  const subtotal = lineas.reduce((s, l) => s + l.unit_price * l.quantity, 0);
  const envio = calcularEnvio(cliente.comuna, subtotal);
  if (envio.costo === null) {
    return res.status(409).json({
      error: "El costo de envío para tu comuna lo confirmamos por WhatsApp.",
      whatsapp: true,
    });
  }
  const total = subtotal + envio.costo;

  const base = (process.env.SITE_URL || `https://${req.headers.host}`).replace(/\/$/, "");
  const orderId = randomUUID();

  const orden = {
    id: orderId,
    creado: new Date().toISOString(),
    estado: "pendiente",
    items: lineas,
    cliente,
    subtotal,
    envio: envio.costo,
    total,
  };

  try {
    await cmd("SET", `order:${orderId}`, JSON.stringify(orden), "EX", 60 * 60 * 24 * 7);
  } catch (e) {
    return res.status(503).json({ error: "No se pudo registrar el pedido. Intenta de nuevo." });
  }

  const mpItems = lineas.map((l) => ({
    title: l.name.slice(0, 120),
    quantity: l.quantity,
    unit_price: l.unit_price,
    currency_id: "CLP",
  }));
  if (envio.costo > 0) {
    mpItems.push({ title: "Envío a domicilio", quantity: 1, unit_price: envio.costo, currency_id: "CLP" });
  }

  try {
    const mpRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        items: mpItems,
        payer: { name: cliente.nombre, email: cliente.correo },
        external_reference: orderId,
        notification_url: `${base}/api/webhook`,
        back_urls: {
          success: `${base}/?pago=ok`,
          failure: `${base}/?pago=error`,
          pending: `${base}/?pago=pendiente`,
        },
        auto_return: "approved",
        statement_descriptor: "KURI ITI",
        metadata: { pedido: orderId, comuna: cliente.comuna, telefono: cliente.telefono },
      }),
    });
    const data = await mpRes.json();
    if (!mpRes.ok) {
      return res.status(mpRes.status).json({ error: data.message || "Error de Mercado Pago" });
    }
    return res.status(200).json({ init_point: data.init_point });
  } catch (err) {
    return res.status(500).json({ error: "No se pudo conectar con Mercado Pago." });
  }
}
