// Textos legales. "## " marca un apartado; el resto son párrafos.
import { RESPONSABLE, CONTACTO } from './config.js';

const ACTUALIZADO = 'Última actualización: 30 de diciembre de 2026.';
const quien = RESPONSABLE ? `El responsable de esta web es ${RESPONSABLE}.` : '';
const escribir = CONTACTO ? `Puedes escribir a ${CONTACTO}.` : '';

export const condiciones = `
${ACTUALIZADO}
## Qué es Starwished
Una web gratuita para crear listas de deseos y cartas a los Reyes Magos y compartirlas con un enlace. ${quien} ${escribir}
Al crear una lista aceptas estas condiciones.
## Tu lista y tus enlaces
Cada lista tiene un enlace privado, para editarla, y otro para compartirla. Quien tenga un enlace puede usarlo, así que guarda bien el privado: no se puede recuperar.
Eres responsable de lo que añades. No publiques contenido ilegal, ofensivo o que no tengas derecho a usar, ni datos personales de otras personas sin su permiso.
Podemos retirar las listas que incumplan estas condiciones o que pongan en riesgo el servicio.
Puedes tener hasta 3 listas gratis a la vez. Si borras una, puedes crear otra.
## Tiendas y productos
Los enlaces llevan a tiendas ajenas a Starwished. No vendemos nada ni respondemos de sus precios, su disponibilidad, sus envíos o sus devoluciones.
Los nombres, las marcas y las fotos de los productos pertenecen a sus dueños y solo se muestran para identificar cada regalo. Si eres titular de alguno y quieres que se retire, dínoslo.
## Menores
Si tienes menos de 14 años, crea tu lista con tu madre, tu padre o quien te cuide.
## Disponibilidad
Starwished se ofrece tal como está. Intentamos que funcione siempre, pero puede haber fallos, cortes o cambios, y el servicio podría cerrar. No lo uses como única copia de algo importante.
Nada de esto limita los derechos que la ley te reconoce como consumidor. Se aplica la ley española.
`;

export const privacidad = `
${ACTUALIZADO}
## Quién trata tus datos
${quien} ${escribir}
## Qué datos guardamos
Lo que escribes en tu lista: el nombre que pones, los regalos, sus enlaces, sus detalles y sus fotos, junto con la fecha en que los añades. No pedimos correo, contraseña ni teléfono. Puedes usar un apodo.
Las fotos que subes se reducen en tu dispositivo antes de enviarse, y así pierden datos ocultos como la ubicación.
Al crear una lista guardamos también un número al azar que genera tu navegador, para contar cuántas listas gratis tiene.
Para frenar abusos contamos cuánto se usa la web desde cada conexión. No guardamos la dirección IP, sino un código calculado a partir de ella, que borramos después de 24 horas.
Si pides que te enviemos los enlaces por correo, usamos tu dirección solo para ese envío y no la guardamos en nuestra base de datos.
Además, los proveedores que alojan la web pueden registrar datos técnicos, como la dirección IP, por seguridad.
## Para qué los usamos
Para prestar el servicio que pides (guardar tu lista y mostrarla a quien tenga su enlace) y para protegerlo de abusos. No los vendemos, no hacemos publicidad y no te seguimos por internet. También contamos cuántas visitas recibe la web, de forma conjunta y sin identificar a nadie.
## Quién puede verlos
Cualquier persona que tenga el enlace o el código de tu lista. No aparece en ningún listado público.
También los tratan, por encargo nuestro, los proveedores que hacen funcionar la web: Vercel (alojamiento), Supabase (base de datos) y Resend (envío de correos, que conserva un registro de cada envío durante unos 30 días). Pueden tratar datos fuera del Espacio Económico Europeo con las garantías que exige la ley.
Si pones el enlace de una tienda, nuestro servidor la visita para buscar la foto (o, si es un libro, busca la portada en Open Library), sin enviarles tus datos. Si pegas la dirección de una imagen, el navegador de quien vea la lista la carga desde esa otra web, que recibirá su dirección IP.
## Cookies
No usamos cookies. Para contar las visitas usamos Vercel Web Analytics, que funciona sin ellas: recibe el tipo de página, la web de la que vienes, el país y el tipo de dispositivo, pero nunca el código de tu lista. Tu navegador guarda los enlaces de las listas que editas, para que las encuentres en la portada, si ya has visto el tutorial y el número al azar que cuenta tus listas gratis. Solo ese número se envía, al crear una lista. Puedes quitar las listas desde la portada.
## Cuánto tiempo
Hasta que borres el regalo o la lista. Al hacerlo se eliminan de la base de datos; las copias de seguridad de los proveedores pueden tardar un poco más en desaparecer.
## Tus derechos
Puedes cambiar o borrar tus datos con tu enlace privado. También puedes pedir acceso, rectificación, supresión, oposición, limitación o portabilidad. ${escribir}
Si crees que no hemos atendido bien tu petición, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
`;
