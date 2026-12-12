import { pxCircle, pxEllipse, pxRect } from './constants';

/** Coordenadas exactas de la chimenea pixel art (espacio 480×270). */
export const CABIN_CHIMNEY_POS = { x: 375, y: 141 } as const;

const SEPIA = '#2b1e1b';

/**
 * Cabaña acogedora de Kimawen dibujada 100 % en pixel art nativo (480×270)
 * en perspectiva frontal-3/4, con tejado terracota con musgo, chimenea de piedra,
 * ventanas cálidas iluminadas, farol colgante y cerca de madera junto a la huerta.
 */
export function drawValleyCottage(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 0.65);
  const x = 362 + ox;
  const y = 198;

  // Sombra de contacto
  pxEllipse(ctx, x + 36, y + 1, 42, 6, 'rgba(30, 22, 20, 0.34)');

  // ── Chimenea de piedra ──
  pxRect(ctx, x + 8, y - 54, 11, 24, SEPIA);
  pxRect(ctx, x + 9, y - 53, 9, 22, '#8f8679');
  pxRect(ctx, x + 9, y - 53, 4, 22, '#b3a99a');
  pxRect(ctx, x + 9, y - 47, 9, 1, '#686056');
  pxRect(ctx, x + 9, y - 41, 9, 1, '#686056');
  pxRect(ctx, x + 7, y - 55, 13, 3, SEPIA);
  pxRect(ctx, x + 8, y - 54, 11, 1, '#b8ae9f');
  pxRect(ctx, x + 9, y - 54, 4, 1, '#7a9a4a');

  // ── Cuerpo de madera + estuco crema ──
  pxRect(ctx, x + 5, y - 29, 64, 29, SEPIA);
  // Frente soleado crema
  pxRect(ctx, x + 6, y - 28, 44, 27, '#dfc9a2');
  pxRect(ctx, x + 6, y - 28, 44, 4, '#bca07b'); // Sombra bajo alero
  // Costado lateral derecho en sombra cálida
  pxRect(ctx, x + 50, y - 28, 18, 27, '#b2916c');
  pxRect(ctx, x + 50, y - 28, 18, 5, '#8f7050');

  // Entramado de vigas de madera
  pxRect(ctx, x + 6, y - 28, 3, 27, '#6b432e');
  pxRect(ctx, x + 27, y - 28, 2, 27, '#6b432e');
  pxRect(ctx, x + 48, y - 28, 3, 27, '#6b432e');
  pxRect(ctx, x + 65, y - 28, 3, 27, '#6b432e');
  pxRect(ctx, x + 6, y - 14, 62, 2, '#6b432e');

  // Zócalo de piedras en la base
  pxRect(ctx, x + 6, y - 4, 62, 3, '#787064');
  for (let sx = 7; sx < 65; sx += 7) {
    pxRect(ctx, x + sx, y - 4, 5, 2, '#9c9385');
  }

  // ── Puerta + escaloncito conectado al sendero ──
  pxRect(ctx, x + 31, y - 18, 12, 18, SEPIA);
  pxRect(ctx, x + 32, y - 17, 10, 16, '#7a4b32');
  pxRect(ctx, x + 33, y - 16, 3, 14, '#966040');
  pxRect(ctx, x + 37, y - 16, 4, 14, '#966040');
  pxRect(ctx, x + 39, y - 9, 2, 2, '#f5cc84');
  pxRect(ctx, x + 29, y - 1, 16, 3, SEPIA);
  pxRect(ctx, x + 30, y, 14, 1, '#bcb09c');

  // ── Ventanas con luz cálida de hogar ──
  const glowPulse = 0.85 + Math.sin(elapsed * 2.8) * 0.15;
  // Ventana frontal
  pxRect(ctx, x + 11, y - 21, 13, 11, SEPIA);
  pxRect(ctx, x + 12, y - 20, 11, 9, '#ffda88');
  pxRect(ctx, x + 13, y - 19, 4, 4, '#fff5d4');
  pxRect(ctx, x + 17, y - 20, 1, 9, '#5c3826');
  pxRect(ctx, x + 12, y - 16, 11, 1, '#5c3826');
  pxRect(ctx, x + 10, y - 10, 15, 2, SEPIA);
  pxRect(ctx, x + 11, y - 10, 13, 1, '#8f5d3e');

  // Ventana lateral
  pxRect(ctx, x + 54, y - 20, 8, 9, SEPIA);
  pxRect(ctx, x + 55, y - 19, 6, 7, '#f2be6b');
  pxRect(ctx, x + 58, y - 19, 1, 7, '#5c3826');
  pxRect(ctx, x + 55, y - 16, 6, 1, '#5c3826');

  // ── Tejado escalonado pixel art (terracota cálido + musgo) ──
  const roofH = 25;
  for (let row = 0; row <= roofH; row += 1) {
    const ry = y - 52 + row;
    const leftX = x + 28 - Math.round(row * 1.15);
    const frontRightX = x + 28 + Math.round(row * 1.05);
    const backRightX = x + 56 + Math.round(row * 0.72);

    // Caída lateral de tejas terracota
    pxRect(ctx, frontRightX, ry, backRightX - frontRightX + 1, 1, SEPIA);
    const tileCol =
      row < 6 ? '#d98856' : row % 4 === 0 ? '#8c442c' : row < 16 ? '#b8613d' : '#9c4e32';
    if (backRightX - frontRightX > 2) {
      pxRect(ctx, frontRightX + 1, ry, backRightX - frontRightX - 1, 1, tileCol);
    }

    // Hastial frontal triangular de madera con borde de alero
    pxRect(ctx, leftX, ry, frontRightX - leftX + 1, 1, SEPIA);
    if (row >= 3 && frontRightX - leftX > 5) {
      pxRect(ctx, leftX + 3, ry, frontRightX - leftX - 5, 1, row % 3 === 0 ? '#9c623d' : '#b8784b');
    }
  }
  // Cumbrera iluminada por el sol
  pxRect(ctx, x + 27, y - 53, 31, 2, SEPIA);
  pxRect(ctx, x + 28, y - 52, 29, 1, '#f0ae72');

  // Manchas de musgo oliva sobre las tejas
  pxRect(ctx, x + 38, y - 47, 6, 2, '#7d9c4b');
  pxRect(ctx, x + 40, y - 45, 4, 1, '#98b556');
  pxRect(ctx, x + 57, y - 34, 6, 2, '#7d9c4b');
  pxRect(ctx, x + 59, y - 32, 4, 1, '#98b556');

  // Ventanita redonda del ático
  pxCircle(ctx, x + 27, y - 37, 4, SEPIA);
  pxCircle(ctx, x + 27, y - 37, 3, '#ffe49e');
  pxRect(ctx, x + 27, y - 40, 1, 6, '#6a422c');
  pxRect(ctx, x + 24, y - 37, 6, 1, '#6a422c');

  // Alero sobre puerta + farolito colgante
  pxRect(ctx, x + 28, y - 21, 18, 3, SEPIA);
  pxRect(ctx, x + 29, y - 20, 16, 1, '#a45f3c');
  const lx = x + 44;
  const ly = y - 16;
  pxRect(ctx, lx, ly - 2, 1, 2, SEPIA);
  pxRect(ctx, lx - 1, ly, 4, 5, SEPIA);
  pxRect(ctx, lx, ly + 1, 2, 3, '#ffea9e');

  // Halos pixelados suaves alrededor de la ventana y el farol
  pxCircle(ctx, x + 17, y - 15, 18, `rgba(255, 222, 134, ${(0.18 * glowPulse).toFixed(3)})`);
  pxCircle(ctx, lx + 1, ly + 2, 13, `rgba(255, 222, 134, ${(0.24 * glowPulse).toFixed(3)})`);

  // ── Cerquita de madera a la izquierda junto a la huerta ──
  const fx = x - 40;
  const fy = y - 1;
  pxRect(ctx, fx, fy - 7, 41, 2, SEPIA);
  pxRect(ctx, fx, fy - 3, 41, 2, SEPIA);
  pxRect(ctx, fx + 1, fy - 7, 39, 1, '#9f6a45');
  pxRect(ctx, fx + 1, fy - 3, 39, 1, '#9f6a45');
  for (let px = 0; px <= 36; px += 9) {
    pxRect(ctx, fx + px, fy - 10, 4, 11, SEPIA);
    pxRect(ctx, fx + px + 1, fy - 9, 2, 9, '#b57b50');
  }
}

