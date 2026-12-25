import { APP_VERSION } from './app-version';

export type ReleaseKind = 'MAJOR' | 'MINOR' | 'PATCH';

export interface ReleaseNoteEntry {
  readonly version: string;
  readonly date: string;
  readonly kind: ReleaseKind;
  readonly title: string;
  readonly summary: string;
  readonly highlights: readonly string[];
}

export interface ScheduledMaintenanceWindow {
  readonly id: string;
  readonly targetVersion?: string;
  /** Inicio en formato ISO-8601 con huso Argentina (-03:00), ej: "2026-12-15T22:00:00-03:00" */
  readonly startsAt: string;
  /** Fin estimado en formato ISO-8601 con huso Argentina (-03:00), ej: "2026-12-15T22:45:00-03:00" */
  readonly endsAt: string;
  /** Texto informativo adicional para el aviso previo o durante la actualización */
  readonly notice?: string;
  /** Mensaje al intentar iniciar o continuar partida durante la ventana activa */
  readonly blockMessage?: string;
}

export interface ReleaseStatusManifest {
  readonly currentVersion: string;
  readonly scheduledMaintenance: ScheduledMaintenanceWindow | null;
  readonly notes: readonly ReleaseNoteEntry[];
}

/**
 * Historial oficial de Notas de la Versión orientadas a jugadores.
 * Sincronizado con `CHANGELOG.md` y la versión de `package.json`.
 */
