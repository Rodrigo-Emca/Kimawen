const CURTAIN_ID = 'kimawen-screen-transition-curtain';
const FADE_IN_MS = 230;
const HOLD_MS = 45;
const FADE_OUT_MS = 270;

let activeTransition: Promise<void> | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function getOrCreateCurtain(): HTMLElement {
  let el = document.getElementById(CURTAIN_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = CURTAIN_ID;
    el.className = 'screen-transition-curtain';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

/**
 * Ejecuta una transición suave de oscurecimiento cálido (tono sepia nocturno)
 * entre dos pantallas de Kimawen: oscurece -> ejecuta `onMidpoint` -> revela la nueva vista.
 */
export function runScreenTransition(onMidpoint: () => void | Promise<void>): Promise<void> {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    return Promise.resolve(onMidpoint());
  }

  const run = async (): Promise<void> => {
    const curtain = getOrCreateCurtain();
    curtain.classList.add('is-blocking');
    // Forzamos reflow para garantizar que la transición de opacidad siempre dispare
    void curtain.offsetWidth;
    curtain.classList.add('is-visible');

    await wait(FADE_IN_MS);
    try {
      await onMidpoint();
    } finally {
      await nextFrame();
      await wait(HOLD_MS);
      curtain.classList.remove('is-visible');
      await wait(FADE_OUT_MS);
      curtain.classList.remove('is-blocking');
    }
  };

  if (activeTransition) {
    activeTransition = activeTransition.then(run, run);
    return activeTransition;
  }

  const current = run().finally(() => {
    if (activeTransition === current) {
      activeTransition = null;
    }
  });
  activeTransition = current;
  return current;
}
