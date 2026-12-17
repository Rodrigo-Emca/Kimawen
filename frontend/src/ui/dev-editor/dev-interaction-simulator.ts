import { getAssetById, type AssetDefinition } from '../../assets/library';
import { getDefaultPlayableCharacter } from '../../core/characters';
import {
  advanceFarmPlot,
  computeHitsToHarvest,
  createPlantedFarmPlot,
  formatDurationShort,
  formatRarityStars,
  harvestFarmPlot,
  inspectFarmPlot,
  rollObjectDrops,
  waterFarmPlot,
  type FarmPlotRuntimeState,
  type GameplayConfigDocument,
  type GameplayItemDefinition,
  type ObjectInteractivityConfig,
} from '../../core/gameplay';

export interface DevInteractionSimulatorOptions {
  host: HTMLElement;
  asset: AssetDefinition;
  config: ObjectInteractivityConfig;
  draft: GameplayConfigDocument;
}

type SimHarvestPhase = 'adult' | 'stump' | 'sapling' | 'gone';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Simulador interactivo «InPlay» embebido dentro del Editor de Interactividad (`#dev-interactions`):
 * permite probar en tiempo real un personaje interactuando con el objeto en edición
 * (tala golpe a golpe con PS/velocidad real, drops, rebrote tocón → brote → adulto,
 * o ciclo completo de cultivo en parcela) sin salir del editor.
 */
export class DevInteractionSimulator {
  private readonly host: HTMLElement;
  private readonly asset: AssetDefinition;
  private readonly config: ObjectInteractivityConfig;
  private readonly draft: GameplayConfigDocument;
  private readonly character = getDefaultPlayableCharacter();

  private selectedToolId: string = '';
  private selectedSeedId: string = '';

  // Estado simulación de tala / recolección
  private currentHp: number;
  private hitsDone = 0;
  private elapsedSec = 0;
  private phase: SimHarvestPhase = 'adult';
  private isPlaying = false;
  private hitTimerId: number | undefined;
  private swingResetTimerId: number | undefined;
  private isSwinging = false;
  private lastFloatText: string | null = null;
  private lastLog: string = 'Pulsá ▶ Play para probar la interacción en vivo.';
  private lootSummary: string | null = null;

  // Estado simulación de granja
  private farmPlot: FarmPlotRuntimeState | null = null;
  private simNowMs = Date.now();
  private farmSpeedMultiplier: 1 | 5 | 10 = 5;
  private farmTickId: number | undefined;
  private disposed = false;

  constructor(options: DevInteractionSimulatorOptions) {
    this.host = options.host;
    this.asset = options.asset;
    this.config = options.config;
    this.draft = options.draft;
    this.currentHp = Math.max(1, Math.round(this.config.maxHp || 50));

    const tools = this.getCompatibleTools();
    this.selectedToolId = tools[0]?.id ?? '__bare__';

    const seeds = this.draft.items.filter((i) => i.category === 'seed' && Boolean(i.cropProfile));
    this.selectedSeedId = seeds[0]?.id ?? '';

    this.render();
  }

  public dispose(): void {
    this.disposed = true;
    this.stopTimers();
    this.host.innerHTML = '';
  }

  private stopTimers(): void {
    if (this.hitTimerId !== undefined) {
      window.clearTimeout(this.hitTimerId);
      this.hitTimerId = undefined;
    }
    if (this.swingResetTimerId !== undefined) {
      window.clearTimeout(this.swingResetTimerId);
      this.swingResetTimerId = undefined;
    }
    if (this.farmTickId !== undefined) {
      window.clearInterval(this.farmTickId);
      this.farmTickId = undefined;
    }
    this.isPlaying = false;
    this.isSwinging = false;
  }

  private getCompatibleTools(): GameplayItemDefinition[] {
    return this.draft.items.filter((item) => {
      if (item.category !== 'tool' || !item.toolStats || item.toolStats.attackDamage <= 0) {
        return false;
      }
      if (this.config.requiredToolKind === 'any' || this.config.requiredToolKind === 'none') {
        return true;
      }
      return item.toolStats.toolKind === this.config.requiredToolKind;
    });
  }

