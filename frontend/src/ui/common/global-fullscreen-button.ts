import {
  isFullscreenActive,
  isFullscreenSupported,
  onFullscreenChange,
  toggleFullscreen,
} from '../../platform/fullscreen';

export interface GlobalFullscreenButtonHandle {
  dispose: () => void;
}

const ENTER_FULLSCREEN_SVG = `
  <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" shape-rendering="crispEdges">
    <path d="M2 2h5v2H4v3H2V2zm9 0h5v5h-2V4h-3V2zM2 11h2v3h3v2H2v-5zm12 0h2v5h-5v-2h3v-3z" fill="currentColor"/>
  </svg>
`;

const EXIT_FULLSCREEN_SVG = `
  <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" shape-rendering="crispEdges">
    <path d="M5 2h2v5H2V5h3V2zm6 0h2v3h3v2h-5V2zM2 11h5v5H5v-3H2v-2zm9 0h5v2h-3v3h-2v-5z" fill="currentColor"/>
  </svg>
`;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function isLikelyTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/**
 * Monta un único botón global discreto y accesible de Pantalla Completa (`⛶`)
 * en la esquina superior derecha de TODAS las pantallas de Kimawen (`T-035`),
 * sincronizado con el atajo `F` y el estado real del navegador.
 */
export function mountGlobalFullscreenButton(
  doc: Document = document
): GlobalFullscreenButtonHandle {
  if (!isFullscreenSupported(doc)) {
    return { dispose: () => {} };
  }

  const existing = doc.getElementById('kimawen-global-fullscreen-btn');
  existing?.remove();

  const btn = doc.createElement('button');
  btn.id = 'kimawen-global-fullscreen-btn';
  btn.type = 'button';
  btn.className = 'global-fullscreen-btn';

  const sync = (active: boolean): void => {
    btn.classList.toggle('is-active', active);
    btn.innerHTML = active ? EXIT_FULLSCREEN_SVG : ENTER_FULLSCREEN_SVG;
    btn.title = active ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)';
    btn.setAttribute(
      'aria-label',
      active ? 'Salir de pantalla completa' : 'Activar pantalla completa'
    );
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  };

  const triggerToggle = (): void => {
    void toggleFullscreen(doc.documentElement, doc, isLikelyTouchDevice());
  };

  const handleClick = (): void => {
    triggerToggle();
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== 'f' && event.key !== 'F') return;
    if (isTypingTarget(event.target)) return;
    event.preventDefault();
    triggerToggle();
  };

  sync(isFullscreenActive(doc));
  btn.addEventListener('click', handleClick);
  window.addEventListener('keydown', handleKeyDown);
  const unsubscribe = onFullscreenChange(sync, doc);
  doc.body.appendChild(btn);

  return {
    dispose: () => {
      unsubscribe();
      btn.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
      btn.remove();
    },
  };
}
