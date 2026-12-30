# Starwished

Listas de deseos y cartas a los Reyes Magos para compartir con un enlace, sin registrarse.

Cada lista tiene dos enlaces:

- **Para compartir** (`#/ver/CÓDIGO`): solo permite verla.
- **Privado** (`#/editar/CÓDIGO`): permite añadir, editar y borrar. En la base de datos solo se guarda su huella, así que no se puede recuperar.

## Año y cuenta atrás de Reyes

Se calculan solos con la fecha del dispositivo (función `reyes()` de `app.js`). El año de la lista es el de esa Navidad: la de los Reyes del 6 de enero de 2027 es la 2026, y el 7 de enero pasa a 2027.

## Poner en marcha la base de datos

1. Crea un proyecto en [Supabase](https://supabase.com/dashboard).
2. En **SQL Editor**, pega todo `supabase/esquema.sql` y pulsa **Run**.
3. En **Settings > API Keys**, copia la clave **publishable** (`sb_publishable_...`). La dirección del proyecto es `https://IDENTIFICADOR.supabase.co`.
4. Escribe ambos datos en `config.js`. Son públicos por diseño. La clave **secret** no se usa y no debe aparecer nunca en este repositorio.

## Verla en tu ordenador

`python3 -m http.server` y abre http://localhost:8000. La foto automática solo funciona en Vercel (o con `vercel dev`)

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Cabecera, dibujos y menú |
| `app.js` | Páginas y formularios |
| `datos.js` | Llamadas a Supabase y a la función de fotos |
| `api/foto.mjs` | Función de Vercel que saca la foto del enlace de la tienda |
| `api/correo.mjs` | Función de Vercel que envía los enlaces por correo con [Resend](https://resend.com). Necesita la variable `RESEND_API_KEY` en Vercel |
| `legal.js` | Condiciones y privacidad (el responsable y el contacto van en `config.js`) |
| `estilos.css` | Diseño (los colores están en las primeras líneas) |
| `vercel.json` | Cabeceras de seguridad |
| `supabase/esquema.sql` | Tablas, funciones y permisos |

## Límites

60 regalos por lista. Las fotos se reducen en el dispositivo antes de guardarse.
3 listas gratis por navegador. Se cambia en Supabase con `update privado.ajustes set listas_gratis = 5;`. Es un límite orientativo: sin cuentas de usuario, borrar los datos del navegador lo reinicia.
Contra abusos, cada conexión puede crear 30 listas por hora (100 al día), guardar unos 15 MB por hora (40 al día) y pedir 20 fotos por minuto y 5 correos por hora. En total se envían 95 correos al día como máximo.

La foto automática depende de cada tienda: algunas grandes bloquean las lecturas automáticas y ahí hay que copiar y pegar la foto o subirla a mano. De los libros con ISBN en el enlace se busca la portada en Open Library.

La letra Onest se distribuye con licencia SIL Open Font License 1.1.
