import { BAG_CLOSED_SPRITE_URL } from '../../core/gameplay';
import {
  GAME_MENU_SECTIONS,
  type GameMenuSectionId,
  type GameMenuTransitionKind,
  type GuideQuestIllustrationTheme,
} from '../../core/world';

function escapeBookHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPageBotanicalSprig(side: 'left' | 'right'): string {
  const flip = side === 'right' ? 'transform="scale(-1 1) translate(-64 0)"' : '';
  return `
    <svg class="gmenu-page-botanical is-${side}" viewBox="0 0 64 52" width="64" height="52" aria-hidden="true">
      <g ${flip}>
        <path d="M6 42 C7 22, 16 10, 44 7" fill="none" stroke="#5E8A45" stroke-width="1.8" stroke-linecap="round" opacity="0.82" />
        <path d="M16 17 C12 10, 18 6, 24 12 C21 16, 18 17, 16 17 Z" fill="#8CB35E" stroke="#5E8A45" stroke-width="0.9" />
        <path d="M32 9 C35 3, 42 4, 42 10 C38 12, 35 11, 32 9 Z" fill="#8CB35E" stroke="#5E8A45" stroke-width="0.9" />
        <path d="M9 29 C3 26, 4 19, 11 21 C12 24, 11 27, 9 29 Z" fill="#5E8A45" opacity="0.85" />
        <g transform="translate(22 22)">
          <circle cx="0" cy="-3.2" r="2.5" fill="#E8A598" />
          <circle cx="3" cy="-0.8" r="2.5" fill="#E8A598" />
          <circle cx="1.9" cy="2.7" r="2.5" fill="#E8A598" />
          <circle cx="-1.9" cy="2.7" r="2.5" fill="#E8A598" />
          <circle cx="-3" cy="-0.8" r="2.5" fill="#E8A598" />
          <circle cx="0" cy="0" r="1.6" fill="#F5E6C4" />
        </g>
      </g>
    </svg>
  `;
}

/**
 * Renderiza el índice lateral con lengüetas de cuero sobresalientes en el borde derecho
 * del libro abierto para navegar en 1 clic entre capítulos.
 */
export function renderBookThumbIndex(activeSection: GameMenuSectionId): string {
  const tabsHtml = GAME_MENU_SECTIONS.map((sec, idx) => {
    const isCurrent = sec.id === activeSection;
    const labelText = isCurrent
      ? `${sec.label} (sección actual)`
      : `Ir a ${sec.label}${sec.shortcutHint ? ` (${sec.shortcutHint})` : ''}`;
    const iconHtml =
      sec.id === 'inventario'
        ? `<img class="gmenu-thumb-bag-img" src="${BAG_CLOSED_SPRITE_URL}" alt="" />`
        : sec.icon;
    return `
      <button
        type="button"
        class="gmenu-thumb-tab ${isCurrent ? 'is-current' : ''}"
        style="--thumb-accent: ${sec.accent}; --thumb-index: ${idx};"
        data-gmenu-open="${sec.id}"
        aria-current="${isCurrent ? 'page' : 'false'}"
        aria-label="${escapeBookHtml(labelText)}"
        title="${escapeBookHtml(labelText)}"
      >
        <span class="gmenu-thumb-icon" aria-hidden="true">${iconHtml}</span>
        <span class="gmenu-thumb-notch" aria-hidden="true"></span>
      </button>
    `;
  }).join('');

  return `
    <nav class="gmenu-book-thumb-index" aria-label="Índice lateral de secciones del libro">
      ${tabsHtml}
    </nav>
  `;
}

/**
 * Envuelve cualquier vista de libro abierto (2 páginas) en la encuadernación antigua de cuero,
 * hojas degradadas con lomo central, efecto 3D de paso de página y pestañas laterales (`#25`).
 */
export function renderOpenBookSpread(
  activeSection: GameMenuSectionId,
  leftPageHtml: string,
  rightPageHtml: string,
  extraSpreadClass = '',
  transition: GameMenuTransitionKind = 'none'
): string {
  const spreadClasses = ['gmenu-spread'];
  if (extraSpreadClass) spreadClasses.push(extraSpreadClass);
  if (transition === 'turn-forward') spreadClasses.push('is-turning-forward');
  if (transition === 'turn-backward') spreadClasses.push('is-turning-backward');

  const stageClass =
    transition === 'fade' ? 'gmenu-book-stage gmenu-transition-fade-in' : 'gmenu-book-stage';

  const pageTurnOverlayHtml =
    transition === 'turn-forward' || transition === 'turn-backward'
      ? `
        <div
          class="gmenu-page-turn-stage ${transition === 'turn-forward' ? 'is-forward' : 'is-backward'}"
          aria-hidden="true"
        >
          <div class="gmenu-page-turn-shadow"></div>
          <div class="gmenu-page-turn-leaf">
            <div class="gmenu-page-turn-front"></div>
            <div class="gmenu-page-turn-back"></div>
          </div>
        </div>
      `
      : '';

  return `
    <div class="${stageClass}">
      <div class="gmenu-book-assembly">
        <div class="gmenu-book-binding">
          <div class="gmenu-book-pages-stack" aria-hidden="true"></div>
          <div class="${spreadClasses.join(' ')}">
            <section class="gmenu-page gmenu-page-left">
              ${renderPageBotanicalSprig('left')}
              ${leftPageHtml}
            </section>
            <section class="gmenu-page gmenu-page-right">
              ${renderPageBotanicalSprig('right')}
              ${rightPageHtml}
            </section>
            ${pageTurnOverlayHtml}
          </div>
        </div>
        ${renderBookThumbIndex(activeSection)}
      </div>
    </div>
  `;
}

