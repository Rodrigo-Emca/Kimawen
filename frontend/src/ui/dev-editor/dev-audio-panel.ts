import {
  AUDIO_CATALOG,
  resolveHarvestHitSfxId,
  type AmbientTrackId,
  type AudioChannel,
  type AudioCueDefinition,
  type AudioCueId,
  type AudioManifest,
  type BgmTrackId,
  type SfxId,
} from '../../core/audio';
import {
  resolveObjectActionSfx,
  type ObjectAudioActionKey,
  type ObjectInteractivityConfig,
} from '../../core/gameplay';
import type { AudioSettings } from '../../core/services/audio-settings';
import type { DevAudioDiskFile } from './dev-audio-repository';

export type DevAudioFilterChannel = 'all' | AudioChannel;

export interface ObjectSoundSlotMeta {
  readonly key: ObjectAudioActionKey;
  readonly label: string;
  readonly fallbackSfx: SfxId | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ALL_CUES: readonly AudioCueDefinition[] = Object.values(AUDIO_CATALOG);
const SFX_CUES: readonly AudioCueDefinition[] = ALL_CUES.filter((c) => c.channel === 'sfx');

/**
 * Devuelve las ranuras de sonido relevantes según el modo de interactividad de un objeto.
 */
export function getObjectSoundSlots(
  assetId: string,
  cfg: ObjectInteractivityConfig
): readonly ObjectSoundSlotMeta[] {
  if (cfg.mode === 'harvestable') {
    return [
      {
        key: 'onHitSfx',
        label: 'Al golpear / talar / picar',
        fallbackSfx: resolveHarvestHitSfxId(assetId, cfg.requiredToolKind),
      },
      {
        key: 'onDestroySfx',
        label: 'Al completar / caer (0 PS)',
        fallbackSfx: 'sfx_tala_caida',
      },
      {
        key: 'onInspectSfx',
        label: 'Al observar (👁)',
        fallbackSfx: null,
      },
    ];
  }

  if (cfg.mode === 'farm-plot') {
    return [
      { key: 'onPlantSfx', label: 'Al sembrar semilla (🌱)', fallbackSfx: 'sfx_sembrar' },
      { key: 'onWaterSfx', label: 'Al regar parcela (💧)', fallbackSfx: 'sfx_regar' },
      { key: 'onHarvestSfx', label: 'Al cosechar fruto (🧺)', fallbackSfx: 'sfx_cosechar' },
      { key: 'onInspectSfx', label: 'Al observar (👁)', fallbackSfx: null },
    ];
  }

  if (cfg.mode === 'storage') {
    return [
      { key: 'onOpenSfx', label: 'Al abrir cofre', fallbackSfx: 'sfx_cofre_abrir' },
      { key: 'onCloseSfx', label: 'Al cerrar cofre', fallbackSfx: 'sfx_cofre_cerrar' },
      { key: 'onInspectSfx', label: 'Al observar (👁)', fallbackSfx: null },
    ];
  }

  return [{ key: 'onInspectSfx', label: 'Al observar (👁)', fallbackSfx: null }];
}

/**
 * Renderiza la tarjeta «🔊 Sonidos del Objeto» embebida en la ficha de cada objeto (`#dev-interactions`).
 */
export function renderObjectSoundsCard(
  assetId: string,
  cfg: ObjectInteractivityConfig
): string {
  const slots = getObjectSoundSlots(assetId, cfg);

  const rowsHtml = slots
    .map((slot) => {
      const configured = cfg.sounds?.[slot.key] ?? '';
      const effectiveSfx = resolveObjectActionSfx(cfg, slot.key, slot.fallbackSfx);
      const defaultLabel = slot.fallbackSfx
        ? `Automático (${AUDIO_CATALOG[slot.fallbackSfx].label})`
        : 'Automático (silencio)';

      const optionsHtml = [
        `<option value="" ${configured === '' ? 'selected' : ''}>${escapeHtml(defaultLabel)}</option>`,
        `<option value="none" ${configured === 'none' ? 'selected' : ''}>🔇 Silencio (sin sonido)</option>`,
        ...SFX_CUES.map(
          (sfx) =>
            `<option value="${sfx.id}" ${configured === sfx.id ? 'selected' : ''}>🔊 ${escapeHtml(sfx.label)} (${sfx.id})</option>`
        ),
      ].join('');

      return `
        <div class="dev-int-sound-slot-row">
          <label class="dev-int-field">
            <span>${escapeHtml(slot.label)}</span>
            <select class="dev-int-input" data-di-obj-sound="${slot.key}">
              ${optionsHtml}
            </select>
          </label>
          <button
            type="button"
            class="dev-mini-btn dev-int-play-btn"
            data-di-preview-sfx="${effectiveSfx ?? ''}"
            ${effectiveSfx ? '' : 'disabled'}
            title="${effectiveSfx ? `Escuchar ${effectiveSfx}` : 'Sin sonido asignado'}"
          >
            ▶ Probar
          </button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="dev-int-card">
      <div class="dev-int-card-head">
        <h3>🔊 Sonidos del Objeto</h3>
        <span class="dev-int-sound-hint">Se prueban al instante aquí y en el Simulador InPlay</span>
      </div>
      <div class="dev-int-sound-slots">
        ${rowsHtml}
      </div>
    </div>
  `;
}

export interface DevAudioStudioRenderState {
  readonly manifest: AudioManifest;
  readonly manifestDirty: boolean;
  readonly manifestSaving: boolean;
  readonly diskFiles: readonly DevAudioDiskFile[];
  readonly channelFilter: DevAudioFilterChannel;
  readonly searchQuery: string;
  readonly activeBgm: BgmTrackId | null;
  readonly activeAmbient: AmbientTrackId | null;
  readonly audioSettings: Readonly<AudioSettings>;
}

const CHANNEL_LABELS: Record<AudioChannel, string> = {
  music: '🎵 Música (BGM)',
  ambient: '🌿 Ambiente',
  sfx: '🔊 Efectos (SFX)',
};

/**
 * Renderiza la pestaña completa «🎵 Música y Sonidos» dentro de `#dev-interactions`:
 * - Mezclador rápido de 3 canales en vivo
 * - Prueba de todas las pistas BGM, ambientes y SFX
 * - Asignación directa de archivos reales `.ogg`/`.mp3` de `public/audio/` en `manifest.json`
 * - Editor de créditos de audio (ej. "Made with ElevenMusic")
 */
export function renderAudioStudioTab(state: DevAudioStudioRenderState): string {
  const q = state.searchQuery.trim().toLowerCase();
  const musicCount = ALL_CUES.filter((c) => c.channel === 'music').length;
  const ambientCount = ALL_CUES.filter((c) => c.channel === 'ambient').length;
  const sfxCount = SFX_CUES.length;
  const customAssignedCount = Object.keys(state.manifest.tracks).length;

  const filtered = ALL_CUES.filter((cue) => {
    if (state.channelFilter !== 'all' && cue.channel !== state.channelFilter) return false;
    if (!q) return true;
    return (
      cue.id.toLowerCase().includes(q) ||
      cue.label.toLowerCase().includes(q) ||
      cue.suggestedFile.toLowerCase().includes(q)
    );
  });

  const renderFileOptions = (assigned: string): string => {
    const fileSet = new Set(state.diskFiles.map((f) => f.path));
    const extraOption =
      assigned && !fileSet.has(assigned)
        ? `<option value="${escapeHtml(assigned)}" selected>⚠ ${escapeHtml(assigned)} (no encontrado en disco)</option>`
        : '';

    return [
      `<option value="" ${!assigned ? 'selected' : ''}>✨ Síntesis Web Audio (por defecto)</option>`,
      extraOption,
      ...state.diskFiles.map(
        (f) =>
          `<option value="${escapeHtml(f.path)}" ${assigned === f.path ? 'selected' : ''}>📁 ${escapeHtml(f.path)} (${f.sizeKb} KB)</option>`
      ),
    ].join('');
  };

  const renderSection = (channel: AudioChannel): string => {
    const cues = filtered.filter((c) => c.channel === channel);
    if (cues.length === 0) return '';

    const rows = cues
      .map((cue) => {
        const assigned = state.manifest.tracks[cue.id] ?? '';
        const isPlayingLoop =
          (channel === 'music' && state.activeBgm === cue.id) ||
          (channel === 'ambient' && state.activeAmbient === cue.id);

        const playBtn =
          channel === 'sfx'
            ? `<button type="button" class="dev-mini-btn dev-int-play-btn" data-di-studio-play-sfx="${cue.id}">▶ Probar</button>`
            : `<button type="button" class="dev-mini-btn dev-int-play-btn ${isPlayingLoop ? 'is-playing' : ''}" data-di-studio-toggle-loop="${channel}:${cue.id}">${isPlayingLoop ? '■ Detener' : '▶ Escuchar'}</button>`;

        const sourceBadge = assigned
          ? `<span class="dev-int-chip is-farm">Archivo real</span>`
          : `<span class="dev-int-chip is-tool">Síntesis</span>`;

        return `
          <div class="dev-audio-cue-row ${isPlayingLoop ? 'is-playing' : ''}">
            <div class="dev-audio-cue-play">${playBtn}</div>
            <div class="dev-audio-cue-meta">
              <div class="dev-audio-cue-title-line">
                <strong>${escapeHtml(cue.label)}</strong>
                ${sourceBadge}
              </div>
              <code>${escapeHtml(cue.id)}</code>
              <span class="dev-audio-cue-suggested">Ruta sugerida: <code>public/audio/${escapeHtml(cue.suggestedFile)}</code></span>
            </div>
            <div class="dev-audio-cue-file">
              <select class="dev-int-input" data-di-manifest-track="${cue.id}" aria-label="Archivo para ${escapeHtml(cue.id)}">
                ${renderFileOptions(assigned)}
              </select>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="dev-int-card">
        <div class="dev-int-card-head">
          <h3>${CHANNEL_LABELS[channel]} (${cues.length})</h3>
        </div>
        <div class="dev-audio-cue-list">${rows}</div>
      </div>
    `;
  };

  const creditsText = state.manifest.credits.join('\n');

  return `
    <aside class="dev-int-sidebar dev-audio-sidebar">
      <div class="dev-audio-mixer-box">
        <div class="dev-int-card-head">
          <h3>🎚 Mezclador en vivo</h3>
          <button type="button" class="dev-mini-btn" data-di-audio-stop-all>■ Silenciar</button>
        </div>
        <label class="dev-audio-slider">
          <div><span>Música (BGM)</span><strong data-di-mix-val="music">${Math.round(state.audioSettings.musicVolume * 100)}%</strong></div>
          <input type="range" min="0" max="100" step="5" value="${Math.round(state.audioSettings.musicVolume * 100)}" data-di-mix="music" />
        </label>
        <label class="dev-audio-slider">
          <div><span>Ambiente</span><strong data-di-mix-val="ambient">${Math.round(state.audioSettings.ambientVolume * 100)}%</strong></div>
          <input type="range" min="0" max="100" step="5" value="${Math.round(state.audioSettings.ambientVolume * 100)}" data-di-mix="ambient" />
        </label>
        <label class="dev-audio-slider">
          <div><span>Efectos (SFX)</span><strong data-di-mix-val="sfx">${Math.round(state.audioSettings.sfxVolume * 100)}%</strong></div>
          <input type="range" min="0" max="100" step="5" value="${Math.round(state.audioSettings.sfxVolume * 100)}" data-di-mix="sfx" />
        </label>
      </div>

      <div class="dev-audio-disk-box">
        <div class="dev-int-card-head">
          <h3>📁 Archivos en public/audio/</h3>
          <button type="button" class="dev-mini-btn" data-di-audio-rescan title="Volver a escanear archivos .ogg/.mp3 en frontend/public/audio/">↻ Escanear</button>
        </div>
        <p class="dev-audio-help-text">
          Detectados: <strong>${state.diskFiles.length}</strong> ${state.diskFiles.length === 1 ? 'archivo' : 'archivos'} · Asignados en <code>manifest.json</code>: <strong>${customAssignedCount}</strong>.
        </p>
        <p class="dev-audio-help-text">
          Soltá tus <code>.ogg</code> o <code>.mp3</code> en <code>frontend/public/audio/bgm/</code>, <code>ambient/</code> o <code>sfx/</code>, pulsá <strong>↻ Escanear</strong> y elegilos en cada fila.
        </p>
      </div>

      <div class="dev-audio-credits-box">
        <label class="dev-int-field">
          <span>📜 Créditos de audio (1 línea por crédito)</span>
          <textarea
            class="dev-int-textarea"
            rows="3"
            placeholder="Ej: Made with ElevenMusic"
            data-di-manifest-credits
          >${escapeHtml(creditsText)}</textarea>
        </label>
        <button
          type="button"
          class="dev-hud-btn dev-btn-primary dev-audio-save-btn"
          data-di-save-manifest
          ${state.manifestSaving || !state.manifestDirty ? 'disabled' : ''}
        >
          ${state.manifestSaving ? 'Guardando manifest...' : state.manifestDirty ? '💾 Guardar manifest.json' : '✓ manifest.json sincronizado'}
        </button>
      </div>
    </aside>

    <section class="dev-int-detail">
      <div class="dev-audio-toolbar">
        <input
          type="search"
          class="dev-library-search"
          placeholder="Buscar pista, ambiente o SFX..."
          value="${escapeHtml(state.searchQuery)}"
          data-di-audio-search
        />
        <div class="dev-int-pills">
          <button type="button" class="dev-int-pill ${state.channelFilter === 'all' ? 'is-active' : ''}" data-di-audio-filter="all">Todos (${ALL_CUES.length})</button>
          <button type="button" class="dev-int-pill ${state.channelFilter === 'music' ? 'is-active' : ''}" data-di-audio-filter="music">🎵 Música (${musicCount})</button>
          <button type="button" class="dev-int-pill ${state.channelFilter === 'ambient' ? 'is-active' : ''}" data-di-audio-filter="ambient">🌿 Ambiente (${ambientCount})</button>
          <button type="button" class="dev-int-pill ${state.channelFilter === 'sfx' ? 'is-active' : ''}" data-di-audio-filter="sfx">🔊 SFX (${sfxCount})</button>
        </div>
      </div>

      ${renderSection('music')}
      ${renderSection('ambient')}
      ${renderSection('sfx')}
      ${filtered.length === 0 ? '<div class="dev-int-empty">No hay sonidos coincidentes con la búsqueda.</div>' : ''}
    </section>
  `;
}

export function isValidAudioCueId(id: string): id is AudioCueId {
  return id in AUDIO_CATALOG;
}
