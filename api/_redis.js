// api/_redis.js
// Conexión simple a la base de datos Upstash (Redis) que se activa desde Vercel.
// Vercel crea solas las variables KV_REST_API_URL y KV_REST_API_TOKEN
// (o UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).

const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const redisConfigurado = () => Boolean(url() && token());

async function llamar(path, body) {
  const r = await fetch(url() + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("Base de datos respondió " + r.status);
  return r.json();
}

// Un comando: cmd("GET", "clave")
export async function cmd(...args) {
  const j = await llamar("", args);
  if (j.error) throw new Error(j.error);
  return j.result;
}

// Varios comandos juntos: pipeline([["GET","a"],["GET","b"]]) => [resultado, resultado]
export async function pipeline(comandos) {
  if (comandos.length === 0) return [];
  const j = await llamar("/pipeline", comandos);
  return j.map((x) => {
    if (x.error) throw new Error(x.error);
    return x.result;
  });
}

// Unidades ya vendidas por producto: { id: cantidad }
export async function vendidos(ids) {
  const res = await pipeline(ids.map((id) => ["GET", `sold:${id}`]));
  const out = {};
  ids.forEach((id, i) => (out[id] = parseInt(res[i], 10) || 0));
  return out;
}
