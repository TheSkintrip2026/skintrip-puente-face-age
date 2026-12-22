// Perfil de Skintrip (app proxy /apps/skintrip/perfil).
// Recibe { nombre, sexo, fecha_nacimiento } del formulario de registro y lo
// guarda en la ficha de la clienta con sesión iniciada.
const { endpoint, ErrorPeticion } = require('../lib/proxy');
const { admin, guardarMetacampos } = require('../lib/shopify');

const SEXOS = ['Mujer', 'Hombre', 'Prefiero no decirlo'];
const EDAD_MINIMA = 14;
const EDAD_MAXIMA = 110;

function edadEnAnios(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const d = new Date(fecha + 'T00:00:00Z');
  if (isNaN(d) || d.toISOString().slice(0, 10) !== fecha) return null;
  const hoy = new Date();
  const cumplidos = hoy.toISOString().slice(5, 10) >= fecha.slice(5);
  return hoy.getUTCFullYear() - d.getUTCFullYear() - (cumplidos ? 0 : 1);
}

// El nombre es un dato protegido de nivel 2: según el plan de la tienda Shopify
// puede negarlo. En ese caso el resto del perfil queda guardado igualmente.
async function guardarNombre(id, firstName) {
  try {
    const d = await admin(`mutation($input: CustomerInput!) { customerUpdate(input: $input) { userErrors { field message } } }`,
      { input: { id, firstName } });
    const errores = d.customerUpdate.userErrors;
    if (errores.length) throw new Error(JSON.stringify(errores));
    return true;
  } catch (e) {
    console.error('No se pudo guardar el nombre:', e.message);
    return false;
  }
}

module.exports = endpoint(async (clienta, body) => {
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (nombre.length < 2 || nombre.length > 100) throw new ErrorPeticion(422, 'nombre');
  if (!SEXOS.includes(body.sexo)) throw new ErrorPeticion(422, 'sexo');
  const edad = edadEnAnios(body.fecha_nacimiento);
  if (edad === null || edad < EDAD_MINIMA || edad > EDAD_MAXIMA) throw new ErrorPeticion(422, 'fecha_nacimiento');

  await guardarMetacampos(clienta, [
    { key: 'sexo', type: 'single_line_text_field', value: body.sexo },
    { key: 'fecha_nacimiento', type: 'date', value: body.fecha_nacimiento }
  ]);
  return { nombre_guardado: await guardarNombre(clienta, nombre) };
});
