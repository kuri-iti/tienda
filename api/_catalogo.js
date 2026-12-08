// api/_catalogo.js
//
// ESTE ES EL ARCHIVO QUE EDITAS PARA CAMBIAR PRODUCTOS, PRECIOS Y STOCK.
// (El guion bajo al inicio hace que Vercel no lo trate como una dirección pública.)
//
// - stock: unidades que tienes. Cada venta pagada se descuenta sola.
//   Para reponer, sube este número (ej: tenías 10, vendiste 4 y repones 6 más
//   => pon 16: el sistema calcula 16 - 4 vendidas = 12 disponibles).
// - Cuando un producto llega a 0 disponibles, desaparece de la tienda.
// - price: precio en pesos, sin puntos.
// - path: categoría y subcategorías (de la más general a la más específica).
// - img: nombre de la foto subida junto a index.html.
// - xmas: true => aparece también en "Regalos de Navidad".

// Precio de todas las chapitas (CÁMBIALO por el precio real).
const PRECIO_CHAPITA = 2000;

// Stock inicial de las chapitas (CÁMBIALO por las unidades reales).
const STOCK_CHAPITA = 10;

export const PRODUCTOS = [
  { id: 1, name: "Camiseta Colo Colo local 2024", price: 30000, stock: 1,
    path: ["Deporte", "Camiseta", "Camisetas fútbol chileno"],
    img: "camiseta-colo-colo-local-2024.jpg" },
  { id: 2, name: "Calza deportiva estilo Comic", price: 10000, stock: 1,
    path: ["Deporte", "Calzas"],
    img: "calza-deportiva-comic.jpg" },

  { id: 3, name: "Chapita Universidad de Chile · Los de Abajo", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Universidad de Chile"], xmas: true, img: "chapita-u-los-de-abajo.jpg" },
  { id: 4, name: "Chapita Universidad de Chile · Escudo galaxia", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Universidad de Chile"], xmas: true, img: "chapita-u-galaxia.jpg" },
  { id: 5, name: "Chapita Universidad de Chile · Escudo", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Universidad de Chile"], xmas: true, img: "chapita-u-escudo.jpg" },
  { id: 6, name: "Chapita Colo Colo · 1925 19 de abril", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Colo Colo"], xmas: true, img: "chapita-colo-colo-1925.jpg" },
  { id: 7, name: "Chapita Colo Colo · Garra Blanca", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Colo Colo"], xmas: true, img: "chapita-garra-blanca.jpg" },
  { id: 8, name: "Chapita Colo Colo · Escudo", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "Colo Colo"], xmas: true, img: "chapita-colo-colo-escudo.jpg" },
  { id: 9, name: "Chapita BTS · Integrantes arcoíris", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "BTS"], xmas: true, img: "chapita-bts-grupo-arcoiris.jpg" },
  { id: 10, name: "Chapita BTS · Rosas", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "BTS"], xmas: true, img: "chapita-bts-rosas.jpg" },
  { id: 11, name: "Chapita BTS · Logo negro", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "BTS"], xmas: true, img: "chapita-bts-logo-negro.jpg" },
  { id: 12, name: "Chapita BTS · Logo galaxia", price: PRECIO_CHAPITA, stock: STOCK_CHAPITA,
    path: ["Chapitas", "BTS"], xmas: true, img: "chapita-bts-logo-galaxia.jpg" },
];

// ---------------------------------------------------------------
// REVISIÓN DE PRODUCTOS AGOTADOS (se te pregunta en pedidos.html)
// ---------------------------------------------------------------
// Si un producto de stock <= MAX_STOCK_REVISAR se agotó y pasan
// DIAS_SIN_CONSULTAS días sin ventas ni consultas por WhatsApp,
// el panel te pregunta si lo quitas de la tienda o lo mantienes.
export const MAX_STOCK_REVISAR = 1;
export const DIAS_SIN_CONSULTAS = 30;

// ---------------------------------------------------------------
// ENVÍO
// ---------------------------------------------------------------
// Costo de envío para el resto del país (y para las comunas con despacho
// gratis cuando NO llegan al monto mínimo). Mientras sea null, esas compras
// se coordinan por WhatsApp. Cuando lo sepas, escribe el número, ej: 4500.
export const COSTO_ENVIO = null;

// Despacho a domicilio GRATIS desde cierto monto de compra (en productos).
export const ZONAS_GRATIS = [
  { comunas: ["La Serena", "Coquimbo"], minimo: 15000 },
  { comunas: ["Vicuña"], minimo: 20000 },
];

const norm = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

// Devuelve { costo: número } o { costo: null } si hay que confirmarlo por WhatsApp.
export function calcularEnvio(comuna, subtotal) {
  const c = norm(comuna);
  const zona = ZONAS_GRATIS.find((z) => z.comunas.some((x) => norm(x) === c));
  if (zona && subtotal >= zona.minimo) return { costo: 0, gratis: true, minimo: zona.minimo };
  return { costo: COSTO_ENVIO, gratis: false, minimo: zona ? zona.minimo : null };
}
