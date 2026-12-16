import { describe, expect, it } from 'vitest';
import packageJson from '../package.json';
import { APP_VERSION, formatAppVersionLabel } from '../src/config/app-version';
import {
  DEFAULT_RELEASE_STATUS_MANIFEST,
  type ScheduledMaintenanceWindow,
} from '../src/config/release-notes';
import {
  DEFAULT_MAINTENANCE_BLOCK_MESSAGE,
  ReleaseNotesSeenStore,
  evaluateMaintenanceWindow,
  formatArgentinaDateTime,
  formatArgentinaWindow,
  getReleaseNoteForVersion,
  mergeReleaseStatusManifest,
} from '../src/core/services/release-status';
import type { StorageLike } from '../src/core/types';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('Versión automática desde package.json (B-006 / #04)', () => {
  it('sincroniza APP_VERSION directamente con package.json', () => {
    expect(APP_VERSION).toBe(packageJson.version);
    expect(formatAppVersionLabel()).toBe(`Kimawen · v${packageJson.version}`);
  });

  it('normaliza prefijos v/V al formatear la etiqueta', () => {
    expect(formatAppVersionLabel('0.3.1')).toBe('Kimawen · v0.3.1');
    expect(formatAppVersionLabel('v1.0.0')).toBe('Kimawen · v1.0.0');
    expect(formatAppVersionLabel('  V0.2.5  ')).toBe('Kimawen · v0.2.5');
  });
});

describe('Notas de la Versión y Ventana de Mantenimiento en hora Argentina (#28 / T-030)', () => {
  const scheduledWindow: ScheduledMaintenanceWindow = {
    id: 'release-0-3-0',
    targetVersion: '0.3.0',
    startsAt: '2026-12-20T22:00:00-03:00',
    endsAt: '2026-12-20T22:45:00-03:00',
  };

  it('devuelve phase none cuando no hay ventana configurada o es inválida', () => {
    expect(evaluateMaintenanceWindow(null).phase).toBe('none');
    expect(evaluateMaintenanceWindow(null).blocksPlay).toBe(false);

    const invalid: ScheduledMaintenanceWindow = {
      id: 'bad',
      startsAt: '2026-12-20T23:00:00-03:00',
      endsAt: '2026-12-20T22:00:00-03:00',
    };
    expect(evaluateMaintenanceWindow(invalid).phase).toBe('none');
    expect(evaluateMaintenanceWindow(invalid).blocksPlay).toBe(false);
  });

  it('anuncia actualización programada antes del horario ART sin bloquear el ingreso', () => {
    // 20/12/2026 20:30 hora Argentina (23:30 UTC)
    const before = new Date('2026-12-20T23:30:00Z');
    const result = evaluateMaintenanceWindow(scheduledWindow, before);

    expect(result.phase).toBe('upcoming');
    expect(result.blocksPlay).toBe(false);
    expect(result.bannerTitle).toContain('Actualización programada');
    expect(result.bannerTitle).toContain('v0.3.0');
    expect(result.formattedWindowArt).toContain('22:00');
    expect(result.formattedWindowArt).toContain('22:45');
    expect(result.formattedWindowArt).toContain('hora Argentina');
  });

  it('bloquea Iniciar/Continuar durante la ventana activa ART con el mensaje esperado', () => {
    // 20/12/2026 22:15 hora Argentina (21/12 01:15 UTC)
    const during = new Date('2026-12-21T01:15:00Z');
    const result = evaluateMaintenanceWindow(scheduledWindow, during);

    expect(result.phase).toBe('active');
    expect(result.blocksPlay).toBe(true);
    expect(result.blockMessage).toBe(DEFAULT_MAINTENANCE_BLOCK_MESSAGE);
    expect(result.bannerTitle).toContain('Actualización de versión en progreso');
  });

  it('libera automáticamente el bloqueo al finalizar la ventana horaria', () => {
    // 20/12/2026 22:45 hora Argentina exactas (21/12 01:45 UTC)
    const after = new Date('2026-12-21T01:45:00Z');
    const result = evaluateMaintenanceWindow(scheduledWindow, after);

    expect(result.phase).toBe('ended');
    expect(result.blocksPlay).toBe(false);
  });

  it('formatea fechas y franjas en hora Argentina (UTC-3) de forma consistente', () => {
    const start = new Date('2026-12-21T01:00:00Z'); // 20/12/2026 22:00 ART
    const endSameDay = new Date('2026-12-21T01:45:00Z'); // 20/12/2026 22:45 ART
    const endNextDay = new Date('2026-12-21T03:30:00Z'); // 21/12/2026 00:30 ART

    expect(formatArgentinaDateTime(start)).toBe('20/12/2026 22:00 hs (hora Argentina)');
    expect(formatArgentinaWindow(start, endSameDay)).toBe(
      '20/12/2026 de 22:00 a 22:45 hs (hora Argentina)'
    );
    expect(formatArgentinaWindow(start, endNextDay)).toBe(
      '20/12/2026 22:00 hs a 21/12/2026 00:30 hs (hora Argentina)'
    );
  });

  it('recuerda la última versión leída y vuelve a notificar al cambiar de versión', () => {
    const storage = createMemoryStorage();
    const store = new ReleaseNotesSeenStore(storage);

    expect(store.hasUnreadReleaseNotes('0.2.0')).toBe(true);
    store.markVersionSeen('0.2.0');
    expect(store.hasUnreadReleaseNotes('0.2.0')).toBe(false);
    expect(store.hasUnreadReleaseNotes('0.2.1')).toBe(true);
  });

  it('combina de forma segura el manifiesto remoto de release-status.json', () => {
    const merged = mergeReleaseStatusManifest(
      { scheduledMaintenance: scheduledWindow },
      DEFAULT_RELEASE_STATUS_MANIFEST
    );
    expect(merged.scheduledMaintenance?.id).toBe('release-0-3-0');
    expect(merged.currentVersion).toBe(APP_VERSION);

    const cleared = mergeReleaseStatusManifest(
      { scheduledMaintenance: null },
      merged
    );
    expect(cleared.scheduledMaintenance).toBeNull();

    const note = getReleaseNoteForVersion(DEFAULT_RELEASE_STATUS_MANIFEST.notes, '0.2.0');
    expect(note?.version).toBe('0.2.0');
    expect(note?.highlights.length).toBeGreaterThan(0);
  });
});