/**
 * Muelle pixel art anclado en la orilla izquierda del lago (x=52..106) con pilotes
 * sumergidos, onditas 1px y farol cálido reflejado en el agua.
 */
export function drawLakesidePier(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 0.65);
  const x0 = 52 + ox;
  const y = 220;
  const width = 54;

  // Sombra sobre el lago
  pxRect(ctx, x0 + 8, y + 4, width - 6, 5, 'rgba(26, 46, 56, 0.36)');

  // Pilotes en el agua + onditas 1px
  const posts = [x0 + 10, x0 + 26, x0 + 42, x0 + 50];
  for (const px of posts) {
    pxRect(ctx, px, y + 2, 4, 9, SEPIA);
    pxRect(ctx, px + 1, y + 3, 2, 7, '#73482f');
    if (Math.sin(elapsed * 2.2 + px) > -0.3) {
      pxRect(ctx, px - 2, y + 10, 8, 1, 'rgba(220, 244, 244, 0.5)');
    }
  }

  // Tablero de madera
  pxRect(ctx, x0, y - 3, width + 3, 7, SEPIA);
  pxRect(ctx, x0 + 1, y - 2, width + 1, 3, '#b87d50');
  pxRect(ctx, x0 + 1, y + 1, width + 1, 2, '#8b5936');
  for (let tx = x0 + 6; tx < x0 + width; tx += 5) {
    pxRect(ctx, tx, y - 2, 1, 3, '#5c3823');
  }

  // Poste con farol en la punta del muelle
  const tipX = x0 + width - 2;
  pxRect(ctx, tipX, y - 16, 4, 14, SEPIA);
  pxRect(ctx, tipX + 1, y - 15, 2, 12, '#9e6842');
  pxRect(ctx, tipX + 3, y - 15, 5, 2, SEPIA);
  pxRect(ctx, tipX + 5, y - 13, 4, 5, SEPIA);
  pxRect(ctx, tipX + 6, y - 12, 2, 3, '#ffe79e');

  const pulse = 0.85 + Math.sin(elapsed * 2.9 + 1) * 0.15;
  pxCircle(ctx, tipX + 7, y - 10, 12, `rgba(255, 226, 144, ${(0.24 * pulse).toFixed(3)})`);
  pxRect(ctx, tipX + 4, y + 12, 6, 1, `rgba(255, 228, 152, ${(0.4 * pulse).toFixed(3)})`);
  pxRect(ctx, tipX + 5, y + 15, 4, 1, `rgba(255, 228, 152, ${(0.28 * pulse).toFixed(3)})`);
}

