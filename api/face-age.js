// Puente Face Age de Skintrip.
// Shopify reenvía aquí (app proxy /apps/skintrip/face-age) el resultado del test
// de una clienta con sesión iniciada. Se verifica la firma del proxy y se guarda
// el resultado en los metacampos `skintrip` de ESA clienta.
const crypto = require('crypto');

const SHOP = process.env.SHOPIFY_SHOP;               // 64e24c-69.myshopify.com
const CLIENT_ID = process.env.SHOPIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SHOPIFY_CLIENT_SECRET;
const API_VERSION = '2025-10';
const TIPOS = ['Seca', 'Grasa', 'Mixta', 'Normal', 'Sensible'];

let tokenCache = { value: null, expires: 0 };

function firmaValida(query) {
  const { signature, ...rest } = query;
  if (!signature) return false;
  const mensaje = Object.keys(rest).sort()
    .map(k => `${k}=${Array.isArray(rest[k]) ? rest[k].join(',') : rest[k]}`)
    .join('');
  const calculada = crypto.createHmac('sha256', CLIENT_SECRET).update(mensaje).digest('hex');
  const a = Buffer.from(calculada), b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function token() {
  if (tokenCache.value && Date.now() < tokenCache.expires) return tokenCache.value;
  const r = await fetch(`https://${SHOP}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: CLIENT_ID, client_secret: CLIENT_SECRET })
  });
  if (!r.ok) throw new Error('No se pudo obtener el token: ' + r.status + ' ' + await r.text());
  const j = await r.json();
  tokenCache = { value: j.access_token, expires: Date.now() + (j.expires_in - 300) * 1000 };
  return tokenCache.value;
}

async function admin(query, variables) {
  const r = await fetch(`https://${SHOP}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await token() },
    body: JSON.stringify({ query, variables })
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

function normalizarTipo(t) {
  if (!t) return null;
  const s = String(t).toLowerCase();
  const mapa = { dry: 'Seca', seca: 'Seca', oily: 'Grasa', grasa: 'Grasa', combination: 'Mixta', mixta: 'Mixta',
    normal: 'Normal', sensitive: 'Sensible', sensible: 'Sensible' };
  for (const k in mapa) if (s.includes(k)) return mapa[k];
  return TIPOS.includes(t) ? t : null;
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    if (!firmaValida(req.query)) return res.status(401).json({ ok: false, error: 'firma' });
    if (req.query.shop !== SHOP) return res.status(401).json({ ok: false, error: 'tienda' });
    const customerId = req.query.logged_in_customer_id;
    if (!customerId) return res.status(401).json({ ok: false, error: 'sin sesión' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const edad = Number.isFinite(Number(body.edad)) && body.edad !== null ? Math.round(Number(body.edad)) : null;
    const tipo = normalizarTipo(body.tipo_piel);
    const fecha = new Date().toISOString();
    const gid = `gid://shopify/Customer/${customerId}`;

    // Historial previo para "Evolución de mi piel"
    const d = await admin(`query($id: ID!) { customer(id: $id) { metafield(namespace: "skintrip", key: "face_age_resultado") { value } } }`, { id: gid });
    let previo = {};
    try { previo = JSON.parse(d.customer?.metafield?.value || '{}'); } catch (e) {}
    const historial = Array.isArray(previo.historial) ? previo.historial : [];
    if (edad !== null) historial.push({ fecha, edad, tipo_piel: tipo });

    const resultado = { ultimo: body.resultado || {}, respuestas: body.respuestas || {}, historial: historial.slice(-12) };
    const metafields = [
      { ownerId: gid, namespace: 'skintrip', key: 'face_age_resultado', type: 'json', value: JSON.stringify(resultado) },
      { ownerId: gid, namespace: 'skintrip', key: 'face_age_fecha', type: 'date_time', value: fecha }
    ];
    if (edad !== null) metafields.push({ ownerId: gid, namespace: 'skintrip', key: 'face_age_edad', type: 'number_integer', value: String(edad) });
    if (tipo) metafields.push({ ownerId: gid, namespace: 'skintrip', key: 'tipo_piel', type: 'single_line_text_field', value: tipo });

    const m = await admin(`mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { field message } } }`, { m: metafields });
    const errores = m.metafieldsSet.userErrors;
    if (errores.length) return res.status(422).json({ ok: false, errores });
    return res.status(200).json({ ok: true, edad, tipo_piel: tipo });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false });
  }
};
