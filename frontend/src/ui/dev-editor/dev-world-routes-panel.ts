import {
  computeWorldProgressStats,
  formatDistanceKm,
  type TravelQuote,
  type WorldAtlasDocument,
} from '../../core/world-atlas';

export interface DevRoutesPanelState {
  fromId: string;
  toId: string;
  allowSea: boolean;
  quote: TravelQuote | null;
  loading: boolean;
}

export interface DevRoutesPanelCallbacks {
  onChangeFrom: (id: string) => void;
  onChangeTo: (id: string) => void;
  onToggleSea: (allowSea: boolean) => void;
  onCalculate: () => void;
  onFocusSettlement: (id: string) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDevRoutesPanel(
  host: HTMLElement,
  atlas: WorldAtlasDocument,
  state: DevRoutesPanelState,
  callbacks: DevRoutesPanelCallbacks
): void {
  const stats = computeWorldProgressStats(atlas);
  const sortedSettlements = [...atlas.settlements].sort((a, b) => {
    if (a.planId && !b.planId) return -1;
    if (!a.planId && b.planId) return 1;
    return a.name.localeCompare(b.name);
  });
  const nameById = new Map(atlas.settlements.map((s) => [s.id, s.name]));

  const renderOptions = (selectedId: string) =>
    sortedSettlements
      .map(
        (s) =>
          `<option value="${escapeHtml(s.id)}" ${s.id === selectedId ? 'selected' : ''}>${escapeHtml(s.name)} (${s.kind})</option>`
      )
      .join('');

  let quoteHtml = '<div class="dev-world-hint">Elige origen y destino para simular distancia en km y tarifa base de viaje.</div>';
  if (state.loading) {
    quoteHtml = '<div class="dev-world-hint">Calculando ruta óptima...</div>';
  } else if (state.quote) {
    if (!state.quote.reachable) {
      quoteHtml =
        '<div class="dev-world-meta-box"><strong>Sin ruta directa disponible</strong><span>No se encontró camino conectado con las opciones actuales. Prueba habilitando rutas marítimas.</span></div>';
    } else {
      const q = state.quote;
      quoteHtml = `
        <div class="dev-world-meta-box">
          <div><strong>Distancia total:</strong> ${formatDistanceKm(q.totalDistanceKm)}</div>
          <div><strong>Tarifa estimada:</strong> ~${q.estimatedCostGold.toLocaleString('es-AR')} oro</div>
          <div><strong>Principal:</strong> ${formatDistanceKm(q.distanceByType.road_primary)} · <strong>Secundario:</strong> ${formatDistanceKm(q.distanceByType.road_secondary)}</div>
          <div><strong>Marítima:</strong> ${formatDistanceKm(q.distanceByType.sea_route)}</div>
        </div>
        <div class="dev-world-section-sep">Paradas (${q.visitedSettlementIds.length})</div>
        <div class="dev-world-mini-list">
          ${q.visitedSettlementIds
            .map(
              (sid, idx) => `
              <button type="button" class="dev-world-list-item" data-route-stop="${escapeHtml(sid)}">
                <span class="dev-world-list-tag">${idx + 1}</span>
                <span class="dev-world-list-name">${escapeHtml(nameById.get(sid) ?? sid)}</span>
              </button>
            `
            )
            .join('')}
        </div>
      `;
    }
  }

  host.innerHTML = `
    <div class="dev-world-routes-panel">
      <div class="dev-world-meta-box">
        <div><strong>Red vial y marítima:</strong> ${stats.totalRoutes} rutas (${formatDistanceKm(stats.totalRoutesKm)})</div>
        <div>🟠 ${stats.routesByType.road_primary} principales · 🟡 ${stats.routesByType.road_secondary} secundarias · 🔵 ${stats.routesByType.sea_route} marítimas</div>
      </div>

      <div class="dev-world-field">
        <label>Origen</label>
        <select data-travel-from>${renderOptions(state.fromId)}</select>
      </div>
      <div class="dev-world-field">
        <label>Destino</label>
        <select data-travel-to>${renderOptions(state.toId)}</select>
      </div>
      <label class="dev-world-check">
        <input type="checkbox" data-travel-sea ${state.allowSea ? 'checked' : ''} />
        <span>Permitir rutas marítimas</span>
      </label>
      <button type="button" class="dev-mini-btn dev-btn-primary" data-travel-calc>🧭 Calcular ruta en km</button>

      ${quoteHtml}
    </div>
  `;

  host.querySelector<HTMLSelectElement>('[data-travel-from]')?.addEventListener('change', (e) => {
    callbacks.onChangeFrom((e.target as HTMLSelectElement).value);
  });
  host.querySelector<HTMLSelectElement>('[data-travel-to]')?.addEventListener('change', (e) => {
    callbacks.onChangeTo((e.target as HTMLSelectElement).value);
  });
  host.querySelector<HTMLInputElement>('[data-travel-sea]')?.addEventListener('change', (e) => {
    callbacks.onToggleSea((e.target as HTMLInputElement).checked);
  });
  host.querySelector<HTMLButtonElement>('[data-travel-calc]')?.addEventListener('click', () => {
    callbacks.onCalculate();
  });
  host.querySelectorAll<HTMLButtonElement>('[data-route-stop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.routeStop;
      if (id) callbacks.onFocusSettlement(id);
    });
  });
}
