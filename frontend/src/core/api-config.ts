/**
 * Resuelve la URL base del servidor Kimawen-Backend:
 * - Si se configura `VITE_API_URL`, se usa siempre esa URL (QA / Producción).
 * - En desarrollo local (`import.meta.env.DEV`), apunta a `http://127.0.0.1:3001`.
 * - En builds estáticas sin API configurada, retorna cadena vacía (modo offline/estático).
 */
export function getBackendApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (import.meta.env.DEV) {
    return 'http://127.0.0.1:3001';
  }
  return '';
}
