# Changelog

Todos los cambios importantes de este proyecto se documentan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Añadido
- Comando `npm run nuevo-restaurante` para crear la web de otro restaurante con su nombre, logo, carta, fotos y color, manteniendo el mismo diseño.
- La marca queda separada del código: `js/config.js` (nombre, ciudad, tipo de comida, lema, asistente), `css/marca.css` (color) y logos con nombres genéricos (`assets/logo*.svg`).
- Formato de carta en JSON en español (`scripts/menu-ejemplo.json`).

### Cambiado
- El color de acento ahora es un conjunto de variables CSS (`--accent`, `--accent-rgb`…) en lugar de estar escrito en cada regla.
- Los textos del inicio, el nombre del asistente y las instrucciones de la IA salen de `js/config.js`.
- La franja animada usa los nombres de las categorías de la carta.
- La tarjeta PNG del QR respeta la proporción del logo de cada restaurante.

### Corregido
- El logo de Casona: techos, chimenea, puerta y ventanas redibujados rectos.

## [0.1.0] - 2026-10-22

Primera versión del prototipo.

### Añadido

#### Menú para clientes
- Carta por categorías con fotos, favoritos, búsqueda y animaciones.
- Mesa y zona desde el QR; pedido, llamado al mesero y cuenta por WhatsApp.
- Productos agotados visibles pero no pedibles, al final de su categoría.
- Sugerencias de nota por producto según la categoría (por ejemplo, "sin azúcar, con poco hielo" en bebidas).

#### Panel de administración
- Sección **Menú disponible**: interruptor de disponible/agotado, botón "Todo disponible", filtros, búsqueda y resumen.
- Crear, editar y eliminar productos y categorías; ordenar categorías.
- Ejemplos y textos de ayuda del formulario según la categoría elegida.
- Mesas y QR: crear una o varias mesas, descargar en PNG, imprimir y copiar enlaces.
- Ajustes: WhatsApp, dirección del menú, copias de seguridad y restablecer el menú original.

#### Servidor
- Servidor Node (`server.mjs`) que sirve el sitio y la API de IA.
- Claves de IA guardadas solo en el servidor (`ia-config.json`); nunca se devuelven completas.
- PIN del panel comprobado en el servidor para todas las rutas de IA.
- Límites para el asistente público: por minuto, por día y por dispositivo, y total diario.

#### IA
- Proveedores configurables desde el panel: Claude (por defecto, Claude Opus 5.5 con esfuerzo bajo y respaldo automático), OpenRouter, OpenAI, Gemini, Groq, Ollama, LM Studio y cualquier servidor compatible con OpenAI.
- Lista de modelos y prueba de conexión sin costo.
- **Crear con IA**: la ficha del producto se llena desde una frase escrita o dictada, con etiquetas que reutilizan las de la carta y detección de "favoritos".
- Dictado por voz con el navegador y, si no está disponible, grabación y transcripción en el servidor (Groq, OpenAI o Whisper local).
- Filtro de frases inventadas por Whisper cuando el audio no tiene voz.
- Fotos de los platos con IA (Together AI, OpenRouter, OpenAI u otro compatible), reducidas a 800 px en WebP.

#### Sona
- Asistente para clientes con nombre propio, tono formal pero cercano.
- Barra "¿Qué se le antoja?" en el inicio, con frases que se escriben solas y sugerencias rápidas.
- Botón flotante "Pregúntele a Sona" que aparece al bajar del inicio y se aparta de la barra del carrito.
- Chat para pedir en lenguaje natural: opciones de la carta por cada cosa pedida, cantidades ajustables, elección de iguales o diferentes y aviso para confirmar en el carrito.
- La conversación se conserva al ir al carrito y al recargar; se borra con la X o al enviar el pedido.
- Suscripción mensual controlada por el desarrollador (`npm run sona` y clave de desarrollador en Ajustes).
- Sin suscripción vigente, nada de Sona se carga en el menú y "Crear con IA" se oculta.

### Corregido
- El panel ya no se desborda horizontalmente con filas largas de filtros.
- Los botones del encabezado del panel ya no se salen de la pantalla en celulares.
- Con Sona activa, el inicio cabe completo en ventanas bajas de escritorio y su barra no se desvanece al empezar a bajar.

[0.1.0]: https://github.com/yamiddevofic/restaurantes-menu-qr/tree/Sona