/**
 * Envuelve el Mapa del Mundo dentro de la misma plantilla fija del libro abierto
 * (lengüetas izquierdas + encuadernación + pergamino + pliegue central + paso de página 3D).
 */
export function renderMapBookFrame(transition: GameMenuTransitionKind = 'none'): string {
  const spreadClasses = ['gmenu-spread', 'gmenu-spread-map'];
  if (transition === 'turn-forward') spreadClasses.push('is-turning-forward');
  if (transition === 'turn-backward') spreadClasses.push('is-turning-backward');

  const stageClass =
    transition === 'fade' ? 'gmenu-book-stage gmenu-transition-fade-in' : 'gmenu-book-stage';

  const pageTurnOverlayHtml =
    transition === 'turn-forward' || transition === 'turn-backward'
      ? `
        <div
          class="gmenu-page-turn-stage ${transition === 'turn-forward' ? 'is-forward' : 'is-backward'}"
          aria-hidden="true"
        >
          <div class="gmenu-page-turn-shadow"></div>
          <div class="gmenu-page-turn-leaf">
            <div class="gmenu-page-turn-front"></div>
            <div class="gmenu-page-turn-back"></div>
          </div>
        </div>
      `
      : '';

  return `
    <div class="${stageClass}">
      <div class="gmenu-book-assembly">
        <div class="gmenu-book-binding">
          <div class="gmenu-book-pages-stack" aria-hidden="true"></div>
          <div class="${spreadClasses.join(' ')}">
            <div class="gmenu-book-map-host" data-gmenu-book-map-host></div>
            ${pageTurnOverlayHtml}
          </div>
        </div>
        ${renderBookThumbIndex('mapa')}
      </div>
    </div>
  `;
}

/**
 * Viñeta ilustrada estilo manuscrito antiguo + pixel-art suave para la página derecha
 * del Libro de Misiones (una ambientación dedicada por cada uno de los 6 continentes).
 */
