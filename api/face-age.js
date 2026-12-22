// Face Age de Skintrip (app proxy /apps/skintrip/face-age).
// Recibe el resultado del test y lo guarda en los metacampos `skintrip` de la
// clienta con sesión iniciada.
const { endpoint, ErrorPeticion } = require('../lib/proxy');
const { admin, guardarMetacampos } = require('../lib/shopify');

const MAX_HISTORIAL = 12;
const TIPOS = { seca: 'Seca', dry: 'Seca', grasa: 'Grasa', oily: 'Grasa', mixta: 'Mixta', combination: 'Mixta',
  normal: 'Normal', sensible: 'Sensible', sensitive: 'Sensible' };

function tipoPiel(valor) {
  const clave = String(valor || '').trim().toLowerCase();
  return Object.hasOwn(TIPOS, clave) ? TIPOS[clave] : null;
}

function edadPiel(valor) {
  const n = Math.round(parseFloat(valor));
  return n > 0 && n < 120 ? n : null;
}

// Solo se guardan las puntuaciones. Las respuestas de la encuesta incluyen datos
// de salud (embarazo, tabaco...), así que se ignoran aunque lleguen.
function puntuaciones(resultado) {
  const lista = Array.isArray(resultado?.problems) ? resultado.problems : [];
  return lista.slice(0, 30)
    .map(p => ({ key: String(p?.key || '').slice(0, 40), title: String(p?.title || '').slice(0, 80), number: Math.round(Number(p?.number)) }))
    .filter(p => p.key && Number.isFinite(p.number));
}

module.exports = endpoint(async (clienta, body) => {
  const edad = edadPiel(body.edad);
  const tipo = tipoPiel(body.tipo_piel);
  const problemas = puntuaciones(body.resultado);
  if (edad === null && !tipo && !problemas.length) throw new ErrorPeticion(422, 'sin resultado');

  const d = await admin(`query($id: ID!) { customer(id: $id) { metafield(namespace: "skintrip", key: "face_age_resultado") { value } } }`, { id: clienta });
  if (!d.customer) throw new ErrorPeticion(404, 'clienta');
  const previo = JSON.parse(d.customer.metafield?.value || '{}');
  const historial = Array.isArray(previo.historial) ? previo.historial : [];
  const fecha = new Date().toISOString();
  if (edad !== null) historial.push({ fecha, edad, tipo_piel: tipo });

  const campos = [
    { key: 'face_age_resultado', type: 'json', value: JSON.stringify({ ultimo: { problemas }, historial: historial.slice(-MAX_HISTORIAL) }) },
    { key: 'face_age_fecha', type: 'date_time', value: fecha }
  ];
  if (edad !== null) campos.push({ key: 'face_age_edad', type: 'number_integer', value: String(edad) });
  if (tipo) campos.push({ key: 'tipo_piel', type: 'single_line_text_field', value: tipo });
  await guardarMetacampos(clienta, campos);
  return { edad, tipo_piel: tipo };
});
