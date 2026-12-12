interface FullscreenDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableOrientation {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
}

/**
 * Determina si un dispositivo táctil se encuentra en orientación vertical
 * (útil para mostrar el aviso de girar el teléfono a horizontal).
 */
export function shouldPromptLandscape(
  viewportWidth: number,
  viewportHeight: number,
  isTouchDevice: boolean
): boolean {
  if (!isTouchDevice) {
    return false;
  }
  return viewportHeight > viewportWidth && viewportWidth <= 900;
}

export function isFullscreenSupported(doc: Document | undefined = getDocument()): boolean {
  if (!doc) return false;
  const fsDoc = doc as FullscreenDocument;
  return Boolean(fsDoc.fullscreenEnabled || fsDoc.webkitFullscreenEnabled);
}

export function isFullscreenActive(doc: Document | undefined = getDocument()): boolean {
  if (!doc) return false;
  const fsDoc = doc as FullscreenDocument;
  return Boolean(fsDoc.fullscreenElement || fsDoc.webkitFullscreenElement);
}

export async function toggleFullscreen(
  target: HTMLElement | undefined = getDocument()?.documentElement,
  doc: Document | undefined = getDocument(),
  preferLandscape = false
): Promise<boolean> {
  if (!doc || !target || !isFullscreenSupported(doc)) {
    return false;
  }

  const fsDoc = doc as FullscreenDocument;
  const fsTarget = target as FullscreenElement;

  try {
    if (isFullscreenActive(doc)) {
      if (fsDoc.exitFullscreen) {
        await fsDoc.exitFullscreen();
      } else if (fsDoc.webkitExitFullscreen) {
        await fsDoc.webkitExitFullscreen();
      }
      return false;
    }

    if (fsTarget.requestFullscreen) {
      await fsTarget.requestFullscreen();
    } else if (fsTarget.webkitRequestFullscreen) {
      await fsTarget.webkitRequestFullscreen();
    }

    // En navegadores móviles que lo soporten (ej. Android Chrome), bloquea en horizontal automáticamente
    if (preferLandscape && typeof screen !== 'undefined' && screen.orientation) {
      const orientation = screen.orientation as unknown as LockableOrientation;
      try {
        await orientation.lock?.('landscape');
      } catch {
        // Algunos navegadores móviles no permiten orientation.lock; se ignora sin error
      }
    }

    return true;
  } catch {
    return isFullscreenActive(doc);
  }
}

export function onFullscreenChange(
  callback: (active: boolean) => void,
  doc: Document | undefined = getDocument()
): () => void {
  if (!doc) {
    return () => {};
  }

  const handler = (): void => {
    callback(isFullscreenActive(doc));
  };

  doc.addEventListener('fullscreenchange', handler);
  doc.addEventListener('webkitfullscreenchange', handler);

  return () => {
    doc.removeEventListener('fullscreenchange', handler);
    doc.removeEventListener('webkitfullscreenchange', handler);
  };
}

function getDocument(): Document | undefined {
  return typeof document !== 'undefined' ? document : undefined;
}
