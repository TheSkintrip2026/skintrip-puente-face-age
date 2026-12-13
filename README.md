# Puente Face Age de Skintrip

Guarda el resultado del test de Face Age en la ficha de la clienta (metacampos `skintrip`).

## 1. App en Shopify (Dev Dashboard, dev.shopify.com)
1. Apps > Crear app > "Skintrip Puente".
2. En la versión: permisos `read_customers` y `write_customers`.
3. App proxy: prefijo `apps`, subruta `skintrip`, URL del proxy `https://<tu-proyecto>.vercel.app/api`.
4. Publicar la versión (Release) e instalar la app en la tienda 64e24c-69.
5. Copiar el Client ID y el Client secret (en Ajustes de la app).

## 2. Vercel
1. Nuevo proyecto con esta carpeta (o añadir `api/face-age.js` al proyecto skintrip-webhook).
2. Variables de entorno:
   - SHOPIFY_SHOP = 64e24c-69.myshopify.com
   - SHOPIFY_CLIENT_ID = (Client ID)
   - SHOPIFY_CLIENT_SECRET = (Client secret)
3. Desplegar.

## 3. Tema
En el tema "Creación de usuario" > Ajustes del tema > Área de usuario Skintrip > URL del puente Face Age = `/apps/skintrip/face-age`.

## Prueba
Iniciar sesión, hacer el test en /pages/face-age-19052026 y abrir Mi perfil: Face Age y Evolución de mi piel deben mostrar el resultado, también desde otro dispositivo.
