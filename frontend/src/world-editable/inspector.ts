import { computePolygonArea } from './geometry';
import {
  EVENT_CATEGORY_META,
  RELEASE_STATUS_META,
  ROUTE_TYPE_META,
  STAMP_CATALOG,
} from './palette';
import type {
  ComputedWorldMetrics,
  EditableWorldDocument,
  EventCategory,
  ReleaseStatus,
  RouteType,
  SettlementKind,
  WorldSelection,
} from './types';

function esc(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('es-AR');
}

export function renderInspectorHtml(
  doc: EditableWorldDocument,
  metrics: ComputedWorldMetrics,
  selection: WorldSelection
): string {
  const km2PerPx2 = (doc.world.distanceScaleKmPerPx || 4) ** 2;

  if (selection.type === 'world') {
    return `
      <div class="insp-badge">🌍 Mundo Maestro Editable</div>
      <h2 class="insp-title">Propiedades del Mundo</h2>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-val">${fmtNum(metrics.widthKm)} × ${fmtNum(metrics.heightKm)} km</div>
          <div class="kpi-sub">Ancho × Alto total</div>
        </div>
        <div class="kpi-card kpi-blue">
          <div class="kpi-val">${fmtNum(metrics.totalAreaKm2)} km²</div>
          <div class="kpi-sub">Superficie total (mar+tierra)</div>
        </div>
        <div class="kpi-card kpi-green">
          <div class="kpi-val">${fmtNum(metrics.landAreaKm2)} km²</div>
          <div class="kpi-sub">Tierra firme (${metrics.landPercent}%) · en vivo</div>
        </div>
        <div class="kpi-card kpi-amber">
          <div class="kpi-val">${fmtNum(metrics.totalRoutesKm)} km</div>
          <div class="kpi-sub">${metrics.totalRoutesCount} rutas (${metrics.primaryRoutesCount}P · ${metrics.secondaryRoutesCount}S · ${metrics.seaRoutesCount}M)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${metrics.islandsCount} / ${metrics.lakesCount}</div>
          <div class="kpi-sub">Islas·Cont. / Lagos (${fmtNum(metrics.totalCoastlineNodes)} nodos)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${metrics.regionsAvailable} / ${metrics.regionsInDev} / ${metrics.regionsPlanned}</div>
          <div class="kpi-sub">Regiones (Disp / Curso / Plan)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${metrics.settlementsCount} · ${metrics.stampsCount}</div>
          <div class="kpi-sub">Pueblos · Sellos físicos</div>
        </div>
        <div class="kpi-card kpi-red">
          <div class="kpi-val">${metrics.activeEventsCount} / ${metrics.activeBlockedZonesCount}</div>
          <div class="kpi-sub">Eventos activos / Bloqueos</div>
        </div>
      </div>

      <label class="insp-field">
        <span>Nombre del mundo</span>
        <input type="text" data-bind="world.name" value="${esc(doc.world.name)}" />
      </label>
      <label class="insp-field">
        <span>Subtítulo / Visión</span>
        <input type="text" data-bind="world.subtitle" value="${esc(doc.world.subtitle)}" />
      </label>
      <label class="insp-field">
        <span>Historia / Lore del Mundo</span>
        <textarea rows="4" data-bind="world.history">${esc(doc.world.history)}</textarea>
      </label>
      <label class="insp-field">
        <span>Notas internas y hoja de ruta</span>
        <textarea rows="4" data-bind="world.notes">${esc(doc.world.notes)}</textarea>
      </label>
      <p class="insp-hint">
        Escala calibrada: ${doc.world.distanceScaleKmPerPx} km/px (lienzo base ${doc.world.graphWidth}×${doc.world.graphHeight}).
        Al mover nodos de costa o crear islas/lagos, la tierra firme y los porcentajes se recalculan automáticamente.
      </p>
    `;
  }

  if (selection.type === 'coastline') {
    const coast = doc.coastlines.find((c) => c.id === selection.id);
    if (!coast) return renderInspectorHtml(doc, metrics, { type: 'world' });
    const areaKm2 = Math.round(computePolygonArea(coast.points) * km2PerPx2);
    const pct = metrics.totalAreaKm2 > 0 ? ((areaKm2 / metrics.totalAreaKm2) * 100).toFixed(2) : '0';
    return `
      <div class="insp-badge">${coast.kind === 'lake' ? '💧 Lago Vectorial' : '🏝️ Masa de Tierra'}</div>
      <h2 class="insp-title">${esc(coast.name)}</h2>
      <div class="kpi-grid">
        <div class="kpi-card kpi-green">
          <div class="kpi-val">${fmtNum(areaKm2)} km²</div>
          <div class="kpi-sub">${pct}% del mundo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${coast.points.length}</div>
          <div class="kpi-sub">Nodos de costa</div>
        </div>
      </div>
      <label class="insp-field">
        <span>Nombre</span>
        <input type="text" data-bind="coastline.name" value="${esc(coast.name)}" />
      </label>
      <label class="insp-field">
        <span>Tipo de polígono</span>
        <select data-bind="coastline.kind">
          <option value="land" ${coast.kind === 'land' ? 'selected' : ''}>Tierra / Continente / Isla</option>
          <option value="lake" ${coast.kind === 'lake' ? 'selected' : ''}>Lago interior (agua)</option>
        </select>
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-secondary" data-action="focus-coast-nodes">✏️ Editar nodos</button>
        <button type="button" class="btn-secondary" data-action="subdivide-coast">+ Más detalle</button>
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar</button>
      </div>
      <p class="insp-hint">
        Con la herramienta <b>Nodos de Costa (N)</b> podés arrastrar cualquier punta, hacer clic en un borde verde <b>+</b> para insertar un nodo o clic derecho sobre un nodo para borrarlo.
      </p>
    `;
  }

  if (selection.type === 'region') {
    const reg = doc.regions.find((r) => r.id === selection.id);
    if (!reg) return renderInspectorHtml(doc, metrics, { type: 'world' });
    const settlementsInReg = doc.settlements.filter((s) => s.regionId === reg.id);
    return `
      <div class="insp-badge">⚑ Región Política</div>
      <h2 class="insp-title">${esc(reg.name)}</h2>
      <div class="kpi-grid">
        <div class="kpi-card kpi-blue">
          <div class="kpi-val">${fmtNum(reg.areaKm2)} km²</div>
          <div class="kpi-sub">Superficie registrada</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${settlementsInReg.length}</div>
          <div class="kpi-sub">Asentamientos</div>
        </div>
      </div>
      <label class="insp-field">
        <span>Nombre de la región</span>
        <input type="text" data-bind="region.name" value="${esc(reg.name)}" />
      </label>
      <label class="insp-field">
        <span>Título / Gobierno</span>
        <input type="text" data-bind="region.title" value="${esc(reg.title)}" />
      </label>
      <div class="insp-row">
        <label class="insp-field">
          <span>Estado de lanzamiento</span>
          <select data-bind="region.status">
            ${(['disponible', 'en_desarrollo', 'planificada'] as ReleaseStatus[])
              .map(
                (st) =>
                  `<option value="${st}" ${reg.status === st ? 'selected' : ''}>${RELEASE_STATUS_META[st].label}</option>`
              )
              .join('')}
          </select>
        </label>
        <label class="insp-field insp-field-color">
          <span>Color</span>
          <input type="color" data-bind="region.color" value="${esc(reg.color || '#66c2a5')}" />
        </label>
      </div>
      <label class="insp-field">
        <span>Historia / Lore</span>
        <textarea rows="4" data-bind="region.history">${esc(reg.history)}</textarea>
      </label>
      <label class="insp-field">
        <span>Notas</span>
        <textarea rows="3" data-bind="region.notes">${esc(reg.notes)}</textarea>
      </label>
    `;
  }

  if (selection.type === 'settlement') {
    const s = doc.settlements.find((item) => item.id === selection.id);
    if (!s) return renderInspectorHtml(doc, metrics, { type: 'world' });
    const reg = doc.regions.find((r) => r.id === s.regionId);
    return `
      <div class="insp-badge">🏰 Asentamiento</div>
      <h2 class="insp-title">${esc(s.name)}</h2>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-val">${fmtNum(s.population)}</div>
          <div class="kpi-sub">Población</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${esc(reg?.name ?? 'Sin región')}</div>
          <div class="kpi-sub">Región</div>
        </div>
      </div>
      <label class="insp-field">
        <span>Nombre del asentamiento</span>
        <input type="text" data-bind="settlement.name" value="${esc(s.name)}" />
      </label>
      <div class="insp-row">
        <label class="insp-field">
          <span>Categoría</span>
          <select data-bind="settlement.kind">
            ${(['capital', 'ciudad', 'pueblo', 'aldea'] as SettlementKind[])
              .map((k) => `<option value="${k}" ${s.kind === k ? 'selected' : ''}>${k.toUpperCase()}</option>`)
              .join('')}
          </select>
        </label>
        <label class="insp-field">
          <span>Estado</span>
          <select data-bind="settlement.status">
            ${(['disponible', 'en_desarrollo', 'planificada'] as ReleaseStatus[])
              .map(
                (st) =>
                  `<option value="${st}" ${s.status === st ? 'selected' : ''}>${RELEASE_STATUS_META[st].label}</option>`
              )
              .join('')}
          </select>
        </label>
      </div>
      <label class="insp-field">
        <span>Población</span>
        <input type="number" min="0" step="50" data-bind="settlement.population" value="${s.population}" />
      </label>
      <label class="insp-field">
        <span>Historia</span>
        <textarea rows="3" data-bind="settlement.history">${esc(s.history)}</textarea>
      </label>
      <label class="insp-field">
        <span>Notas</span>
        <textarea rows="3" data-bind="settlement.notes">${esc(s.notes)}</textarea>
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar asentamiento</button>
      </div>
    `;
  }

  if (selection.type === 'stamp') {
    const st = doc.stamps.find((item) => item.id === selection.id);
    if (!st) return renderInspectorHtml(doc, metrics, { type: 'world' });
    return `
      <div class="insp-badge">⛰️ Sello Físico</div>
      <h2 class="insp-title">${esc(st.label || st.kind)}</h2>
      <label class="insp-field">
        <span>Etiqueta opcional (visible con zoom)</span>
        <input type="text" data-bind="stamp.label" placeholder="Ej. Cueva del Eco, Monte Nevado..." value="${esc(st.label)}" />
      </label>
      <label class="insp-field">
        <span>Tipo de sello</span>
        <select data-bind="stamp.kind">
          ${STAMP_CATALOG.map(
            (m) => `<option value="${m.kind}" ${st.kind === m.kind ? 'selected' : ''}>${m.label}</option>`
          ).join('')}
        </select>
      </label>
      <label class="insp-field">
        <span>Escala: ${Math.round(st.scale * 100)}%</span>
        <input type="range" min="0.4" max="2.6" step="0.05" data-bind="stamp.scale" value="${st.scale}" />
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar sello</button>
      </div>
    `;
  }

  if (selection.type === 'route') {
    const rt = doc.routes.find((r) => r.id === selection.id);
    if (!rt) return renderInspectorHtml(doc, metrics, { type: 'world' });
    return `
      <div class="insp-badge">🛤️ Camino / Ruta</div>
      <h2 class="insp-title">${esc(rt.name)}</h2>
      <div class="kpi-grid">
        <div class="kpi-card kpi-amber">
          <div class="kpi-val">${fmtNum(rt.lengthKm)} km</div>
          <div class="kpi-sub">Distancia total</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${rt.points.length}</div>
          <div class="kpi-sub">Puntos de trazado</div>
        </div>
      </div>
      <label class="insp-field">
        <span>Nombre de la ruta</span>
        <input type="text" data-bind="route.name" value="${esc(rt.name)}" />
      </label>
      <label class="insp-field">
        <span>Tipo de ruta</span>
        <select data-bind="route.routeType">
          ${(['road_primary', 'road_secondary', 'sea_route'] as RouteType[])
            .map(
              (t) =>
                `<option value="${t}" ${rt.routeType === t ? 'selected' : ''}>${ROUTE_TYPE_META[t].label}</option>`
            )
            .join('')}
        </select>
      </label>
      <label class="insp-check">
        <input type="checkbox" data-bind="route.blocked" ${rt.blocked ? 'checked' : ''} />
        <span>Ruta cortada / bloqueada (se marca en rojo)</span>
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar ruta</button>
      </div>
    `;
  }

  if (selection.type === 'blocked') {
    const z = doc.blockedZones.find((item) => item.id === selection.id);
    if (!z) return renderInspectorHtml(doc, metrics, { type: 'world' });
    const areaKm2 = Math.round(computePolygonArea(z.points) * km2PerPx2);
    return `
      <div class="insp-badge">🔒 Área Bloqueada</div>
      <h2 class="insp-title">${esc(z.name)}</h2>
      <div class="kpi-grid">
        <div class="kpi-card kpi-red">
          <div class="kpi-val">${fmtNum(areaKm2)} km²</div>
          <div class="kpi-sub">Superficie bloqueada</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-val">${z.active ? 'ACTIVA' : 'INACTIVA'}</div>
          <div class="kpi-sub">Estado del bloqueo</div>
        </div>
      </div>
      <label class="insp-field">
        <span>Nombre de la zona bloqueada</span>
        <input type="text" data-bind="blocked.name" value="${esc(z.name)}" />
      </label>
      <label class="insp-field">
        <span>Motivo / Condición de desbloqueo</span>
        <textarea rows="3" data-bind="blocked.reason">${esc(z.reason)}</textarea>
      </label>
      <label class="insp-check">
        <input type="checkbox" data-bind="blocked.active" ${z.active ? 'checked' : ''} />
        <span>Bloqueo activo</span>
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar bloqueo</button>
      </div>
    `;
  }

  if (selection.type === 'event') {
    const ev = doc.events.find((item) => item.id === selection.id);
    if (!ev) return renderInspectorHtml(doc, metrics, { type: 'world' });
    const kmPerPx = doc.world.distanceScaleKmPerPx || 4;
    return `
      <div class="insp-badge">★ Evento del Mundo</div>
      <h2 class="insp-title">${esc(ev.name)}</h2>
      <label class="insp-field">
        <span>Nombre del evento</span>
        <input type="text" data-bind="event.name" value="${esc(ev.name)}" />
      </label>
      <label class="insp-field">
        <span>Categoría</span>
        <select data-bind="event.category">
          ${(Object.keys(EVENT_CATEGORY_META) as EventCategory[])
            .map(
              (c) =>
                `<option value="${c}" ${ev.category === c ? 'selected' : ''}>${EVENT_CATEGORY_META[c].badge} ${EVENT_CATEGORY_META[c].label}</option>`
            )
            .join('')}
        </select>
      </label>
      <label class="insp-field">
        <span>Radio de influencia: ${Math.round(ev.radius * kmPerPx)} km</span>
        <input type="range" min="0" max="90" step="2" data-bind="event.radius" value="${ev.radius}" />
      </label>
      <label class="insp-check">
        <input type="checkbox" data-bind="event.active" ${ev.active ? 'checked' : ''} />
        <span>Evento activo en el mapa</span>
      </label>
      <label class="insp-field">
        <span>Descripción / Detalles</span>
        <textarea rows="4" data-bind="event.description">${esc(ev.description)}</textarea>
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar evento</button>
      </div>
    `;
  }

  if (selection.type === 'continent') {
    const cont = doc.continents.find((c) => c.id === selection.id);
    if (!cont) return renderInspectorHtml(doc, metrics, { type: 'world' });
    return `
      <div class="insp-badge">🗺️ Continente</div>
      <h2 class="insp-title">${esc(cont.name)}</h2>
      <label class="insp-field">
        <span>Nombre</span>
        <input type="text" data-bind="continent.name" value="${esc(cont.name)}" />
      </label>
      <label class="insp-field">
        <span>Historia</span>
        <textarea rows="4" data-bind="continent.history">${esc(cont.history)}</textarea>
      </label>
      <label class="insp-field">
        <span>Notas</span>
        <textarea rows="3" data-bind="continent.notes">${esc(cont.notes)}</textarea>
      </label>
    `;
  }

  if (selection.type === 'river') {
    const rv = doc.rivers.find((r) => r.id === selection.id);
    if (!rv) return renderInspectorHtml(doc, metrics, { type: 'world' });
    return `
      <div class="insp-badge">🌊 Río</div>
      <h2 class="insp-title">${esc(rv.name)}</h2>
      <label class="insp-field">
        <span>Nombre del río</span>
        <input type="text" data-bind="river.name" value="${esc(rv.name)}" />
      </label>
      <label class="insp-field">
        <span>Ancho: ${rv.width.toFixed(1)}</span>
        <input type="range" min="0.6" max="5" step="0.2" data-bind="river.width" value="${rv.width}" />
      </label>
      <div class="insp-actions">
        <button type="button" class="btn-danger" data-action="delete-selected">🗑️ Eliminar río</button>
      </div>
    `;
  }

  return renderInspectorHtml(doc, metrics, { type: 'world' });
}
