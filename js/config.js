// Configuración general del restaurante.
// En producción estos datos vendrán del servidor; en el prototipo se editan aquí
// (o desde el panel de administración, que los guarda solo en ese navegador).
window.CASONA_CONFIG = {
  nombre: 'Casona Chitagá',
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
