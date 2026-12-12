import packageJson from '../../package.json';

/**
 * Versión oficial del cliente Kimawen leída automáticamente desde `package.json`.
 * Al actualizar versión con `npm version <X.Y.Z>` (skill `gestionar-versiones`),
 * todos los textos visibles del menú principal y notas de versión se sincronizan sin edición manual.
 */
export const APP_VERSION: string = packageJson.version;

/**
 * Formatea la etiqueta del badge superior del menú principal (`Kimawen · vX.Y.Z`).
 */
export function formatAppVersionLabel(version: string = APP_VERSION): string {
  const clean = version.trim().replace(/^v/i, '') || '0.0.0';
  return `Kimawen · v${clean}`;
}
