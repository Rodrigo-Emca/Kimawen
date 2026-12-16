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

/**
 * Normaliza una versión SemVer de mapa (`"v0.2.2"` -> `"0.2.2"`).
 */
export function normalizeMapVersion(version?: string | null, fallback: string = APP_VERSION): string {
  const clean = (version ?? '').trim().replace(/^v/i, '');
  return /^\d+\.\d+\.\d+/.test(clean) ? clean : fallback.trim().replace(/^v/i, '') || '0.0.0';
}

/**
 * Genera el nombre de archivo versionado para mapas del mundo o zonas (`slug-vX.Y.Z.json`),
 * sincronizado con el flujo SemVer `dev → develop → main`.
 */
export function formatVersionedMapFilename(
  baseName: string,
  version?: string | null,
  extension = '.json'
): string {
  const slug =
    baseName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kimawen-mapa';
  const cleanVersion = normalizeMapVersion(version);
  const ext = extension.startsWith('.') ? extension : `.${extension}`;
  return `${slug}-v${cleanVersion}${ext}`;
}