export const RELEASE_NOTES_CATALOG: readonly ReleaseNoteEntry[] = [
  {
    version: '0.7.0',
    date: '2026-12-25',
    kind: 'MINOR',
    title: 'Interior del Gran Árbol-Refugio, Casa en el Árbol, Sombras Dinámicas y Horizonte Vivo',
    summary:
      '¡Ya podés entrar al Gran Árbol-Refugio y explorar sus copas hasta la Casa en el Árbol! Además sumamos un horizonte natural infinito alrededor del valle, sombras reales por silueta para sol y fogatas, y pulido de colisiones.',
    highlights: [
      'Acceso interior al Gran Árbol-Refugio y Casa en el Árbol: al avanzar hacia el hueco de la base del árbol podés confirmar tu ingreso y recorrer la plataforma inferior ampliada, la escalera colgante con balanceo, la plataforma superior despejada, el puente colgante, el porche y el interior de la casa con áreas listas para colocar objetos.',
      'Modales de confirmación «Madera y Pergamino»: cada cruce (entrar al árbol, bajar al valle, entrar o salir de la casa) pregunta antes de cambiar de mapa para evitar salidas accidentales.',
      'Horizonte natural continuo sin bordes negros: el valle se extiende visualmente 40 tiles más allá de sus fronteras con bosques y colinas vivas, y si intentás caminar fuera del borde límite tu viajero te lo advierte con mensajes inmersivos.',
      'Sombras dinámicas por silueta y luz de fogata: nueva luz solar lateral con silueta animada de tu personaje, sombras radiales en tiempo real proyectadas por fogatas y faroles cercanos, bordes sellados en el mapa hexagonal y colisiones orgánicas ajustadas a las raíces del árbol, cofres y troncos.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-24',
    kind: 'MINOR',
    title: 'Audio Completo, Vista Isométrica Fija 2D y El Claro del Árbol-Refugio',
    summary:
      '¡El valle cobra vida con música, ambiente y un nuevo inicio! Sumamos sistema híbrido de audio en 3 canales, cámara isométrica diagonal fija con sprites 2D pixel art y el rediseño hexagonal de «El Claro del Árbol-Refugio» con relieve real.',
    highlights: [
      'Música, ambiente y efectos (SFX): nueva banda sonora cálida en portada, Test del Viajero, Libro y valle; ambiente natural de viento y pájaros; 26 efectos de pasos, tala, cultivo, cofre y UI; y 3 controles independientes en Ajustes (Música, Ambiente y Efectos).',
      'Cámara isométrica diagonal fija (45°) y arte 2D pixel art: conservamos el zoom 125%–250% y sumamos sombras reales por silueta, iluminación dinámica, transparencia suave (~0.4) al pasar detrás de árboles o estructuras y rediseño completo de arbustos, cercas y flora.',
      'Nuevo escenario inicial hexagonal «El Claro del Árbol-Refugio» (80×80): terreno orgánico sin bordes cuadrados, sistema de relieve 3D con riscos y rampas caminables, inicio dentro del Cráter de Caída, Gran Árbol-Refugio ancestral, fogata animada con luz cálida y río ancho con puente roto hacia la cabaña de la orilla opuesta.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-12-17',
    kind: 'MINOR',
    title: 'Tala, Agricultura, Cofre Espacial 12×8, Mochila por Bolsillos y Nuevo Libro',
    summary:
      'Gran actualización de jugabilidad e interfaz: ya podés talar árboles, cultivar tu parcela, guardar tus recursos en el cofre de la cabaña con cuadrícula espacial y disfrutar del rediseño ilustrado «Madera y Pergamino» en el inventario y la Guía del Viajero.',
    highlights: [
      'Tala y agricultura vivas: talá árboles por resistencia y rareza (1 a 5★) con regeneración automática en tiempo real (tronco → brote → adulto) y sembrá, regá y cosechá en tierra fértil con actualización automática sin recargar.',
      'Nuevo menú radial de 12 casilleros tipo reloj al tocar objetos del valle (con foco 3D, paginación y acceso directo a Sembrar → Semillas) y ajuste fino del área clicable del personaje.',
      'Almacenamiento espacial realista: cofre 2×1 con musgo junto a la cabaña (cuadrícula 12×8 persistente y acceso frontal) y mochila auto-organizada en 4 bolsillos ilustrados (Principal, Delantero, Semillas y Herramientas). Arrastrá para mover grupos enteros o hacé clic simple para mover 1 unidad al instante o elegir cantidad.',
      'Rediseño oficial «Madera y Pergamino»: nuevas ilustraciones botánicas en Cofre y Mochila, y Guía del Viajero renovada con portada vertical en cuero repujado, personaje animado en vivo en el medallón central y páginas abiertas en pergamino con pestañas derechas.',
    ],
  },
  {
    version: '0.4.1',
    date: '2026-12-17',
    kind: 'PATCH',
    title: 'Atajo Tab / Esc para la Guía del Viajero en Pantalla Completa',
    summary:
      'Corregimos el conflicto de la tecla Esc en Pantalla Completa para que puedas abrir y cerrar la Guía del Viajero sin salir del modo inmersivo.',
    highlights: [
      'Nuevo atajo universal Tab para abrir y cerrar la Guía del Viajero en cualquier navegador sin salir de Pantalla Completa.',
      'En navegadores compatibles y en la app de PC, un toque corto de Esc abre o cierra el libro sin abandonar Pantalla Completa (mantené pulsado Esc o presioná F / ⛶ para salir).',
      'Aviso breve al activar Pantalla Completa y pistas de teclado actualizadas en pantalla (Tab / Esc).',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-16',
    kind: 'MINOR',
    title: 'Guardado en la Nube, Autoguardado Inteligente y Nombres Únicos',
    summary:
      '¡Tu viaje ahora te acompaña a cualquier dispositivo! Sumamos guardado en la nube con autoguardado inteligente, indicador de salud de conexión en el HUD y nombres de personaje únicos globales.',
    highlights: [
      'Guardado en la nube y autoguardado: tu personaje, ubicación, equipamiento y exploración se guardan periódicamente en tu cuenta para continuar desde cualquier dispositivo, con respaldo si se corta internet y selector claro si existen dos versiones de tu partida.',
      'Nueva tarjeta de viajero en pantalla: acceso directo al libro (📖), a tu perfil desde el nombre, nombre del mapa actual siempre visible y orbe de estado de conexión (verde, rojo o gris) con modal de salud y botón «💾 Guardar» siempre disponible en la Guía del Viajero.',
      'Nombres de personaje únicos globales (3 a 20 caracteres): validación en tiempo real al crear tu viajero para que tu nombre sea irrepetible en todo Kimawen.',
      'Acceso guiado para guardar en navegador y móvil: si jugás sin cuenta y pulsás Guardar, podés conectarte con Google o correo verificado para resguardar tu partida al instante (en la app de PC sigue disponible el guardado offline).',
    ],
  },
  {
    version: '0.3.2',
    date: '2026-12-16',
    kind: 'PATCH',
    title: 'Panel de Ajustes sin scroll e Ícono Oficial en Escritorio PC',
    summary:
      'Pulido visual en el panel de Ajustes y actualización de los ejecutables de Windows con el emblema oficial de Kimawen.',
    highlights: [
      'El panel «⚙ Ajustes» ahora muestra todas las opciones de Audio y Pantalla en una sola vista limpia sin necesidad de hacer scroll vertical.',
      'Los ejecutables de escritorio para Windows (versión Portable e Instalador) integran el ícono oficial de Kimawen en la aplicación, instalador y accesos directos.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-12-16',
    kind: 'PATCH',
    title: 'Lectura de Condiciones y Privacidad sin perder datos en Cuenta',
    summary:
      'Corrección de usabilidad en el modal «Cuenta · Google / Email» para revisar los documentos legales sin abandonar el formulario.',
    highlights: [
      'Condiciones del Servicio y Política de Privacidad ahora se abren en un sub-modal encima de «Cuenta · Google / Email»: al pulsar «← Volver a Cuenta» o Esc conservás todo lo que estabas escribiendo intacto.',
      'El botón «← Volver a Cuenta» de las páginas públicas independientes (/privacidad.html y /terminos.html) regresa directamente al modal de Cuenta.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-16',
    kind: 'MINOR',
    title: 'Cuentas con Google y Email, Logotipo Oficial y Páginas Legales',
    summary:
      'Ya podés vincular tu cuenta en Kimawen con Google o correo electrónico, manteniendo intacto el modo invitado local y estrenando nuestro emblema oficial.',
    highlights: [
      'Nuevo acceso «Cuenta · Google / Email» integrado con AWS Amplify Gen 3: registro con verificación de correo obligatoria, inicio de sesión, recuperación de contraseña, botón «Continuar con Google» y opción irreversible de eliminación definitiva de cuenta.',
      'Modo invitado local preservado: podés jugar libremente sin cuenta y conectar Google o Email cuando quieras desde el menú inicial.',
      'Estrenamos el logotipo oficial de Kimawen (emblema «K» con enredadera y farol de orbe celeste espiritual) en la interfaz, favicon web e ícono de escritorio.',
      'Publicación de nuestras páginas oficiales de Política de Privacidad y Condiciones del Servicio accesibles desde el juego.',
    ],
  },
  {
    version: '0.2.2',
    date: '2026-12-16',
    kind: 'PATCH',
    title: '¡Bienvenidos a Kimawen! y Nuevo Mapamundi del Mundo',
    summary:
      'Estrenamos nuestra identidad oficial Kimawen y renovamos el Mapamundi del jugador integrado en la Guía del Viajero y la tecla M.',
    highlights: [
      'Identidad oficial renovada: el mundo y todas sus pantallas ahora llevan el nombre Kimawen.',
      'Nuevo Mapamundi cartográfico integrado en la Guía del Viajero y en la tecla M, con costas definidas, biomas detallados, bosques en tres densidades, Bosques Especiales, ríos y cuatro estilos de cuevas.',
      'Conserva la niebla de exploración, tus marcadores personales y agrega mejor fluidez al hacer zoom y desplazarte sobre el mapa.',
      'Alineación pulida del botón de Pantalla Completa y sincronización del mapa por versiones entre entornos.',
    ],
  },
  {
    version: '0.2.1',
    date: '2026-12-12',
    kind: 'PATCH',
    title: 'Menú Inteligente, Notas de Versión y Mejoras en la Guía del Viajero',
    summary:
      'Correcciones post-lanzamiento de v0.2.0 y mejoras de usabilidad en la pantalla inicial y el libro in-game.',
    highlights: [
      'Versión visible del menú principal sincronizada automáticamente y nuevo panel de Notas de la Versión con avisos de mantenimiento programado (hora Argentina).',
      'Menú principal inteligente: «Continuar viaje» pasa al primer lugar cuando ya tenés partida (y se deshabilita si aún no creaste una), con alerta de confirmación antes de reiniciar (1 partida por jugador).',
      'Nuevo acceso rápido «Salir de la partida» directamente en la pantalla general del libro (Esc) junto a los botones de cierre y pantalla completa.',
      'Botón ✕ del libro igualado al tamaño de Pantalla Completa, portada del libro escalada a pantallas grandes y corrección de cabecera en dispositivos móviles.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-11',
    kind: 'MINOR',
    title: 'Guía del Viajero, Atlas Integrado y Valle HD-2D',
    summary:
      '¡Bienvenido a la gran actualización 0.2.0! Estrenamos el Valle de Kimawen jugable en HD-2D, el Test del Viajero y el libro «Guía del Viajero» con el mapa completo del mundo.',
    highlights: [
      'Atlas del Mundo integrado dentro del libro «Guía del Viajero» con paneo fluido a 60 FPS, filtros y hasta 25 marcadores personales.',
      'Libro antiguo renovado con lengüetas laterales por icono, efecto 3D de paso de página y Diario de Misiones en 6 capítulos continentales.',
      'Test del Viajero con 5 cartas ilustradas, sistema de especies híbridas Soft Pixel Art y panel de Equipo / Inventario.',
      'Botón global de Pantalla Completa (⛶ / F) y nuevo panel de Ajustes desde la pantalla inicial.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-03',
    kind: 'MINOR',
    title: 'Inicio de Kimawen y Pantalla Inicial 16-bit',
    summary:
      'Primera versión fundacional del cliente multiplataforma de Kimawen (Web, Móvil y PC Windows).',
    highlights: [
      'Paisaje animado del Valle al Atardecer y menú principal navegable con mouse, toque y teclado.',
      'Base técnica multiplataforma con soporte táctil, pantalla completa y empaquetado de escritorio.',
    ],
  },
];

export const DEFAULT_RELEASE_STATUS_MANIFEST: ReleaseStatusManifest = {
  currentVersion: APP_VERSION,
  scheduledMaintenance: null,
  notes: RELEASE_NOTES_CATALOG,
};