  private resolveSelectedTool(): {
    name: string;
    icon: string;
    damage: number;
    hitsPerSecond: number;
    canHit: boolean;
  } {
    const found = this.draft.items.find((i) => i.id === this.selectedToolId && i.toolStats);
    if (found?.toolStats && found.toolStats.attackDamage > 0) {
      return {
        name: found.name,
        icon: found.icon,
        damage: found.toolStats.attackDamage,
        hitsPerSecond: found.toolStats.hitsPerSecond,
        canHit: true,
      };
    }
    if (this.config.requiredToolKind === 'none' || this.config.bareHandDamage > 0) {
      return {
        name: 'A mano',
        icon: '✋',
        damage: Math.max(1, this.config.bareHandDamage || 10),
        hitsPerSecond: 1.2,
        canHit: true,
      };
    }
    return {
      name: 'Sin herramienta compatible',
      icon: '⚠',
      damage: 0,
      hitsPerSecond: 1,
      canHit: false,
    };
  }

  private resetSimulation(): void {
    this.stopTimers();
    this.currentHp = Math.max(1, Math.round(this.config.maxHp || 50));
    this.hitsDone = 0;
    this.elapsedSec = 0;
    this.phase = 'adult';
    this.lastFloatText = null;
    this.lootSummary = null;
    this.farmPlot = null;
    this.simNowMs = Date.now();
    this.lastLog = 'Simulador reiniciado. Pulsá ▶ Play para probar.';
    this.render();
  }

  private startHarvestPlay(): void {
    if (this.phase !== 'adult') {
      this.resetSimulation();
    }
    const tool = this.resolveSelectedTool();
    if (!tool.canHit) {
      this.lastLog = '⚠ Necesitás una herramienta compatible para probar este objeto.';
      this.render();
      return;
    }

    this.stopTimers();
    this.isPlaying = true;
    this.lastLog = `${tool.icon} ${this.config.actionLabel || 'Talando'} con ${tool.name}...`;
    this.executeSimHit();
  }

  private executeSimHit(): void {
    if (this.disposed || !this.isPlaying) return;
    const tool = this.resolveSelectedTool();
    if (!tool.canHit) {
      this.stopTimers();
      this.render();
      return;
    }

    const maxHp = Math.max(1, Math.round(this.config.maxHp || 50));
    this.hitsDone += 1;
    this.currentHp = Math.max(0, this.currentHp - tool.damage);
    this.elapsedSec = Math.round((this.hitsDone / Math.max(0.1, tool.hitsPerSecond)) * 10) / 10;
    this.isSwinging = true;
    this.lastFloatText = `-${tool.damage} PS`;

    if (this.currentHp <= 0) {
      this.isPlaying = false;
      const drops = rollObjectDrops(this.config.drops);
      this.lootSummary =
        drops.length > 0
          ? drops.map((d) => `+${d.qty} ${d.itemIcon} ${d.itemName}`).join(' · ')
          : 'Sin recompensas configuradas';

      const leavesStump =
        Boolean(this.config.regrowth?.enabled) || this.config.leaveAssetId === 'res-stump';
      this.phase = leavesStump ? 'stump' : this.config.leaveAssetId ? 'stump' : 'gone';
      this.lastLog = `✓ Completado en ${this.hitsDone} golpes (${this.elapsedSec} s) · Botín: ${this.lootSummary}`;
    } else {
      const totalHits = computeHitsToHarvest(maxHp, tool.damage) ?? this.hitsDone;
      this.lastLog = `${tool.icon} Golpe ${this.hitsDone}/${totalHits} · Restan ${this.currentHp}/${maxHp} PS`;
      const intervalMs = Math.max(160, Math.round(1000 / Math.max(0.1, tool.hitsPerSecond)));
      this.hitTimerId = window.setTimeout(() => {
        this.executeSimHit();
      }, intervalMs);
    }

    this.render();

    if (this.swingResetTimerId !== undefined) {
      window.clearTimeout(this.swingResetTimerId);
    }
    this.swingResetTimerId = window.setTimeout(() => {
      if (this.disposed) return;
      this.isSwinging = false;
      const stageEl = this.host.querySelector('.dev-sim-stage');
      stageEl?.classList.remove('is-hitting');
    }, 210);
  }

  private simulateRegrowthStep(target: 'sapling' | 'adult'): void {
    this.stopTimers();
    if (target === 'sapling') {
      this.phase = 'sapling';
      this.lastFloatText = '🌱 Brote';
      this.lastLog =
        '🌱 Etapa Brote · Al hacer clic in-game dice: «Este árbol aún está creciendo. Dale tiempo.»';
    } else {
      this.phase = 'adult';
      this.currentHp = Math.max(1, Math.round(this.config.maxHp || 50));
      this.hitsDone = 0;
      this.elapsedSec = 0;
      this.lastFloatText = '🌲 Adulto';
      this.lastLog = '🌲 El árbol volvió a crecer por completo y está listo para talar nuevamente.';
    }
    this.render();
  }

