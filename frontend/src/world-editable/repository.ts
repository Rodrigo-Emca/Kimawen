import { APP_VERSION, formatVersionedMapFilename, normalizeMapVersion } from '../config/app-version';
import type { EditableWorldDocument } from './types';

const DEV_ENDPOINT = '/__dev/editable-world';
const STATIC_URL = './world-editable/editable-world.json';
const LOCAL_BACKUP_KEY = 'kimawen_editable_world_backup_v1';

export type EditableWorldSource = 'dev-fs' | 'static' | 'local-backup';

export async function loadEditableWorld(): Promise<{
  doc: EditableWorldDocument;
  source: EditableWorldSource;
}> {
  if (import.meta.env.DEV) {
    try {
      const res = await fetch(DEV_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; doc?: EditableWorldDocument };
        if (data.ok && data.doc) {
          return { doc: data.doc, source: 'dev-fs' };
        }
      }
    } catch {
      // Fall back to static asset
    }

    try {
      const cached = localStorage.getItem(LOCAL_BACKUP_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as EditableWorldDocument;
        if (parsed?.schemaVersion === 'kimawen-editable-world-v1') {
          return { doc: parsed, source: 'local-backup' };
        }
      }
    } catch {
      // Ignore corrupt local backup
    }
  }

  const res = await fetch(STATIC_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`No se pudo cargar ${STATIC_URL} (HTTP ${res.status}).`);
  }
  const doc = (await res.json()) as EditableWorldDocument;
  return { doc, source: 'static' };
}

/**
 * Carga el Mapamundi Editable para la vista del jugador (`M` / Guía del Viajero):
 * - En `dev`: lee la versión viva del disco (`/__dev/editable-world`) para reflejar cambios del editor al instante.
 * - En `develop` y `main`: lee exclusivamente el archivo publicado de ese entorno (`./world-editable/editable-world.json`).
 */
export async function loadEditableWorldForPlayer(): Promise<EditableWorldDocument | null> {
  if (import.meta.env.DEV) {
    try {
      const res = await fetch(DEV_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; doc?: EditableWorldDocument };
        if (data.ok && data.doc?.schemaVersion === 'kimawen-editable-world-v1') {
          return data.doc;
        }
      }
    } catch {
      // Fallback al JSON estático
    }
  }

  try {
    const res = await fetch(STATIC_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const doc = (await res.json()) as EditableWorldDocument;
    return doc?.schemaVersion === 'kimawen-editable-world-v1' ? doc : null;
  } catch {
    return null;
  }
}

export async function saveEditableWorld(
  doc: EditableWorldDocument
): Promise<{ savedToDisk: boolean; updatedAt: string }> {
  const updatedAt = new Date().toISOString();
  const mapVersion = normalizeMapVersion(doc.mapVersion, APP_VERSION);
  const payload: EditableWorldDocument = { ...doc, mapVersion, updatedAt };

  try {
    const res = await fetch(DEV_ENDPOINT, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doc: payload }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; updatedAt?: string };
      if (data.ok) {
        try {
          localStorage.removeItem(LOCAL_BACKUP_KEY);
        } catch {
          // ignore
        }
        return { savedToDisk: true, updatedAt: data.updatedAt ?? updatedAt };
      }
    }
  } catch {
    // Fallback to localStorage
  }

  try {
    localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(payload));
  } catch {
    // Quota exceeded on huge map — user can still Export JSON
  }
  return { savedToDisk: false, updatedAt };
}

export function downloadEditableWorldJson(doc: EditableWorldDocument): void {
  const mapVersion = normalizeMapVersion(doc.mapVersion, APP_VERSION);
  const payload: EditableWorldDocument = { ...doc, mapVersion };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = formatVersionedMapFilename(doc.world.name || 'kimawen-mapamundi', mapVersion, '.json');
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
