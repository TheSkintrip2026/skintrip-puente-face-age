// Cliente mínimo de la Admin API con client credentials.
const API_VERSION = '2026-10';

let tokenCache = { value: null, expires: 0 };

async function token() {
  if (tokenCache.value && Date.now() < tokenCache.expires) return tokenCache.value;
  const r = await fetch(`https://${process.env.SHOPIFY_SHOP}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.SHOPIFY_CLIENT_ID,
      client_secret: process.env.SHOPIFY_CLIENT_SECRET
    })
  });
  if (!r.ok) throw new Error('No se pudo obtener el token: ' + r.status + ' ' + await r.text());
  const j = await r.json();
  tokenCache = { value: j.access_token, expires: Date.now() + (j.expires_in - 300) * 1000 };
  return tokenCache.value;
}

async function admin(query, variables) {
  const r = await fetch(`https://${process.env.SHOPIFY_SHOP}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await token() },
    body: JSON.stringify({ query, variables })
  });
  if (!r.ok) throw new Error('Admin API: ' + r.status + ' ' + await r.text());
  const j = await r.json();
  if (j.errors) throw new Error('Admin API: ' + JSON.stringify(j.errors));
  return j.data;
}

// campos: [{ key, type, value }] en el namespace skintrip
async function guardarMetacampos(ownerId, campos) {
  const m = campos.map(c => ({ ownerId, namespace: 'skintrip', ...c }));
  const d = await admin(`mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { field message } } }`, { m });
  const errores = d.metafieldsSet.userErrors;
  if (errores.length) throw new Error('metafieldsSet: ' + JSON.stringify(errores));
}

module.exports = { admin, guardarMetacampos };