  private startFarmPlay(): void {
    if (!this.selectedSeedId) {
      this.lastLog = '⚠ Creá o seleccioná una semilla primero.';
      this.render();
      return;
    }
    this.stopTimers();
    this.simNowMs = Date.now();
    this.farmPlot = createPlantedFarmPlot(0, 0, this.selectedSeedId, this.simNowMs);
    this.isPlaying = true;
    this.lastLog = '🌱 Semilla plantada en tierra fértil. Pulsá «💧 Regar» para activar crecimiento.';

    this.farmTickId = window.setInterval(() => {
      if (this.disposed || !this.farmPlot) return;
      this.simNowMs += 500 * this.farmSpeedMultiplier;
      this.farmPlot = advanceFarmPlot(this.farmPlot, this.simNowMs);
      const info = inspectFarmPlot(this.farmPlot, this.simNowMs);
      if (info.stage === 'mature') {
        this.lastLog = `✨ ¡Listo para cosechar (${info.harvestItem?.name ?? 'Fruto'})!`;
      } else if (info.needsWater) {
        this.lastLog = `💧 La planta pide riego (${info.stageLabel} · ${info.progressPercent}%).`;
      } else {
        this.lastLog = `🌱 Creciendo (${info.stageLabel} · ${info.progressPercent}%) · Húmeda ${formatDurationShort(info.waterRemainingSec)}`;
      }
      this.render();
    }, 500);
    this.render();
  }

  private waterSimPlot(): void {
    if (!this.farmPlot) return;
    this.farmPlot = waterFarmPlot(this.farmPlot, this.simNowMs);
    this.lastFloatText = '💧 Regado';
    this.lastLog = '💧 Parcela regada. El crecimiento continúa.';
    this.render();
  }

  private harvestSimPlot(): void {
    if (!this.farmPlot) return;
    const res = harvestFarmPlot(this.farmPlot, this.simNowMs);
    if (!res) return;
    this.farmPlot = res.nextPlot;
    this.lootSummary = `+${res.qty} ${res.itemIcon} ${res.itemName}`;
    this.lastFloatText = this.lootSummary;
    this.lastLog = res.regrew
      ? `🧺 Cosechado ${this.lootSummary} · La planta rebrotará al regarla.`
      : `🧺 Cosechado ${this.lootSummary} · Parcela libre nuevamente.`;
    if (!res.nextPlot) {
      this.stopTimers();
    }
    this.render();
  }

  private renderObjectSpriteHtml(): string {
    if (this.config.mode === 'farm-plot') {
      const plotInfo = this.farmPlot ? inspectFarmPlot(this.farmPlot, this.simNowMs) : null;
      const stageBadge = plotInfo
        ? plotInfo.stage === 'mature'
          ? `<span class="dev-sim-crop-badge is-ready">${plotInfo.harvestItem?.icon ?? '🌾'} ¡Listo!</span>`
          : plotInfo.needsWater
            ? `<span class="dev-sim-crop-badge is-water">💧 Pide riego</span>`
            : `<span class="dev-sim-crop-badge is-grow">🌱 ${plotInfo.progressPercent}%</span>`
        : '';

      const stageVisual = !plotInfo
        ? ''
        : plotInfo.stage === 'seed'
          ? `<div class="dev-sim-crop-layer is-seed" title="Semilla">🌰</div>`
          : plotInfo.stage === 'sprout'
            ? `<div class="dev-sim-crop-layer is-sprout" title="Brote">🌱</div>`
            : `<div class="dev-sim-crop-layer is-mature" style="--crop-accent:${escapeHtml(plotInfo.profile?.accentColor ?? '#f3c75a')}" title="Fruto maduro">${plotInfo.harvestItem?.icon ?? '🌾'}</div>`;

      return `
        <div class="dev-sim-object-wrap">
          ${stageBadge}
          <img class="dev-sim-object-img" src="${escapeHtml(this.asset.spriteUrl ?? '')}" alt="${escapeHtml(this.asset.name)}" />
          ${stageVisual}
        </div>
      `;
    }

    if (this.phase === 'gone') {
      return `<div class="dev-sim-object-gone">Terreno despejado</div>`;
    }

    if (this.phase === 'stump' || this.phase === 'sapling') {
      const stumpAsset = getAssetById(this.config.leaveAssetId || 'res-stump');
      const spriteUrl = stumpAsset?.spriteUrl ?? './assets/library/piedras-madera/res-stump.png';
      return `
        <div class="dev-sim-object-wrap ${this.phase === 'sapling' ? 'is-sapling' : ''}">
          <img class="dev-sim-object-img is-stump" src="${escapeHtml(spriteUrl)}" alt="Tocón talado" />
          ${
            this.phase === 'sapling'
              ? `<span class="dev-sim-sapling-sprout" title="Este árbol aún está creciendo. Dale tiempo.">🌿</span>`
              : ''
          }
        </div>
      `;
    }

    return `
      <div class="dev-sim-object-wrap">
        <img class="dev-sim-object-img" src="${escapeHtml(this.asset.spriteUrl ?? '')}" alt="${escapeHtml(this.asset.name)}" />
      </div>
    `;
  }

