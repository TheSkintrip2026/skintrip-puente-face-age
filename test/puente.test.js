const { test, beforeEach } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

process.env.SHOPIFY_SHOP = 'tienda-prueba.myshopify.com';
process.env.SHOPIFY_CLIENT_ID = 'id';
process.env.SHOPIFY_CLIENT_SECRET = 'secreto-de-prueba';
console.error = () => {};
const perfil = require('../api/perfil');
const faceAge = require('../api/face-age');

let llamadas, negarNombre, previo;
beforeEach(() => { llamadas = []; negarNombre = false; previo = null; });

global.fetch = async (url, init) => {
  const responder = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  if (url.endsWith('/access_token')) return responder({ access_token: 't', expires_in: 86399 });
  const { query, variables } = JSON.parse(init.body);
  llamadas.push({ query, variables });
  if (query.includes('metafieldsSet')) return responder({ data: { metafieldsSet: { userErrors: [] } } });
  if (query.includes('customerUpdate')) return responder(negarNombre
    ? { errors: [{ message: 'This app is not approved to use the firstName field.' }] }
    : { data: { customerUpdate: { userErrors: [] } } });
  return responder({ data: { customer: { metafield: previo && { value: JSON.stringify(previo) } } } });
};

function url(cambios = {}) {
  const p = { shop: process.env.SHOPIFY_SHOP, logged_in_customer_id: '42', path_prefix: '/apps/skintrip',
    timestamp: String(Math.floor(Date.now() / 1000)), ...cambios };
  const mensaje = Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('');
  const signature = crypto.createHmac('sha256', process.env.SHOPIFY_CLIENT_SECRET).update(mensaje).digest('hex');
  return '/api/x?' + new URLSearchParams({ ...p, signature });
}
async function llamar(fn, body, u = url(), method = 'POST') {
  const r = {};
  const res = { status(s) { r.status = s; return this; }, json(j) { r.json = j; return this; } };
  await fn({ method, url: u, body }, res);
  return r;
}
const guardado = () => Object.fromEntries(llamadas.find(l => l.query.includes('metafieldsSet')).variables.m.map(m => [m.key, m.value]));
const DATOS = { nombre: ' Ana ', sexo: 'Mujer', fecha_nacimiento: '1990-02-28' };

test('perfil: guarda sexo, fecha y nombre en la clienta de la sesión', async () => {
  const r = await llamar(perfil, { ...DATOS, id: '99' });
  assert.deepStrictEqual(r, { status: 200, json: { ok: true, nombre_guardado: true } });
  assert.deepStrictEqual(guardado(), { sexo: 'Mujer', fecha_nacimiento: '1990-02-28' });
  assert.deepStrictEqual(llamadas[1].variables.input, { id: 'gid://shopify/Customer/42', firstName: 'Ana' });
});
test('perfil: si Shopify niega el nombre, el resto se guarda', async () => {
  negarNombre = true;
  const r = await llamar(perfil, DATOS);
  assert.deepStrictEqual(r, { status: 200, json: { ok: true, nombre_guardado: false } });
  assert.strictEqual(guardado().sexo, 'Mujer');
});
test('perfil: rechaza datos no válidos', async () => {
  const anio = new Date().getUTCFullYear();
  for (const mal of [{ nombre: 'A' }, { sexo: 'otro' }, { fecha_nacimiento: '1990-02-30' }, { fecha_nacimiento: `${anio - 5}-01-01` }, { fecha_nacimiento: null }]) {
    assert.strictEqual((await llamar(perfil, { ...DATOS, ...mal })).status, 422, JSON.stringify(mal));
  }
  assert.strictEqual(llamadas.length, 0);
});
test('proxy: rechaza peticiones sin verificar', async () => {
  const casos = {
    'sin firma': '/api/x?logged_in_customer_id=42',
    'otra clienta': url().replace('customer_id=42', 'customer_id=43'),
    'sin sesión': url({ logged_in_customer_id: '' }),
    'otra tienda': url({ shop: 'otra.myshopify.com' }),
    'caducada': url({ timestamp: '1000' }),
    'parámetro repetido': url() + '&shop=x',
    'parámetro incrustado': url({ a: '1logged_in_customer_id=43' })
  };
  for (const [n, u] of Object.entries(casos)) assert.strictEqual((await llamar(perfil, DATOS, u)).status, 401, n);
  assert.strictEqual((await llamar(perfil, DATOS, url(), 'GET')).status, 405);
  assert.strictEqual((await llamar(perfil, 'no json')).status, 400);
  assert.strictEqual(llamadas.length, 0);
});
test('face age: guarda edad, historial y tipo de piel, sin las respuestas de la encuesta', async () => {
  previo = { historial: [{ fecha: 'f', edad: 40, tipo_piel: null }] };
  const r = await llamar(faceAge, { edad: '25.0', tipo_piel: 'grasa', resultado: { problems: [{ key: 'pores', title: 'Pores', number: 4 }] },
    respuestas: { a: ['Embarazo'] } });
  assert.deepStrictEqual(r.json, { ok: true, edad: 25, tipo_piel: 'Grasa' });
  const g = guardado(), res = JSON.parse(g.face_age_resultado);
  assert.strictEqual(g.face_age_edad, '25');
  assert.deepStrictEqual(res.historial.map(h => h.edad), [40, 25]);
  assert.deepStrictEqual(res.ultimo.problemas, [{ key: 'pores', title: 'Pores', number: 4 }]);
  assert.ok(!g.face_age_resultado.includes('Embarazo'));
});
test('face age: tipo desconocido no pisa el que ya hay', async () => {
  const r = await llamar(faceAge, { edad: 25, tipo_piel: 'unknown' });
  assert.deepStrictEqual(r.json, { ok: true, edad: 25, tipo_piel: null });
  assert.ok(!('tipo_piel' in guardado()));
});
test('face age: sin ningún dato útil no guarda nada', async () => {
  assert.strictEqual((await llamar(faceAge, { edad: null, resultado: { products: [] } })).status, 422);
  assert.strictEqual(llamadas.length, 0);
});
