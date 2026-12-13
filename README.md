# NJBids — Sitio web de subastas en línea

Sitio web completo de subastas locales (estilo "liquidación de devoluciones") hecho con HTML, CSS y JavaScript puro. No necesita servidor ni instalación.

## Cómo verlo
Abre `index.html` en el navegador, o sirve la carpeta:

```bash
python3 -m http.server 8000
```

y entra a http://localhost:8000

## Páginas
| Página | Qué hace |
|---|---|
| `index.html` | Inicio: portada, "qué esperar", subastas diarias por ubicación, reseñas, beneficios, cómo funciona |
| `search.html` | Catálogo con filtros (ubicación, categoría, condición, precio, cierre), orden, paginación, guardar búsqueda |
| `item.html?id=…` | Detalle del artículo, puja con máximo automático, contador, historial, lista de deseos, compartir |
| `login.html` | Inicio de sesión (correo/contraseña y botones de Apple/Google/Facebook en modo demo) |
| `signup.html` | Registro en 3 pasos: Datos → Verificación de teléfono → Términos |
| `account.html` | Mi cuenta: Activas, Superadas, Lista de deseos, Ganando, Ganadas, Perdidas, Recogidas, Citas, Recibos, Compras, Devoluciones, Tarifas, Perfil, Recompensas, Contraseña, Billetera, Preferencias, Búsquedas guardadas, Eliminar cuenta |
| `info.html#…` | Cómo funciona, FAQ, Contacto, Ubicaciones y horario, Accesibilidad, Empleos, Ventas de patrimonio, Términos, Privacidad |

Incluye menú lateral, selector de ubicación, modo claro/oscuro/sistema, botón de ayuda, diseño adaptable a móviles.

## Panel de administración y vendedores
- **Entrar como administrador:** `admin@njbids.com` / contraseña inicial `NJBids-Admin2026` (se cambia en `assets/js/data.js` → `SITE.adminEmail` / `adminDefaultPassword`). **Cámbiala después de entrar** en *Mi cuenta → Change Password*.
- `admin.html` (en español): Resumen, Solicitudes de vendedor, Productos por aprobar, Productos publicados, Usuarios (cambiar rol a Vendedor/Administrador), Mensajes y Devoluciones.
- `sell.html`: cualquier persona con cuenta solicita ser vendedor (datos personales/negocio, dirección, foto de identificación). Tú apruebas o rechazas con motivo.
- `seller.html`: el vendedor aprobado sube productos. La página genera un **código único** (ej. `NJB-7K4Q-29X`) que debe escribir en un papel y aparecer en la primera foto. Cada producto queda **esperando tu aprobación** antes de publicarse.

## Personalizar
Todo se configura en `assets/js/data.js`:
- `SITE`: nombre, correo, teléfono, comisión del comprador (15%), impuesto NJ, redes sociales.
- `LOCATIONS`: **cambia las direcciones por las de tus almacenes reales** (las actuales son de ejemplo).
- `CATEGORIES` y `PRODUCT_TEMPLATES`: categorías e inventario de demostración.

Las reseñas de `index.html` son de ejemplo: reemplázalas por reseñas reales de tus clientes.
Los Términos y la Política de Privacidad en `info.html` son plantillas: revísalas con un abogado.

## Importante antes de lanzar (producción)
Esta versión guarda todo en el navegador (`localStorage`), así que funciona como demo completa pero **no comparte datos entre usuarios**. Para operar de verdad necesitas un backend:
1. Base de datos y API para usuarios, artículos y pujas (p. ej. Supabase, Firebase o Node + PostgreSQL).
2. Pujas en tiempo real en el servidor (WebSockets) para que todos vean el mismo precio.
3. Pagos con Stripe (la billetera actual es demo; nunca guarda el número completo de tarjeta).
4. SMS reales para verificación (p. ej. Twilio) e inicio de sesión real con Apple/Google/Facebook.
5. Fotos reales de los artículos (ahora se usan íconos).

## Colores de la marca

La web trae 5 paletas: **morado y dorado** (la predeterminada), azul marino y naranja, turquesa y coral, negro y dorado, y café con verde agua.

- **Probarlas:** entra como admin, abre **Panel de Administración → Apariencia** y toca una paleta. Esa elección solo se guarda en tu navegador.
- **Fijarla para todos los visitantes:** cambia `SITE.palette` en `assets/js/data.js` (por ejemplo `SITE.palette = "turquesa";`).
- Los colores de cada paleta están al inicio de `assets/css/style.css` (`html[data-palette="..."]`). El logo cambia de color solo con la paleta; el archivo `assets/img/logo.svg` (el icono de la pestaña) está en morado.
