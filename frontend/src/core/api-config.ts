/**
 * Resuelve la URL base del servidor Kimawen-Backend:
 * - Si se configura `VITE_API_URL`, se usa siempre esa URL (QA / Producción / Electron).
 * - En desarrollo local (`import.meta.env.DEV`), apunta a `http://127.0.0.1:3001`.
 * - En despliegue web sobre HTTP/HTTPS (ej. AWS Amplify Gen 3 con `/api` en el mismo origen),
 *   usa `window.location.origin`.
 * - En builds estáticas offline (`file://` sin `VITE_API_URL`), retorna cadena vacía.
 */
export function getBackendApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (import.meta.env.DEV) {
    return 'http://127.0.0.1:3001';
  }
  if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}
