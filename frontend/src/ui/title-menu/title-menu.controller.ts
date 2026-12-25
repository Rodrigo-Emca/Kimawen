import { APP_VERSION } from '../../config/app-version';
import type { TitleMenuAction } from '../../core/types';
import { getAudioEngine } from '../../platform/audio';

const MENU_MESSAGES: Record<TitleMenuAction, string> = {
  'nueva-partida': 'Próximamente · Aquí comenzará tu primer viaje por el valle de Kimawen',
  continuar: 'Próximamente · Guardado local y sincronización en la nube',
  cuenta: 'Acceso con Google y Email vía AWS Amplify Auth',
  ajustes: 'Ajustes de audio, cámara y preferencias',
  acerca: `Kimawen v${APP_VERSION} · Un mundo tranquilo de granja, magia y relatos literarios`,
};

export interface TitleMenuOptions {
  isActive?: () => boolean;
  /**
   * Manejador opcional de acciones del menú. Si devuelve `true`, se considera
   * manejada y no se muestra el toast por defecto ("Próximamente").
   */
  onAction?: (action: TitleMenuAction) => boolean | void;
}

export interface TitleMenuHandle {
  showToast: (message: string) => void;
  /** Re-sincroniza el botón seleccionado tras reordenar o deshabilitar botones del menú. */
  syncSelection: () => void;
}

/**
 * Controlador desacoplado del menú de la pantalla inicial (mouse, toque, teclado y toast).
 */
export function initTitleMenu(options: TitleMenuOptions = {}): TitleMenuHandle {
  const isActive = options.isActive ?? (() => true);

  const getButtons = (): HTMLButtonElement[] =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('[data-menu-action]'));
  const getNavigableButtons = (): HTMLButtonElement[] =>
    getButtons().filter((btn) => !btn.disabled);

  const toastEl = document.getElementById('menu-toast');
  let toastTimeout: number | undefined;
  let selectedButton: HTMLButtonElement | null = null;

  const showToast = (message: string): void => {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    if (toastTimeout !== undefined) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 3600);
  };

  const setSelectedButton = (targetBtn: HTMLButtonElement | null): void => {
    const all = getButtons();
    const navigable = all.filter((btn) => !btn.disabled);
    if (navigable.length === 0) {
      selectedButton = null;
      all.forEach((btn) => btn.classList.remove('is-selected'));
      return;
    }

    selectedButton = targetBtn && !targetBtn.disabled ? targetBtn : navigable[0];
    all.forEach((btn) => btn.classList.toggle('is-selected', btn === selectedButton));
  };

  const audio = getAudioEngine();

  const moveSelection = (delta: 1 | -1): void => {
    const navigable = getNavigableButtons();
    if (navigable.length === 0) return;
    const currentIdx = selectedButton ? navigable.indexOf(selectedButton) : -1;
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + delta + navigable.length) % navigable.length;
    const nextBtn = navigable[nextIdx];
    if (nextBtn !== selectedButton) {
      audio.playSfx('sfx_ui_hover');
    }
    setSelectedButton(nextBtn);
    nextBtn.focus();
  };

  getButtons().forEach((btn) => {
    btn.addEventListener('mouseenter', () => {
      if (!btn.disabled) {
        if (btn !== selectedButton) {
          audio.playSfx('sfx_ui_hover');
        }
        setSelectedButton(btn);
      }
    });
    btn.addEventListener('focus', () => {
      if (!btn.disabled) setSelectedButton(btn);
    });
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      audio.playSfx('sfx_ui_click');
      setSelectedButton(btn);
      const action = btn.dataset.menuAction as TitleMenuAction | undefined;
      if (action && options.onAction?.(action) === true) {
        return;
      }
      if (action === 'acerca') {
        const credits = audio.getActiveCredits();
        const creditsSuffix = credits.length > 0 ? ` · ${credits.join(' · ')}` : '';
        showToast(`${MENU_MESSAGES.acerca}${creditsSuffix}`);
        return;
      }
      showToast((action && MENU_MESSAGES[action]) ?? 'Próximamente en Kimawen');
    });
  });

  setSelectedButton(null);

  window.addEventListener('keydown', (event) => {
    if (!isActive()) return;
    if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
      event.preventDefault();
      moveSelection(1);
    } else if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
      event.preventDefault();
      moveSelection(-1);
    }
  });

  return {
    showToast,
    syncSelection: () => setSelectedButton(null),
  };
}
