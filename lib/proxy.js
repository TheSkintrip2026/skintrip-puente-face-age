// Verificación de las peticiones que llegan por el app proxy de Shopify.
// https://shopify.dev/docs/apps/build/online-store/app-proxies/authenticate-app-proxies
const crypto = require('crypto');

const PARAMS_SHOPIFY = ['logged_in_customer_id', 'path_prefix', 'shop', 'timestamp'];
const MARGEN_SEGUNDOS = 90;

class ErrorPeticion extends Error {
  constructor(status, motivo) { super(motivo); this.status = status; }
}

function firmaCorrecta(mensaje, firma, secreto) {
  const calculada = Buffer.from(crypto.createHmac('sha256', secreto).update(mensaje).digest('hex'));
  const recibida = Buffer.from(firma);
  return calculada.length === recibida.length && crypto.timingSafeEqual(calculada, recibida);
}

// Devuelve el gid de la clienta con sesión iniciada, o lanza ErrorPeticion.
function clientaVerificada(req) {
  const { SHOPIFY_SHOP, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET } = process.env;
  if (!SHOPIFY_SHOP || !SHOPIFY_CLIENT_ID || !SHOPIFY_CLIENT_SECRET) throw new ErrorPeticion(500, 'configuracion');

  const params = new URLSearchParams(req.url.split('?').slice(1).join('?'));
  const firmas = params.getAll('signature');
  if (firmas.length !== 1) throw new ErrorPeticion(401, 'firma');
  params.delete('signature');

  const mensaje = [...new Set(params.keys())]
    .map(k => `${k}=${params.getAll(k).join(',')}`)
    .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
    .join('');

  // El mensaje firmado no separa los parámetros: cada nombre de Shopify debe
  // aparecer una sola vez para que nadie pueda recolocarlos y cambiar de clienta.
  for (const nombre of PARAMS_SHOPIFY) {
    const veces = params.getAll(nombre).length;
    if (veces > 1 || mensaje.split(`${nombre}=`).length - 1 !== veces) throw new ErrorPeticion(401, 'firma');
  }
  if (!firmaCorrecta(mensaje, firmas[0], SHOPIFY_CLIENT_SECRET)) throw new ErrorPeticion(401, 'firma');

  const timestamp = params.get('timestamp') || '';
  if (!/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > MARGEN_SEGUNDOS) {
    throw new ErrorPeticion(401, 'caducada');
  }
  if (params.get('shop') !== SHOPIFY_SHOP) throw new ErrorPeticion(401, 'tienda');

  const id = params.get('logged_in_customer_id') || '';
  if (!/^\d+$/.test(id)) throw new ErrorPeticion(401, 'sin sesión');
  return `gid://shopify/Customer/${id}`;
}

function leerCuerpo(req) {
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body; }
  catch (e) { throw new ErrorPeticion(400, 'json'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ErrorPeticion(400, 'json');
  return body;
}

// Envuelve un endpoint: solo POST, petición verificada y errores en JSON.
function endpoint(guardar) {
  return async (req, res) => {
    try {
      if (req.method !== 'POST') return res.status(405).json({ ok: false });
      const clienta = clientaVerificada(req);
      return res.status(200).json({ ok: true, ...await guardar(clienta, leerCuerpo(req)) });
    } catch (e) {
      if (e instanceof ErrorPeticion) return res.status(e.status).json({ ok: false, error: e.message });
      console.error(e);
      return res.status(500).json({ ok: false });
    }
  };
}

module.exports = { endpoint, ErrorPeticion };
