import {
  computeWorldProgressStats,
  formatAreaKm2,
  formatDistanceKm,
  getRoutesForSettlement,
  getRouteTypeMeta,
  parseResourcesInput,
  RELEASE_STATUS_OPTIONS,
  SETTLEMENT_KIND_OPTIONS,
  type SettlementKind,
  type WorldAtlasDocument,
  type WorldReleaseStatus,
} from '../../core/world-atlas';
import type { SavedMapDiskSummary } from './dev-map-repository';
import type { WorldSelection } from './dev-world-canvas';

export interface DevWorldInspectorCallbacks {
  onMutate: (options?: { rerenderSidebar?: boolean }) => void;
  onSelect: (selection: WorldSelection, focus?: boolean) => void;
  onStartReposition: () => void;
  onOpenPlan: (planId: string) => void;
  onDeleteSelected: () => void;
  onApplyRegionStatusToSettlements: (regionId: string, status: WorldReleaseStatus) => void;
  onStartTravelFrom: (settlementId: string) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderResourcesChips(resources: readonly string[]): string {
  if (!resources || resources.length === 0) {
    return '<span class="dev-world-hint">Sin recursos registrados aún.</span>';
  }
  return resources
    .map((item) => `<span class="dev-world-chip">${escapeHtml(item)}</span>`)
    .join('');
}

export function renderWorldInspector(
  host: HTMLElement,
  atlas: WorldAtlasDocument,
  selection: WorldSelection,
  playableMaps: readonly SavedMapDiskSummary[],
  isRepositioning: boolean,
  callbacks: DevWorldInspectorCallbacks
): void {
  if (selection.type === 'world') {
    const stats = computeWorldProgressStats(atlas);
    const landPct = atlas.world.totalAreaKm2
      ? ((atlas.world.landAreaKm2 / atlas.world.totalAreaKm2) * 100).toFixed(1).replace('.', ',')
      : '21,1';

    host.innerHTML = `
      <div class="dev-world-inspector-body">
        <div class="dev-world-inspector-header">
          <span class="dev-launcher-badge">🌍 Mundo Maestro</span>
          <h2>Propiedades del Mundo</h2>
        </div>

        <div class="dev-world-stats-grid">
          <div class="dev-world-stat-card">
            <strong style="color:#fef3c7">${Math.round(atlas.world.widthKm).toLocaleString('es-AR')} × ${Math.round(atlas.world.heightKm).toLocaleString('es-AR')} km</strong>
            <span>Ancho × Alto total</span>
          </div>
          <div class="dev-world-stat-card">
            <strong style="color:#93c5fd">${formatAreaKm2(atlas.world.totalAreaKm2)}</strong>
            <span>Superficie total (mar+tierra)</span>
          </div>
          <div class="dev-world-stat-card">
            <strong style="color:#86efac">${formatAreaKm2(atlas.world.landAreaKm2)}</strong>
            <span>Tierra firme (${landPct}%)</span>
          </div>
          <div class="dev-world-stat-card">
            <strong style="color:#fdba74">${formatDistanceKm(stats.totalRoutesKm)}</strong>
            <span>${stats.totalRoutes} rutas (${stats.routesByType.road_primary}P · ${stats.routesByType.road_secondary}S · ${stats.routesByType.sea_route}M)</span>
          </div>
        </div>

        <div class="dev-world-stats-grid">
          <div class="dev-world-stat-card">
            <strong style="color:#4ade80">${stats.regionsByStatus.disponible}</strong>
            <span>Regiones disponibles</span>
          </div>
          <div class="dev-world-stat-card">
            <strong style="color:#fbbf24">${stats.regionsByStatus.en_desarrollo}</strong>
            <span>En desarrollo</span>
          </div>
          <div class="dev-world-stat-card">
            <strong style="color:#94a3b8">${stats.regionsByStatus.planificada}</strong>
            <span>Planificadas</span>
          </div>
          <div class="dev-world-stat-card">
            <strong>${stats.settlementsWithPlan} / ${stats.totalSettlements}</strong>
            <span>Pueblos con plano</span>
          </div>
        </div>

        <div class="dev-world-field">
          <label for="world-name-input">Nombre del mundo</label>
          <input id="world-name-input" type="text" data-edit-world-name value="${escapeHtml(atlas.world.name)}" maxlength="80" />
        </div>
        <div class="dev-world-field">
          <label for="world-subtitle-input">Subtítulo / Visión</label>
          <input id="world-subtitle-input" type="text" data-edit-world-subtitle value="${escapeHtml(atlas.world.subtitle)}" maxlength="120" />
        </div>
        <div class="dev-world-field">
          <label for="world-history-input">Historia / Lore del Mundo</label>
          <textarea id="world-history-input" rows="4" data-edit-world-history>${escapeHtml(atlas.world.history ?? '')}</textarea>
        </div>
        <div class="dev-world-field">
          <label for="world-notes-input">Notas internas y hoja de ruta</label>
          <textarea id="world-notes-input" rows="3" data-edit-world-notes>${escapeHtml(atlas.world.notes)}</textarea>
        </div>

        <div class="dev-world-meta-box">
          <div><strong>Escala calibrada:</strong> ${atlas.world.distanceScaleKmPerPx} km/px (lienzo base ${atlas.world.graphWidth}×${atlas.world.graphHeight})</div>
          <div><strong>Seed Azgaar:</strong> ${escapeHtml(atlas.world.seed)} (v${escapeHtml(atlas.world.azgaarVersion)})</div>
          <div><strong>Resolución capas:</strong> ${atlas.world.imageWidth}×${atlas.world.imageHeight} px (WebP)</div>
          <div><strong>Renombrados:</strong> ${stats.renamedRegions}/${stats.totalRegions} regiones · ${stats.renamedSettlements}/${stats.totalSettlements} pueblos</div>
        </div>
      </div>
    `;

    host.querySelector<HTMLInputElement>('[data-edit-world-name]')?.addEventListener('input', (e) => {
      atlas.world.name = (e.target as HTMLInputElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLInputElement>('[data-edit-world-subtitle]')?.addEventListener('input', (e) => {
      atlas.world.subtitle = (e.target as HTMLInputElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-world-history]')?.addEventListener('input', (e) => {
      atlas.world.history = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-world-notes]')?.addEventListener('input', (e) => {
      atlas.world.notes = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    return;
  }

  if (selection.type === 'continent') {
    const cont = atlas.continents.find((c) => c.id === selection.id);
    if (!cont) return;
    const continentRegions = atlas.regions.filter((r) => r.continentId === cont.id);

    host.innerHTML = `
      <div class="dev-world-inspector-body">
        <div class="dev-world-inspector-header">
          <span class="dev-launcher-badge">🗺 Continente / Archipiélago</span>
          <h2>${escapeHtml(cont.name)}</h2>
        </div>

        <div class="dev-world-meta-box">
          <div><strong>Superficie (fija):</strong> ${formatAreaKm2(cont.areaKm2)}</div>
          <div><strong>Regiones en esta masa:</strong> ${continentRegions.length}</div>
          <div><strong>Coordenadas:</strong> X ${(cont.x * 100).toFixed(1)}% · Y ${(cont.y * 100).toFixed(1)}%</div>
        </div>

        <div class="dev-world-field">
          <label>Nombre del continente</label>
          <input type="text" data-edit-cont-name value="${escapeHtml(cont.name)}" maxlength="64" />
        </div>
        <div class="dev-world-field">
          <label>Historia / Lore</label>
          <textarea rows="3" data-edit-cont-history placeholder="Origen, leyendas, guerras antiguas...">${escapeHtml(cont.history ?? '')}</textarea>
        </div>
        <div class="dev-world-field">
          <label>Recursos (separados por comas)</label>
          <input type="text" data-edit-cont-resources value="${escapeHtml((cont.resources ?? []).join(', '))}" placeholder="Ej. Madera, Hierro, Pesca, Piedra" />
          <div class="dev-world-chips" data-cont-resources-preview>${renderResourcesChips(cont.resources ?? [])}</div>
        </div>
        <div class="dev-world-field">
          <label>Datos relevantes (clima, peligros, fauna)</label>
          <textarea rows="2" data-edit-cont-relevant>${escapeHtml(cont.relevantData ?? '')}</textarea>
        </div>
        <div class="dev-world-field">
          <label>Notas internas</label>
          <textarea rows="2" data-edit-cont-notes>${escapeHtml(cont.notes)}</textarea>
        </div>
        <div class="dev-world-action-row">
          <button type="button" class="dev-mini-btn ${isRepositioning ? 'dev-btn-primary' : ''}" data-action-reposition>
            ${isRepositioning ? '✦ Haz clic en el mapa...' : '⌖ Mover etiqueta'}
          </button>
          <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-action-delete>Eliminar</button>
        </div>
      </div>
    `;

    host.querySelector<HTMLInputElement>('[data-edit-cont-name]')?.addEventListener('input', (e) => {
      cont.name = (e.target as HTMLInputElement).value;
      const h2 = host.querySelector('h2');
      if (h2) h2.textContent = cont.name;
      callbacks.onMutate({ rerenderSidebar: true });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-cont-history]')?.addEventListener('input', (e) => {
      cont.history = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLInputElement>('[data-edit-cont-resources]')?.addEventListener('input', (e) => {
      cont.resources = parseResourcesInput((e.target as HTMLInputElement).value);
      const preview = host.querySelector('[data-cont-resources-preview]');
      if (preview) preview.innerHTML = renderResourcesChips(cont.resources);
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-cont-relevant]')?.addEventListener('input', (e) => {
      cont.relevantData = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-cont-notes]')?.addEventListener('input', (e) => {
      cont.notes = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLButtonElement>('[data-action-reposition]')?.addEventListener('click', callbacks.onStartReposition);
    host.querySelector<HTMLButtonElement>('[data-action-delete]')?.addEventListener('click', callbacks.onDeleteSelected);
    return;
  }

  if (selection.type === 'region') {
    const region = atlas.regions.find((r) => r.id === selection.id);
    if (!region) return;
    const continent = atlas.continents.find((c) => c.id === region.continentId);
    const regionSettlements = atlas.settlements.filter((s) => s.regionId === region.id);
    const orderedSettlements = [...regionSettlements].sort((a, b) => {
      if (a.planId && !b.planId) return -1;
      if (!a.planId && b.planId) return 1;
      if (a.kind === 'capital' && b.kind !== 'capital') return -1;
      if (a.kind !== 'capital' && b.kind === 'capital') return 1;
      return b.population - a.population;
    });

    host.innerHTML = `
      <div class="dev-world-inspector-body">
        <div class="dev-world-inspector-header">
          <span class="dev-launcher-badge">🚩 Región / Territorio</span>
          <h2>${escapeHtml(region.name)}</h2>
          <p class="dev-world-hint">Nombre Azgaar original: <code>${escapeHtml(region.originalName)}</code></p>
        </div>

        <div class="dev-world-meta-box">
          <div><strong>Superficie (fija):</strong> ${formatAreaKm2(region.areaKm2)}</div>
          <div><strong>Continente:</strong> ${escapeHtml(continent?.name ?? 'Sin asignar')}</div>
          <div><strong>Asentamientos:</strong> ${regionSettlements.length}</div>
        </div>

        <div class="dev-world-field">
          <label>Nombre de la región (Kimawen)</label>
          <input type="text" data-edit-reg-name value="${escapeHtml(region.name)}" maxlength="64" />
        </div>
        <div class="dev-world-field">
          <label>Título / Forma territorial</label>
          <input type="text" data-edit-reg-title value="${escapeHtml(region.title)}" maxlength="80" />
        </div>

        <div class="dev-world-two-col">
          <div class="dev-world-field">
            <label>Estado de lanzamiento</label>
            <select data-edit-reg-status>
              ${RELEASE_STATUS_OPTIONS.map(
                (opt) =>
                  `<option value="${opt.value}" ${opt.value === region.status ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="dev-world-field">
            <label>Fase / Orden</label>
            <input type="number" min="1" max="99" placeholder="Ej. 1" data-edit-reg-order value="${region.releaseOrder ?? ''}" />
          </div>
        </div>

        <div class="dev-world-field">
          <label>Historia / Lore de la región</label>
          <textarea rows="3" data-edit-reg-history placeholder="Historia, facciones, cultura...">${escapeHtml(region.history ?? '')}</textarea>
        </div>
        <div class="dev-world-field">
          <label>Recursos (separados por comas)</label>
          <input type="text" data-edit-reg-resources value="${escapeHtml((region.resources ?? []).join(', '))}" placeholder="Ej. Trigo, Madera, Cobre, Hierbas" />
          <div class="dev-world-chips" data-reg-resources-preview>${renderResourcesChips(region.resources ?? [])}</div>
        </div>
        <div class="dev-world-field">
          <label>Datos relevantes (clima, peligros, comercio)</label>
          <textarea rows="2" data-edit-reg-relevant>${escapeHtml(region.relevantData ?? '')}</textarea>
        </div>
        <div class="dev-world-field">
          <label>Notas de diseño</label>
          <textarea rows="2" data-edit-reg-notes>${escapeHtml(region.notes)}</textarea>
        </div>

        <div class="dev-world-action-row">
          <button type="button" class="dev-mini-btn ${isRepositioning ? 'dev-btn-primary' : ''}" data-action-reposition>
            ${isRepositioning ? '✦ Haz clic en el mapa...' : '⌖ Mover etiqueta'}
          </button>
          <button type="button" class="dev-mini-btn" data-action-sync-status title="Asigna el estado actual de esta región a todos sus pueblos">
            Aplicar estado a ${regionSettlements.length} pueblos
          </button>
        </div>

        <div class="dev-world-section-sep">Asentamientos en esta región (${regionSettlements.length})</div>
        <div class="dev-world-mini-list">
          ${orderedSettlements
            .slice(0, 40)
            .map(
              (s) => `
              <button type="button" class="dev-world-list-item" data-jump-settlement="${escapeHtml(s.id)}">
                <span>${s.planId ? '🏘' : s.kind === 'capital' ? '★' : '•'}</span>
                <span class="dev-world-list-name">${escapeHtml(s.name)}</span>
                <span class="dev-world-list-tag">${escapeHtml(s.kind)}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    host.querySelector<HTMLInputElement>('[data-edit-reg-name]')?.addEventListener('input', (e) => {
      region.name = (e.target as HTMLInputElement).value;
      const h2 = host.querySelector('h2');
      if (h2) h2.textContent = region.name;
      callbacks.onMutate({ rerenderSidebar: true });
    });
    host.querySelector<HTMLInputElement>('[data-edit-reg-title]')?.addEventListener('input', (e) => {
      region.title = (e.target as HTMLInputElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLSelectElement>('[data-edit-reg-status]')?.addEventListener('change', (e) => {
      region.status = (e.target as HTMLSelectElement).value as WorldReleaseStatus;
      callbacks.onMutate({ rerenderSidebar: true });
    });
    host.querySelector<HTMLInputElement>('[data-edit-reg-order]')?.addEventListener('input', (e) => {
      const raw = (e.target as HTMLInputElement).value.trim();
      region.releaseOrder = raw ? Math.max(1, Math.min(99, Number.parseInt(raw, 10) || 1)) : null;
      callbacks.onMutate({ rerenderSidebar: true });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-reg-history]')?.addEventListener('input', (e) => {
      region.history = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLInputElement>('[data-edit-reg-resources]')?.addEventListener('input', (e) => {
      region.resources = parseResourcesInput((e.target as HTMLInputElement).value);
      const preview = host.querySelector('[data-reg-resources-preview]');
      if (preview) preview.innerHTML = renderResourcesChips(region.resources);
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-reg-relevant]')?.addEventListener('input', (e) => {
      region.relevantData = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLTextAreaElement>('[data-edit-reg-notes]')?.addEventListener('input', (e) => {
      region.notes = (e.target as HTMLTextAreaElement).value;
      callbacks.onMutate({ rerenderSidebar: false });
    });
    host.querySelector<HTMLButtonElement>('[data-action-reposition]')?.addEventListener('click', callbacks.onStartReposition);
    host.querySelector<HTMLButtonElement>('[data-action-sync-status]')?.addEventListener('click', () => {
      callbacks.onApplyRegionStatusToSettlements(region.id, region.status);
    });
    host.querySelectorAll<HTMLButtonElement>('[data-jump-settlement]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.jumpSettlement;
        if (id) callbacks.onSelect({ type: 'settlement', id }, true);
      });
    });
    return;
  }

  // Settlement inspector
  const s = atlas.settlements.find((item) => item.id === selection.id);
  if (!s) return;
  const linkedMapId = s.linkedMapIds[0] ?? '';
  const connectedRoutes = getRoutesForSettlement(atlas, s.id);
  const settlementNameById = new Map(atlas.settlements.map((item) => [item.id, item.name]));

  host.innerHTML = `
    <div class="dev-world-inspector-body">
      <div class="dev-world-inspector-header">
        <span class="dev-launcher-badge">🏘 Asentamiento / Localidad</span>
        <h2>${escapeHtml(s.name)}</h2>
        <p class="dev-world-hint">Nombre Azgaar original: <code>${escapeHtml(s.originalName)}</code></p>
      </div>

      <div class="dev-world-meta-box">
        <div><strong>Superficie urbana (fija):</strong> ${formatAreaKm2(s.areaKm2)}</div>
        <div><strong>Rutas conectadas:</strong> ${connectedRoutes.length}</div>
      </div>

      <div class="dev-world-field">
        <label>Nombre del pueblo / ciudad</label>
        <input type="text" data-edit-set-name value="${escapeHtml(s.name)}" maxlength="64" />
      </div>

      <div class="dev-world-two-col">
        <div class="dev-world-field">
          <label>Tipo</label>
          <select data-edit-set-kind>
            ${SETTLEMENT_KIND_OPTIONS.map(
              (opt) =>
                `<option value="${opt.value}" ${opt.value === s.kind ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="dev-world-field">
          <label>Estado</label>
          <select data-edit-set-status>
            ${RELEASE_STATUS_OPTIONS.map(
              (opt) =>
                `<option value="${opt.value}" ${opt.value === s.status ? 'selected' : ''}>${escapeHtml(opt.shortLabel)}</option>`
            ).join('')}
          </select>
        </div>
      </div>

      <div class="dev-world-two-col">
        <div class="dev-world-field">
          <label>Región</label>
          <select data-edit-set-region>
            ${atlas.regions
              .map(
                (r) =>
                  `<option value="${escapeHtml(r.id)}" ${r.id === s.regionId ? 'selected' : ''}>${escapeHtml(r.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="dev-world-field">
          <label>Población aprox.</label>
          <input type="number" min="0" max="999999" data-edit-set-pop value="${s.population}" />
        </div>
      </div>

      <div class="dev-world-flags-row">
        <label class="dev-world-check"><input type="checkbox" data-edit-set-port ${s.hasPort ? 'checked' : ''} /><span>Puerto</span></label>
        <label class="dev-world-check"><input type="checkbox" data-edit-set-walls ${s.hasWalls ? 'checked' : ''} /><span>Murallas</span></label>
        <label class="dev-world-check"><input type="checkbox" data-edit-set-citadel ${s.hasCitadel ? 'checked' : ''} /><span>Ciudadela</span></label>
      </div>

      <div class="dev-world-field">
        <label>Historia / Lore</label>
        <textarea rows="3" data-edit-set-history placeholder="Origen, leyendas, eventos locales...">${escapeHtml(s.history ?? '')}</textarea>
      </div>
      <div class="dev-world-field">
        <label>Recursos (separados por comas)</label>
        <input type="text" data-edit-set-resources value="${escapeHtml((s.resources ?? []).join(', '))}" placeholder="Ej. Trigo, Madera, Pesca, Hierro" />
        <div class="dev-world-chips" data-set-resources-preview>${renderResourcesChips(s.resources ?? [])}</div>
      </div>
      <div class="dev-world-field">
        <label>Datos relevantes (servicios, gremios, peligros)</label>
        <textarea rows="2" data-edit-set-relevant>${escapeHtml(s.relevantData ?? '')}</textarea>
      </div>

      <div class="dev-world-field">
        <label>Plano estructural (Watabou / futuro generador)</label>
        <div class="dev-world-inline-row">
          <select data-edit-set-plan>
            <option value="">— Sin plano asignado —</option>
            ${atlas.settlementPlans
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${p.id === s.planId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
              )
              .join('')}
          </select>
          ${
            s.planId
              ? `<button type="button" class="dev-mini-btn dev-btn-primary" data-action-open-plan="${escapeHtml(s.planId)}">Ver plano</button>`
              : ''
          }
        </div>
      </div>

      <div class="dev-world-field">
        <label>Mapa jugable principal (public/maps/)</label>
        <select data-edit-set-linked-map>
          <option value="">— Sin mapa jugable vinculado —</option>
          ${playableMaps
            .map(
              (m) =>
                `<option value="${escapeHtml(m.id)}" ${m.id === linkedMapId ? 'selected' : ''}>${escapeHtml(m.name)} (${m.width}×${m.height})</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="dev-world-field">
        <label>Notas internas</label>
        <textarea rows="2" data-edit-set-notes>${escapeHtml(s.notes)}</textarea>
      </div>

      <div class="dev-world-section-sep">Rutas y Caminos (${connectedRoutes.length})</div>
      <div class="dev-world-action-row">
        <button type="button" class="dev-mini-btn dev-btn-primary" data-action-travel-from>🧭 Simular viaje desde aquí</button>
      </div>
      <div class="dev-world-mini-list">
        ${
          connectedRoutes.length === 0
            ? '<div class="dev-world-hint">Sin caminos directos registrados (aislado o acceso fuera de ruta).</div>'
            : connectedRoutes
                .slice(0, 12)
                .map((rt) => {
                  const meta = getRouteTypeMeta(rt.routeType);
                  const otherIds = rt.connectedSettlementIds.filter((id) => id !== s.id);
                  const peerNames = otherIds
                    .slice(0, 2)
                    .map((id) => settlementNameById.get(id) ?? id)
                    .join(', ');
                  const moreCount = otherIds.length > 2 ? ` +${otherIds.length - 2}` : '';
                  return `
                    <div class="dev-world-route-row">
                      <span class="dev-world-dot" style="background:${meta.color}"></span>
                      <span class="dev-world-list-name" title="${escapeHtml(peerNames)}">${escapeHtml(meta.shortLabel)}${peerNames ? ` → ${escapeHtml(peerNames)}${moreCount}` : ''}</span>
                      <span class="dev-world-list-tag">${formatDistanceKm(rt.lengthKm)}</span>
                    </div>
                  `;
                })
                .join('')
        }
      </div>

      <div class="dev-world-action-row">
        <button type="button" class="dev-mini-btn ${isRepositioning ? 'dev-btn-primary' : ''}" data-action-reposition>
          ${isRepositioning ? '✦ Haz clic en el mapa...' : '⌖ Mover en mapa'}
        </button>
        <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-action-delete>Eliminar</button>
      </div>
    </div>
  `;

  host.querySelector<HTMLInputElement>('[data-edit-set-name]')?.addEventListener('input', (e) => {
    s.name = (e.target as HTMLInputElement).value;
    const h2 = host.querySelector('h2');
    if (h2) h2.textContent = s.name;
    callbacks.onMutate({ rerenderSidebar: true });
  });
  host.querySelector<HTMLSelectElement>('[data-edit-set-kind]')?.addEventListener('change', (e) => {
    s.kind = (e.target as HTMLSelectElement).value as SettlementKind;
    callbacks.onMutate({ rerenderSidebar: true });
  });
  host.querySelector<HTMLSelectElement>('[data-edit-set-status]')?.addEventListener('change', (e) => {
    s.status = (e.target as HTMLSelectElement).value as WorldReleaseStatus;
    callbacks.onMutate({ rerenderSidebar: true });
  });
  host.querySelector<HTMLSelectElement>('[data-edit-set-region]')?.addEventListener('change', (e) => {
    s.regionId = (e.target as HTMLSelectElement).value;
    callbacks.onMutate({ rerenderSidebar: true });
  });
  host.querySelector<HTMLInputElement>('[data-edit-set-pop]')?.addEventListener('input', (e) => {
    s.population = Math.max(0, Number.parseInt((e.target as HTMLInputElement).value, 10) || 0);
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLInputElement>('[data-edit-set-port]')?.addEventListener('change', (e) => {
    s.hasPort = (e.target as HTMLInputElement).checked;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLInputElement>('[data-edit-set-walls]')?.addEventListener('change', (e) => {
    s.hasWalls = (e.target as HTMLInputElement).checked;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLInputElement>('[data-edit-set-citadel]')?.addEventListener('change', (e) => {
    s.hasCitadel = (e.target as HTMLInputElement).checked;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLTextAreaElement>('[data-edit-set-history]')?.addEventListener('input', (e) => {
    s.history = (e.target as HTMLTextAreaElement).value;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLInputElement>('[data-edit-set-resources]')?.addEventListener('input', (e) => {
    s.resources = parseResourcesInput((e.target as HTMLInputElement).value);
    const preview = host.querySelector('[data-set-resources-preview]');
    if (preview) preview.innerHTML = renderResourcesChips(s.resources);
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLTextAreaElement>('[data-edit-set-relevant]')?.addEventListener('input', (e) => {
    s.relevantData = (e.target as HTMLTextAreaElement).value;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLSelectElement>('[data-edit-set-plan]')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value;
    s.planId = val || null;
    callbacks.onMutate({ rerenderSidebar: true });
    renderWorldInspector(host, atlas, selection, playableMaps, isRepositioning, callbacks);
  });
  host.querySelector<HTMLButtonElement>('[data-action-open-plan]')?.addEventListener('click', (e) => {
    const planId = (e.currentTarget as HTMLButtonElement).dataset.actionOpenPlan;
    if (planId) callbacks.onOpenPlan(planId);
  });
  host.querySelector<HTMLSelectElement>('[data-edit-set-linked-map]')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value;
    s.linkedMapIds = val ? [val] : [];
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLTextAreaElement>('[data-edit-set-notes]')?.addEventListener('input', (e) => {
    s.notes = (e.target as HTMLTextAreaElement).value;
    callbacks.onMutate({ rerenderSidebar: false });
  });
  host.querySelector<HTMLButtonElement>('[data-action-travel-from]')?.addEventListener('click', () => {
    callbacks.onStartTravelFrom(s.id);
  });
  host.querySelector<HTMLButtonElement>('[data-action-reposition]')?.addEventListener('click', callbacks.onStartReposition);
  host.querySelector<HTMLButtonElement>('[data-action-delete]')?.addEventListener('click', callbacks.onDeleteSelected);
}
