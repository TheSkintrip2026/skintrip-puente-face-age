# Puente de datos de Skintrip

Guarda en la ficha de la clienta (metacampos `skintrip`) lo que hace en la tienda. Shopify reenvía las peticiones por el app proxy `/apps/skintrip/*` y añade una firma con la clienta que tiene la sesión iniciada.

| Ruta en la tienda | Archivo | Qué guarda |
| --- | --- | --- |
| `/apps/skintrip/face-age` | `api/face-age.js` | Edad de la piel, tipo de piel, puntuaciones e historial (12 últimos tests) |
| `/apps/skintrip/perfil` | `api/perfil.js` | Sexo, fecha de nacimiento y nombre |

Las respuestas de la encuesta no se guardan, porque incluyen datos de salud.

## 1. App en Shopify (Dev Dashboard, dev.shopify.com)

1. Permisos de la versión: `read_customers`, `write_customers` y `write_app_proxy`.
2. App proxy: prefijo `apps`, subruta `skintrip`, URL `https://skintrip-puente-face-age.vercel.app/api`.
3. Publicar la versión (Release).
4. Settings > Access requests > Protected customer data access: activar los datos de clientes y, si el plan lo permite, el campo nombre. Sin el campo nombre, el resto del perfil se guarda igual y la respuesta lleva `nombre_guardado: false`.
5. Instalar la app en la tienda.

## 2. Variables de entorno en Vercel

- `SHOPIFY_SHOP` = 64e24c-69.myshopify.com
- `SHOPIFY_CLIENT_ID` y `SHOPIFY_CLIENT_SECRET`: en Settings de la app

Hay que volver a desplegar después de añadirlas. Si falta alguna, el puente responde 500 `configuracion`.

## 3. Tema

Ajustes del tema > Área de usuario Skintrip: `/apps/skintrip/face-age` y `/apps/skintrip/perfil`.

## Pruebas

`npm test`
