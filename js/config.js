// Configuración general del restaurante (lo que cambia de un restaurante a otro).
// La crea `npm run nuevo-restaurante`; el diseño y el código de la web son comunes a todos.
// En producción estos datos vendrán del servidor; en el prototipo se editan aquí
// (o desde el panel de administración, que los guarda solo en ese navegador).
window.CASONA_CONFIG = {
  nombre: 'Casona Chitagá',
  // Para los textos del menú y para el asistente
  ciudad: 'Chitagá',
  region: 'Norte de Santander',
  tipo: 'comida rápida',
  lema: 'Antojos con sabor',
  lemaScript: 'de casa',
  descripcion: 'Hamburguesas, perros, pizzas y más.',
  // Nombre del asistente de IA (suscripción) e ícono entre palabras de la franja: 'casa' o 'estrella'
  asistente: 'Sona',
  marquesinaIcono: 'casa',
  // Número que recibe los pedidos: código de país + número, sin "+" ni espacios.
  whatsapp: '573001234567',
  // PIN del panel de administración. Solo para la demo: no es una protección real.
  adminPin: '1234',
  // Plan con IA: muestra el asistente para crear productos por voz o texto.
  // Requiere el servidor (npm start) con un proveedor configurado en .env.
  planIA: true,
  direccion: 'Calle principal, Chitagá · Norte de Santander',
  horario: 'Lunes a domingo · 12:00 m. – 10:00 p.m.',
  instagram: 'casonachitaga'
};
