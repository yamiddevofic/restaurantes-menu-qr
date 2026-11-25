# Casona Chitagá · Menú digital con QR

Menú digital para restaurantes: cada mesa tiene su código QR, el cliente ve la carta en el celular, arma su pedido y lo envía por WhatsApp con el número de mesa. Incluye un panel de administración y **Sona**, un asistente de IA opcional que se ofrece por suscripción mensual.

> **Estado: prototipo.** El menú, las mesas y los ajustes del restaurante se guardan en el navegador (`localStorage`) donde se editan. Lo que se cambia en el panel solo lo ven los clientes que abren el menú en ese mismo navegador. Para usarlo con clientes reales hace falta guardar esos datos en el servidor (ver [Limitaciones](#limitaciones)).

## Funcionalidades

### Menú para clientes (`index.html`)
- Carta por categorías con fotos, favoritos, búsqueda y animaciones.
- Mesa y zona tomadas del QR (`index.html?mesa=5&zona=Terraza`).
- Pedido con cantidades y notas por producto (las sugerencias de nota cambian según la categoría).
- Envío del pedido, llamado al mesero y solicitud de cuenta por WhatsApp.
- Productos agotados visibles pero no pedibles.

### Panel de administración (`admin.html`)
- **Menú disponible:** marcar agotado/disponible con un toque, crear y editar productos y categorías, ordenar categorías.
- **Mesas y QR:** crear mesas (una o varias), descargar el QR en PNG, imprimir y copiar enlaces.
- **Ajustes:** WhatsApp del pedido, dirección pública del menú, proveedor de IA, suscripción de Sona y copias de seguridad.

### Sona · asistente de IA (suscripción mensual)
- **Para los clientes:** barra "¿Qué se le antoja?" en el inicio y botón flotante "Pregúntele a Sona". El cliente pide en lenguaje natural ("quiero dos perros calientes y una hamburguesa"), Sona ofrece las opciones de la carta, el cliente elige (iguales o diferentes) y se agregan al carrito con la cantidad pedida. El pedido siempre lo confirma el cliente en el carrito.
- **En el panel ("Crear con IA"):** describir o dictar un producto y la IA llena nombre, categoría, precio, descripción, etiquetas y favoritos; además genera la foto del plato.
- Sin suscripción vigente, nada de Sona aparece en el menú (ni en el HTML) y "Crear con IA" se oculta.

## Requisitos

- Node.js 22.9 o superior.
- Para Sona: una clave de un proveedor de IA (Claude, OpenRouter, OpenAI, Gemini, Groq) o un modelo local (Ollama, LM Studio).

## Instalación

```bash
npm install
```

```bash
npm start
```

- Menú: <http://localhost:5188/?mesa=1>
- Panel: <http://localhost:5188/admin.html> (PIN de prueba: `1234`)

El servidor sirve el sitio y expone la API de IA. Las claves viven solo en el servidor; el navegador nunca las recibe.

## Configuración

### Datos del restaurante
En [`js/config.js`](js/config.js): nombre, WhatsApp por defecto, PIN del panel, dirección y horario. La carta inicial está en [`js/menu-data.js`](js/menu-data.js); desde el panel se edita sin tocar código.

### Proveedor de IA
En el panel: **Ajustes → Asistente de IA**. Se elige proveedor, se pega la clave y se escoge el modelo (con lista de modelos y prueba de conexión sin costo). Se guarda en `ia-config.json`, solo en el servidor.

| Proveedor | Clave | Notas |
|---|---|---|
| Claude (Anthropic) | `ANTHROPIC_API_KEY` | Por defecto, Claude Opus 5.5 con esfuerzo bajo |
| OpenRouter, OpenAI, Gemini, Groq | La de cada servicio | Formato compatible con OpenAI |
| Ollama, LM Studio | No necesita | Gratis y local; más lento en equipos sin GPU |
| Otro compatible con OpenAI | Opcional | vLLM, llama.cpp, LocalAI… |

Opcionalmente se pueden dar valores iniciales en un archivo `.env` (ver [`.env.example`](.env.example)).

### Dictado por voz
Chrome, Edge y Safari dictan gratis con el reconocimiento del navegador. En otros navegadores (Firefox, Brave, Chromium) la app graba el audio y lo transcribe en el servidor con el proveedor elegido en **Ajustes → Dictado por voz**: Groq (Whisper), OpenAI o un Whisper local. Para el Whisper local con Docker:

```bash
docker run -d --restart unless-stopped --name speaches -p 127.0.0.1:8000:8000 -v hf-hub-cache:/home/ubuntu/.cache/huggingface/hub -e WHISPER__TTL=-1 -e WHISPER__COMPUTE_TYPE=int8 ghcr.io/speaches-ai/speaches:latest-cpu
```

```bash
curl -X POST localhost:8000/v1/models/Systran/faster-whisper-small
```

### Fotos con IA
En **Ajustes → Fotos con IA**: Together AI (FLUX.1 schnell, el más económico), OpenRouter, OpenAI u otro compatible. Se pide la calidad más baja que se ve bien y la foto se reduce a 800 px en WebP antes de guardarse en `assets/platos/`.

## Crear la web de otro restaurante

Con un comando se crea una copia con su propia marca y el mismo diseño, panel, servidor y Sona:

```bash
npm run nuevo-restaurante
```

Pregunta los datos uno por uno, o se le pasan como opciones:

```bash
npm run nuevo-restaurante -- --nombre "La Esquina" --color "#d9534f" --logo ~/logo.svg --menu ~/menu.json --fotos ~/fotos --carpeta ../la-esquina
```

| Opción | Qué es |
|---|---|
| `--nombre` | Nombre del restaurante (obligatorio) |
| `--carpeta` | Dónde se crea (por defecto `../nombre-del-restaurante`; nunca sobrescribe una carpeta con archivos) |
| `--color` | Color principal en `#RRGGBB`; de él sale toda la paleta de acento |
| `--logo` | Logo para fondos oscuros (SVG, PNG o JPG). Sin logo, se usa el nombre como logotipo |
| `--fuente` | Letra de la interfaz, por su nombre en Google Fonts (por defecto Outfit) |
| `--logo-negro`, `--icono` | Versión para impresión y el ícono cuadrado (si faltan, se generan a partir del logo) |
| `--menu`, `--fotos`, `--portada` | Carta en JSON ([formato de ejemplo](scripts/menu-ejemplo.json)), carpeta de fotos y foto del inicio |
| `--ciudad`, `--region`, `--tipo`, `--lema`, `--lema-script`, `--descripcion` | Textos del inicio y datos que usa el asistente |
| `--whatsapp`, `--asistente`, `--puerto` | WhatsApp de pedidos, nombre del asistente (por defecto Sona) y puerto del servidor |

La copia recibe un PIN propio y su propio `.env` con el puerto. Lo que cambia de un restaurante a otro vive solo en:
`js/config.js` (datos y textos), `js/menu-data.js` (carta), `css/marca.css` (color), `assets/logo.svg`, `assets/logo-negro.svg`, `assets/logo-cuadrado.svg` (logos) y `assets/platos/` (fotos).

## Suscripción de Sona

La controla el desarrollador. El restaurante ve el estado en Ajustes, pero no puede activarla con el PIN.

| Comando | Qué hace |
|---|---|
| `npm run sona` | Muestra el estado |
| `npm run sona -- activar` | Activa o renueva 30 días (se suman al periodo vigente) |
| `npm run sona -- activar 90` | Activa o renueva N días |
| `npm run sona -- activar 2026-12-31` | Activa hasta una fecha |
| `npm run sona -- desactivar` | Apaga Sona de inmediato |
| `npm run sona -- clave` | Genera la clave de desarrollador para administrarla desde **Ajustes → Suscripción de Sona** |

La licencia se guarda en `licencia.json` (solo la huella de la clave). No hace falta reiniciar el servidor. También se puede fijar la clave con `DEV_KEY` en `.env`.

## Estructura

```
index.html        Menú para clientes
admin.html        Panel de administración
server.mjs        Servidor: sitio estático, API de IA, PIN y límites
ia.mjs            Proveedores de IA, Sona, voz, imágenes y licencia
sona.mjs          Comandos de la suscripción (npm run sona)
js/config.js      Datos y textos del restaurante (marca)
js/menu-data.js   Carta inicial (marca)
css/marca.css     Color principal (marca)
scripts/          Comando para crear la web de otro restaurante
js/store.js       Persistencia del prototipo y textos de ayuda por categoría
js/menu.js        Lógica del menú y del asistente para clientes
js/admin.js       Lógica del panel
js/icons.js       Iconos SVG
css/              Estilos (base, menú y panel)
assets/           Logos y fotos generadas
```

Archivos privados que no se suben al repositorio: `.env`, `ia-config.json`, `licencia.json` y `node_modules/`.

## Seguridad

- Las claves de IA están solo en el servidor y nunca se devuelven completas al navegador.
- Las rutas de IA del panel exigen el PIN, comprobado en el servidor. **El PIN `1234` es de prueba:** cámbielo (o use `ADMIN_PIN` en `.env`) antes de usarlo con un restaurante real.
- El asistente para clientes es público y tiene límites: 6 consultas por minuto y 60 al día por dispositivo, y 800 al día en total (`CLIENTE_IA_MAX_DIA`).
- La IA nunca agrega productos ni envía pedidos por su cuenta: solo ofrece opciones de la carta.

## Limitaciones

- El menú, las mesas y los ajustes del restaurante se guardan en el navegador donde se editan; falta llevarlos al servidor para que apliquen a todos los clientes.
- El PIN del panel es una protección mínima; falta un inicio de sesión real.
- Los modelos locales pequeños son lentos y se confunden en conversaciones con clientes; para Sona se recomienda un modelo en la nube.
