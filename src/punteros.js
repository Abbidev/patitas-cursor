// El puntero que dibuja la app, debajo de la mascota. El punto donde hace click es el 0,0.
// Las medidas son las mismas que en cursor-sistema.js, que arma el puntero de Windows para cuando la app no puede dibujar.
// Cada uno recibe el color elegido.
export const PUNTEROS = {
  redondo: (c) => `<circle r="6.2" fill="${c}" stroke="#fff" stroke-width="2"/>`,
  flecha: (c) => `<path d="M1 1V20L5.6 15.8 8.8 23 12.2 21.5 9 14.4 15 14.2Z" fill="#fff" stroke="${c}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/>`,
  no: () => '',
};