  private render(): void {
    const maxHp = Math.max(1, Math.round(this.config.maxHp || 50));
    const hpPct =
      this.phase === 'adult' ? Math.max(0, Math.min(100, Math.round((this.currentHp / maxHp) * 100))) : 0;

    const tools = this.getCompatibleTools();
    const seeds = this.draft.items.filter((i) => i.category === 'seed' && Boolean(i.cropProfile));
    const rarityLabel = this.config.rarityTier ? formatRarityStars(this.config.rarityTier) : '';

    let controlsHtml = '';
    if (this.config.mode === 'harvestable') {
      const toolOptions = [
        ...tools.map(
          (t) =>
            `<option value="${escapeHtml(t.id)}" ${this.selectedToolId === t.id ? 'selected' : ''}>${t.icon} ${escapeHtml(t.name)} (${t.toolStats!.attackDamage} PS · ${t.toolStats!.hitsPerSecond}/s)</option>`
        ),
        ...(this.config.requiredToolKind === 'none' || this.config.bareHandDamage > 0
          ? [
              `<option value="__bare__" ${this.selectedToolId === '__bare__' ? 'selected' : ''}>✋ A mano (${Math.max(1, this.config.bareHandDamage || 10)} PS)</option>`,
            ]
          : []),
      ].join('');

      controlsHtml = `
        <div class="dev-sim-controls">
          <select class="dev-int-input dev-sim-select" data-sim-tool>
            ${toolOptions || '<option value="">Sin herramientas compatibles</option>'}
          </select>
          <button type="button" class="dev-mini-btn dev-btn-primary" data-sim-play ${this.isPlaying ? 'disabled' : ''}>
            ▶ Play (${escapeHtml(this.config.actionLabel || 'Interactuar')})
          </button>
          <button type="button" class="dev-mini-btn" data-sim-stop ${!this.isPlaying ? 'disabled' : ''}>
            ⏹ Detener
          </button>
          <button type="button" class="dev-mini-btn" data-sim-reset>
            ↺ Reiniciar
          </button>
          ${
            this.config.regrowth?.enabled && this.phase === 'stump'
              ? `<button type="button" class="dev-mini-btn dev-btn-accent" data-sim-regrow="sapling">⏩ Simular brote (${formatDurationShort(this.config.regrowth.sproutAfterSec)})</button>`
              : ''
          }
          ${
            this.config.regrowth?.enabled && this.phase === 'sapling'
              ? `<button type="button" class="dev-mini-btn dev-btn-accent" data-sim-regrow="adult">🌲 Simular adulto (+${formatDurationShort(this.config.regrowth.adultAfterSproutSec)})</button>`
              : ''
          }
        </div>
      `;
    } else if (this.config.mode === 'farm-plot') {
      const plotInfo = this.farmPlot ? inspectFarmPlot(this.farmPlot, this.simNowMs) : null;
      const seedOptions = seeds
        .map(
          (s) =>
            `<option value="${escapeHtml(s.id)}" ${this.selectedSeedId === s.id ? 'selected' : ''}>${s.icon} ${escapeHtml(s.name)}</option>`
        )
        .join('');

      controlsHtml = `
        <div class="dev-sim-controls">
          <select class="dev-int-input dev-sim-select" data-sim-seed>
            ${seedOptions || '<option value="">Sin semillas</option>'}
          </select>
          <select class="dev-int-input is-sm" data-sim-speed title="Velocidad del simulador">
            <option value="1" ${this.farmSpeedMultiplier === 1 ? 'selected' : ''}>×1</option>
            <option value="5" ${this.farmSpeedMultiplier === 5 ? 'selected' : ''}>×5</option>
            <option value="10" ${this.farmSpeedMultiplier === 10 ? 'selected' : ''}>×10</option>
          </select>
          <button type="button" class="dev-mini-btn dev-btn-primary" data-sim-farm-plant>
            ▶ Play · Plantar
          </button>
          <button type="button" class="dev-mini-btn" data-sim-farm-water ${!plotInfo || plotInfo.stage === 'mature' ? 'disabled' : ''}>
            💧 Regar
          </button>
          <button type="button" class="dev-mini-btn dev-btn-accent" data-sim-farm-harvest ${!plotInfo || plotInfo.stage !== 'mature' ? 'disabled' : ''}>
            🧺 Cosechar
          </button>
          <button type="button" class="dev-mini-btn" data-sim-reset>
            ↺ Reiniciar
          </button>
        </div>
      `;
    } else {
      controlsHtml = `
        <div class="dev-sim-controls">
          <button type="button" class="dev-mini-btn dev-btn-primary" data-sim-inspect>
            ▶ Play (Probar interacción)
          </button>
        </div>
      `;
    }

    this.host.innerHTML = `
      <div class="dev-int-card dev-sim-card">
        <div class="dev-int-card-head">
          <h3>🎬 Simulador InPlay (Prueba en vivo sin salir del editor)</h3>
          ${rarityLabel ? `<span class="dev-int-chip is-tool">${rarityLabel}</span>` : ''}
        </div>

        ${controlsHtml}

        <div class="dev-sim-stage ${this.isSwinging ? 'is-hitting' : ''}">
          <div class="dev-sim-ground"></div>

          <div class="dev-sim-actor">
            <img
              class="dev-sim-char-img"
              src="${escapeHtml(this.character.portraitUrl ?? '')}"
              alt="${escapeHtml(this.character.latinName)}"
              width="68"
              height="68"
            />
            <span class="dev-sim-actor-label">${escapeHtml(this.character.commonName)}</span>
          </div>

          <div class="dev-sim-target">
            ${
              this.config.mode === 'harvestable' && this.phase === 'adult'
                ? `
              <div class="dev-sim-hp-bar">
                <div class="dev-sim-hp-track"><div class="dev-sim-hp-fill" style="width:${hpPct}%"></div></div>
                <span>${this.currentHp} / ${maxHp} PS</span>
              </div>
            `
                : ''
            }
            ${
              this.lastFloatText
                ? `<span class="dev-sim-float-pill">${escapeHtml(this.lastFloatText)}</span>`
                : ''
            }
            ${this.renderObjectSpriteHtml()}
          </div>
        </div>

        <div class="dev-sim-footer">
          <span class="dev-sim-log">${escapeHtml(this.lastLog)}</span>
          ${
            this.config.mode === 'harvestable'
              ? `<span class="dev-sim-metrics">Golpes: <strong>${this.hitsDone}</strong> · Tiempo: <strong>${this.elapsedSec}s</strong></span>`
              : ''
          }
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.host.querySelector<HTMLSelectElement>('[data-sim-tool]')?.addEventListener('change', (e) => {
      this.selectedToolId = (e.target as HTMLSelectElement).value;
      this.render();
    });
    this.host.querySelector('[data-sim-play]')?.addEventListener('click', () => this.startHarvestPlay());
    this.host.querySelector('[data-sim-stop]')?.addEventListener('click', () => {
      this.stopTimers();
      this.lastLog = '⏹ Simulación pausada.';
      this.render();
    });
    this.host.querySelector('[data-sim-reset]')?.addEventListener('click', () => this.resetSimulation());

    this.host.querySelectorAll<HTMLButtonElement>('[data-sim-regrow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.simRegrow as 'sapling' | 'adult' | undefined;
        if (target) this.simulateRegrowthStep(target);
      });
    });

    this.host.querySelector<HTMLSelectElement>('[data-sim-seed]')?.addEventListener('change', (e) => {
      this.selectedSeedId = (e.target as HTMLSelectElement).value;
    });
    this.host.querySelector<HTMLSelectElement>('[data-sim-speed]')?.addEventListener('change', (e) => {
      const val = Number((e.target as HTMLSelectElement).value);
      this.farmSpeedMultiplier = val === 10 ? 10 : val === 5 ? 5 : 1;
    });
    this.host.querySelector('[data-sim-farm-plant]')?.addEventListener('click', () => this.startFarmPlay());
    this.host.querySelector('[data-sim-farm-water]')?.addEventListener('click', () => this.waterSimPlot());
    this.host.querySelector('[data-sim-farm-harvest]')?.addEventListener('click', () => this.harvestSimPlot());

    this.host.querySelector('[data-sim-inspect]')?.addEventListener('click', () => {
      this.lastFloatText = this.config.mode === 'none' ? 'Decorativo' : '👁';
      this.lastLog =
        this.config.mode === 'none'
          ? 'Este objeto es decorativo: al hacer clic el personaje camina sin abrir menú.'
          : `Mensaje in-game: «${this.config.inspectText || `Observas «${this.asset.name}».`}»`;
      this.render();
    });
  }
}