/**
 * Puente arqueado pixel art apoyado en ambas orillas del arroyo (x=180..240, y=244),
 * uniendo el tramo este y oeste del sendero de tierra sin ningún espacio flotante.
 */
export function drawFootbridge(ctx: CanvasRenderingContext2D, parallaxX = 0): void {
  const ox = Math.round(parallaxX * 0.65);
  const cx = 210 + ox;
  const y = 244;
  const halfW = 30;

  // Sombra sobre el arroyo
  pxEllipse(ctx, cx, y + 5, halfW - 3, 4, 'rgba(24, 44, 54, 0.38)');

  // Escaneo columna por columna para arco pixel art limpio
  for (let dx = -halfW; dx <= halfW; dx += 1) {
    const t = dx / halfW;
    const arch = Math.round((1 - t * t) * 5);
    const py = y - arch;

    // Baranda trasera
    pxRect(ctx, cx + dx, py - 8, 1, 2, SEPIA);
    pxRect(ctx, cx + dx, py - 7, 1, 1, '#9a6540');

    // Tablero principal
    pxRect(ctx, cx + dx, py - 1, 1, 6, SEPIA);
    const plankCol = (dx + halfW) % 5 === 0 ? '#6e4328' : '#be8456';
    pxRect(ctx, cx + dx, py, 1, 3, plankCol);
    pxRect(ctx, cx + dx, py + 3, 1, 1, '#8a5634');
  }

  // Postes frontales y baranda frontal
  const postOffsets = [-halfW + 2, -14, 0, 14, halfW - 2];
  for (const dx of postOffsets) {
    const t = dx / halfW;
    const py = y - Math.round((1 - t * t) * 5);
    pxRect(ctx, cx + dx - 1, py - 8, 3, 10, SEPIA);
    pxRect(ctx, cx + dx, py - 7, 1, 8, '#b57b50');
  }

  for (let dx = -halfW + 1; dx <= halfW - 1; dx += 1) {
    const t = dx / halfW;
    const py = y - Math.round((1 - t * t) * 5) - 6;
    pxRect(ctx, cx + dx, py - 1, 1, 3, SEPIA);
    pxRect(ctx, cx + dx, py, 1, 1, '#c88e60');
  }
}