export function renderQuestIllustrationSvg(
  theme: GuideQuestIllustrationTheme,
  caption: string
): string {
  let sceneMarkup = '';

  switch (theme) {
    case 'valley':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-valley)" />
        <circle cx="246" cy="34" r="18" fill="#ffd98a" opacity="0.92" />
        <path d="M0 78 Q55 56 122 74 T248 68 L320 74 L320 112 L0 112 Z" fill="#8b6b4d" opacity="0.65" />
        <path d="M0 86 Q88 68 175 84 T320 82 L320 112 L0 112 Z" fill="#6f8756" />
        <path d="M138 112 Q165 92 195 86 Q210 84 226 112 Z" fill="#5e92a3" opacity="0.88" />
        <rect x="64" y="62" width="38" height="24" fill="#c79b6c" stroke="#4d3221" stroke-width="2" />
        <polygon points="58,64 83,46 108,64" fill="#8b4634" stroke="#4d3221" stroke-width="2" />
        <rect x="78" y="72" width="10" height="14" fill="#5a3825" />
        <rect x="92" y="48" width="6" height="12" fill="#6d4c3b" />
        <circle cx="96" cy="40" r="4" fill="#f7ebd2" opacity="0.7" />
        <circle cx="101" cy="33" r="5" fill="#f7ebd2" opacity="0.45" />
        <polygon points="28,88 38,56 48,88" fill="#476640" />
        <polygon points="264,86 276,52 288,86" fill="#476640" />
        <polygon points="282,88 294,58 306,88" fill="#3a5634" />
      `;
      break;
    case 'fjords':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-fjords)" />
        <circle cx="72" cy="30" r="14" fill="#f2e6c9" opacity="0.85" />
        <polygon points="0,84 48,38 96,84" fill="#5b6f82" />
        <polygon points="184,84 242,32 308,84" fill="#4a5d70" />
        <polygon points="222,50 242,32 262,50 250,54 242,46 232,54" fill="#eef4f8" opacity="0.85" />
        <rect x="0" y="82" width="320" height="30" fill="#35556e" />
        <path d="M18 94 Q68 89 118 94 T218 94 T310 94" stroke="#8ab5cc" stroke-width="2" fill="none" opacity="0.7" />
        <rect x="132" y="42" width="16" height="40" fill="#e6d6b8" stroke="#3c2a1e" stroke-width="2" />
        <polygon points="128,42 140,30 152,42" fill="#9c3f32" />
        <circle cx="140" cy="39" r="5" fill="#ffe18c" />
        <polygon points="145,39 220,24 220,54" fill="#ffe18c" opacity="0.24" />
      `;
      break;
    case 'lake':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-lake)" />
        <circle cx="160" cy="44" r="18" fill="#f9d28a" opacity="0.9" />
        <path d="M0 68 Q75 48 160 66 T320 64 L320 112 L0 112 Z" fill="#5d7e6c" />
        <rect x="0" y="70" width="320" height="42" fill="#487d87" />
        <ellipse cx="160" cy="84" rx="44" ry="8" fill="#ffd98e" opacity="0.35" />
        <ellipse cx="92" cy="92" rx="18" ry="5" fill="#4b7b4e" />
        <circle cx="92" cy="89" r="4" fill="#f7c8c0" />
        <ellipse cx="228" cy="96" rx="22" ry="6" fill="#4b7b4e" />
        <circle cx="228" cy="92" r="5" fill="#fce1a6" />
        <rect x="148" y="54" width="24" height="16" fill="#bfa174" stroke="#4d3522" stroke-width="1.5" />
      `;
      break;
    case 'archipelago':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-sea)" />
        <circle cx="256" cy="28" r="15" fill="#ffe19e" opacity="0.9" />
        <rect x="0" y="68" width="320" height="44" fill="#2f6682" />
        <path d="M0 72 Q42 54 92 72 Z" fill="#829161" />
        <path d="M214 72 Q264 50 320 72 Z" fill="#718454" />
        <path d="M12 86 Q60 78 108 86 T204 86 T308 86" stroke="#8fd0e6" stroke-width="2" fill="none" opacity="0.65" />
        <path d="M160 22 L160 88 M146 34 L146 52 Q146 60 160 60 Q174 60 174 52 L174 34" stroke="#f0c869" stroke-width="3.5" fill="none" stroke-linecap="round" />
        <polygon points="160,14 155,26 165,26" fill="#f0c869" />
        <polygon points="146,24 141,36 151,36" fill="#f0c869" />
        <polygon points="174,24 169,36 179,36" fill="#f0c869" />
      `;
      break;
    case 'mountains':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-mountains)" />
        <circle cx="88" cy="28" r="13" fill="#fff0c9" opacity="0.9" />
        <polygon points="0,112 72,34 146,112" fill="#695c78" />
        <polygon points="88,112 174,22 260,112" fill="#524663" />
        <polygon points="184,112 256,42 320,112" fill="#635675" />
        <polygon points="150,48 174,22 198,48 184,54 174,44 163,54" fill="#f7f4ee" />
        <polygon points="55,54 72,34 89,54 78,58 72,50 64,58" fill="#f7f4ee" opacity="0.9" />
        <path d="M98 112 Q145 86 178 92 T240 112" stroke="#d8b57c" stroke-width="3" fill="none" stroke-dasharray="6 4" />
      `;
      break;
    case 'austral':
      sceneMarkup = `
        <rect width="320" height="112" fill="url(#q-sky-austral)" />
        <path d="M24 26 Q110 8 192 28 T306 20" stroke="#9fd9b8" stroke-width="7" fill="none" opacity="0.34" stroke-linecap="round" />
        <path d="M0 80 Q95 56 196 76 T320 72 L320 112 L0 112 Z" fill="#465f52" />
        <polygon points="34,104 52,48 70,104" fill="#2c483b" />
        <polygon points="68,108 88,42 108,108" fill="#223b30" />
        <polygon points="222,106 244,44 266,106" fill="#2c483b" />
        <polygon points="262,108 282,52 302,108" fill="#223b30" />
        <rect x="148" y="66" width="24" height="34" rx="4" fill="#8b969c" stroke="#2c3336" stroke-width="2" />
        <circle cx="160" cy="80" r="5" fill="#ffd98a" />
      `;
      break;
  }

  return `
    <figure class="gmenu-quest-vignette">
      <svg viewBox="0 0 320 112" class="gmenu-quest-vignette-svg" role="img" aria-label="${escapeBookHtml(caption)}">
        <defs>
          <linearGradient id="q-sky-valley" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#c97d63" />
            <stop offset="60%" stop-color="#eab67d" />
            <stop offset="100%" stop-color="#f7dfb3" />
          </linearGradient>
          <linearGradient id="q-sky-fjords" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#3c5268" />
            <stop offset="100%" stop-color="#9cb2c2" />
          </linearGradient>
          <linearGradient id="q-sky-lake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#6b9396" />
            <stop offset="100%" stop-color="#ecd2a2" />
          </linearGradient>
          <linearGradient id="q-sky-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#356888" />
            <stop offset="100%" stop-color="#b9d6db" />
          </linearGradient>
          <linearGradient id="q-sky-mountains" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#483b5c" />
            <stop offset="100%" stop-color="#c99f8c" />
          </linearGradient>
          <linearGradient id="q-sky-austral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#22363e" />
            <stop offset="100%" stop-color="#5d7f7c" />
          </linearGradient>
        </defs>
        ${sceneMarkup}
        <rect x="1.5" y="1.5" width="317" height="109" rx="5" fill="none" stroke="rgba(77,50,33,0.45)" stroke-width="3" />
      </svg>
      <figcaption>${escapeBookHtml(caption)}</figcaption>
    </figure>
  `;
}
