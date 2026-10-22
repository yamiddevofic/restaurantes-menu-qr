// Carta del restaurante. Las fotos son de ejemplo (Unsplash) mientras llegan las reales.
// `img` es el identificador de la foto en Unsplash; puede reemplazarse por una ruta local
// (p. ej. "assets/platos/hamburguesa.jpg").
window.CASONA_MENU = {
  heroImg: '1561758033-d89a9ad46330',

  categories: [
    { id: 'hamburguesas', name: 'Hamburguesas', desc: 'Carne 100% de res a la parrilla, pan artesanal y salsas de la casa.' },
    { id: 'perros', name: 'Perros y sándwiches', desc: 'Clásicos de la calle, bien cargados y recién hechos.' },
    { id: 'pizzas', name: 'Pizzas', desc: 'Masa delgada, horneada al momento. Tamaño personal.' },
    { id: 'pollo', name: 'Alitas y pollo', desc: 'Crocantes por fuera, jugosas por dentro.' },
    { id: 'compartir', name: 'Para compartir', desc: 'Picadas y platos grandes para la mesa.' },
    { id: 'bebidas', name: 'Bebidas', desc: 'Frías, naturales y malteadas espesas.' },
    { id: 'postres', name: 'Postres', desc: 'El cierre dulce de la casona.' }
  ],

  items: [
    // Hamburguesas
    { id: 'h1', cat: 'hamburguesas', name: 'Clásica Casona', price: 18000, img: '1568901346375-23c9450c58cd', featured: true, tags: ['Más pedida'],
      desc: 'Carne de 150 g, queso cheddar, lechuga, tomate, cebolla caramelizada y salsa de la casa.' },
    { id: 'h2', cat: 'hamburguesas', name: 'Doble Smash', price: 26000, img: '1550547660-d9450f859349', featured: true, tags: ['Nueva'],
      desc: 'Dos carnes smash con doble cheddar fundido, pepinillos y mayo ahumada.' },
    { id: 'h3', cat: 'hamburguesas', name: 'BBQ Tocineta', price: 24000, img: '1561758033-d89a9ad46330', tags: [],
      desc: 'Carne de 150 g, tocineta crocante, aros de cebolla y salsa BBQ. Incluye papas.' },
    { id: 'h4', cat: 'hamburguesas', name: 'Combo Casona', price: 29000, img: '1594212699903-ec8a3eca50f5', featured: true, tags: ['Combo'],
      desc: 'Clásica Casona + papas a la francesa + gaseosa personal.' },

    // Perros y sándwiches
    { id: 'p1', cat: 'perros', name: 'Perro Casona', price: 14000, img: '1619740455993-9e612b1af08a', featured: true, tags: ['Más pedido'],
      desc: 'Salchicha americana, queso gratinado, papita triturada, piña y salsas.' },
    { id: 'p2', cat: 'perros', name: 'Sándwich Club', price: 17000, img: '1553909489-cd47e0907980', tags: [],
      desc: 'Pan tostado, pollo, jamón, queso, tocineta, lechuga y tomate.' },
    { id: 'p3', cat: 'perros', name: 'Burrito Mixto', price: 19000, img: '1626700051175-6818013e1d4f', tags: ['Picante'],
      desc: 'Tortilla de trigo con res y pollo, fríjol, arroz, guacamole y pico de gallo.' },

    // Pizzas
    { id: 'z1', cat: 'pizzas', name: 'Pepperoni', price: 22000, img: '1565299624946-b28f40a0ae38', tags: [],
      desc: 'Salsa napolitana, mozzarella y abundante pepperoni.' },
    { id: 'z2', cat: 'pizzas', name: 'Margarita', price: 20000, img: '1574071318508-1cdbab80d002', tags: ['Vegetariana'],
      desc: 'Tomate, mozzarella fresca, albahaca y aceite de oliva.' },
    { id: 'z3', cat: 'pizzas', name: 'Carnes de la Casona', price: 25000, img: '1604382354936-07c5d9983bd3', tags: [],
      desc: 'Pepperoni, jamón, chorizo, tocineta y maíz tierno.' },

    // Alitas y pollo
    { id: 'a1', cat: 'pollo', name: 'Alitas BBQ x8', price: 23000, img: '1608039755401-742074f0548d', featured: true, tags: ['Picante'],
      desc: 'Bañadas en BBQ, búfalo o miel mostaza. Con papas y aderezo ranch.' },
    { id: 'a2', cat: 'pollo', name: 'Pollo apanado', price: 20000, img: '1626082927389-6cd097cdc6ec', tags: [],
      desc: 'Presas crocantes con papas a la francesa y ensalada de repollo.' },
    { id: 'a3', cat: 'pollo', name: 'Nachos con todo', price: 18000, img: '1513456852971-30c0b8199d4d', tags: ['Para compartir'],
      desc: 'Totopos, carne desmechada, queso fundido, guacamole y crema agria.' },

    // Para compartir
    { id: 'c1', cat: 'compartir', name: 'Salchipapa Casona', price: 16000, img: '1585109649139-366815a0d713', featured: true, tags: ['Más pedida'],
      desc: 'Papas a la francesa, salchicha, queso costeño, huevos de codorniz y salsas.' },
    { id: 'c2', cat: 'compartir', name: 'Picada Casona', price: 45000, img: '1527477396000-e27163b481c2', tags: ['Para 3–4'],
      desc: 'Chorizo, morcilla, carne, chicharrón, papa criolla, arepa y guacamole.' },
    { id: 'c3', cat: 'compartir', name: 'Costillas BBQ', price: 34000, img: '1544025162-d76694265947', tags: [],
      desc: 'Media costilla de cerdo glaseada en BBQ con papas rústicas.' },
    { id: 'c4', cat: 'compartir', name: 'Pinchos mixtos', price: 22000, img: '1555939594-58d7cb561ad1', tags: [],
      desc: 'Tres pinchos de res, pollo y cerdo con vegetales asados y arepa.' },

    // Bebidas
    { id: 'b1', cat: 'bebidas', name: 'Malteada', price: 12000, img: '1572490122747-3968b75cc699', featured: true, tags: [],
      desc: 'Vainilla, chocolate, fresa u Oreo. Con crema batida.' },
    { id: 'b2', cat: 'bebidas', name: 'Limonada de hierbabuena', price: 8000, img: '1523677011781-c91d1bbe2f9e', tags: [],
      desc: 'Limón natural, hierbabuena fresca y mucho hielo.' },
    { id: 'b3', cat: 'bebidas', name: 'Jugo natural', price: 7000, img: '1600271886742-f049cd451bba', tags: [],
      desc: 'Naranja, mora, lulo o maracuyá. En agua o en leche.' },
    { id: 'b4', cat: 'bebidas', name: 'Soda saborizada', price: 9000, img: '1544145945-f90425340c7e', tags: ['Nueva'],
      desc: 'Soda con frutos rojos, maracuyá o mango biche.' },
    { id: 'b5', cat: 'bebidas', name: 'Gaseosa', price: 4500, img: '1622483767028-3f66f32aef97', tags: [],
      desc: 'Personal 400 ml. Pregunta por los sabores disponibles.' },

    // Postres
    { id: 'd1', cat: 'postres', name: 'Sundae con brownie', price: 11000, img: '1563805042-7684c019e1cb', tags: [],
      desc: 'Helado de vainilla, brownie tibio, salsa de chocolate y maní.' },
    { id: 'd2', cat: 'postres', name: 'Donas glaseadas', price: 6000, img: '1551024601-bec78aea704b', tags: [],
      desc: 'Par de donas con glaseado de chocolate o arequipe.' },
    { id: 'd3', cat: 'postres', name: 'Fresas con crema', price: 10000, img: '1488477181946-6428a0291777', tags: [],
      desc: 'Fresas frescas, crema chantilly y crocante de galleta.' }
  ]
};
