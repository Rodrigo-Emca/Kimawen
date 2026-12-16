import {
  CHARACTER_GENDERS,
  CHARACTER_NAME_MAX_LENGTH,
  CHARACTER_STAT_BUDGET,
  CHARACTER_STAT_LIST,
  CharacterNameRegistry,
  CharacterProfileStore,
  MAX_BASE_STAT_VALUE,
  createPlayerCharacterProfile,
  generateRandomCharacterName,
  getDefaultPlayableCharacter,
  getGenderLabel,
  getPlayableCharacters,
  normalizeCharacterName,
  type CharacterGender,
  type CharacterNameCheckResult,
  type CharacterSpeciesDefinition,
  type PlayerCharacterProfile,
} from '../../core/characters';
import { CharacterSpritePreview, type PreviewDirection } from './sprite-preview';

export type CharacterCreatorMode = 'full' | 'identity-only';

export interface CharacterCreatorViewOptions {
  root: HTMLElement;
  nameRegistry?: CharacterNameRegistry;
  profileStore?: CharacterProfileStore;
  persistProfileLocally?: boolean;
  mode?: CharacterCreatorMode;
  initialSpeciesId?: string;
  backLabel?: string;
  onBack: () => void;
  onConfirm: (profile: PlayerCharacterProfile) => Promise<string | null | void> | void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pantalla de Creación y Selección de Personaje (`T-021`):
 * permite elegir nombre único (+ generador aleatorio), género y especie híbrida
 * mostrando vista previa animada en Soft Pixel Art y los 8 stats base inmutables.
 */
export class CharacterCreatorView {
  private readonly root: HTMLElement;
  private readonly registry: CharacterNameRegistry;
  private readonly profileStore: CharacterProfileStore;
  private readonly persistProfileLocally: boolean;
  private readonly onBack: () => void;
  private readonly onConfirm: (
    profile: PlayerCharacterProfile
  ) => Promise<string | null | void> | void;
  private readonly mode: CharacterCreatorMode;
  private readonly backLabel: string;
  private readonly playableCharacters: readonly CharacterSpeciesDefinition[];

  private readonly nameInputEl: HTMLInputElement;
  private readonly nameFeedbackEl: HTMLElement;
  private readonly randomNameBtnEl: HTMLButtonElement;
  private readonly randomSpeciesBtnEl: HTMLButtonElement | null;
  private readonly genderButtons: HTMLButtonElement[];
  private readonly speciesCards: HTMLButtonElement[];
  private readonly dirButtons: HTMLButtonElement[];
  private readonly walkToggleBtnEl: HTMLButtonElement;
  private readonly confirmBtnEl: HTMLButtonElement;
  private readonly backBtnEl: HTMLButtonElement;

  private readonly previewNameEl: HTMLElement;
  private readonly previewGenderEl: HTMLElement;
  private readonly previewLatinEl: HTMLElement;
  private readonly previewCommonEl: HTMLElement;
  private readonly previewArchetypeEl: HTMLElement;
  private readonly previewDescEl: HTMLElement;
  private readonly statsGridEl: HTMLElement;
  private readonly spritePreview: CharacterSpritePreview;

  private selectedGender: CharacterGender = 'femenino';
  private selectedSpecies: CharacterSpeciesDefinition;
  private lastNameCheck: CharacterNameCheckResult | null = null;
  private checkSequence = 0;
  private nameCheckTimer: number | undefined;
  private isSubmitting = false;
  private disposed = false;

  private readonly handleKeyDownBound: (event: KeyboardEvent) => void;

  constructor(options: CharacterCreatorViewOptions) {
    this.root = options.root;
    this.registry = options.nameRegistry ?? new CharacterNameRegistry();
    this.profileStore = options.profileStore ?? new CharacterProfileStore();
    this.persistProfileLocally = options.persistProfileLocally ?? true;
    this.onBack = options.onBack;
    this.onConfirm = options.onConfirm;
    this.mode = options.mode ?? 'full';
    this.backLabel = options.backLabel ?? 'Volver al título';
    this.playableCharacters = getPlayableCharacters();
    this.selectedSpecies =
      (options.initialSpeciesId
        ? this.playableCharacters.find((item) => item.id === options.initialSpeciesId)
        : undefined) ?? getDefaultPlayableCharacter();

    this.root.innerHTML = this.renderShell();

    this.nameInputEl = this.requireElement<HTMLInputElement>('[data-cc-name-input]');
    this.nameFeedbackEl = this.requireElement<HTMLElement>('[data-cc-name-feedback]');
    this.randomNameBtnEl = this.requireElement<HTMLButtonElement>('[data-cc-action="random-name"]');
    this.randomSpeciesBtnEl = this.root.querySelector<HTMLButtonElement>(
      '[data-cc-action="random-species"]'
    );
    this.genderButtons = Array.from(
      this.root.querySelectorAll<HTMLButtonElement>('[data-cc-gender]')
    );
    this.speciesCards = Array.from(
      this.root.querySelectorAll<HTMLButtonElement>('[data-cc-species]')
    );
    this.dirButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-cc-dir]'));
    this.walkToggleBtnEl = this.requireElement<HTMLButtonElement>('[data-cc-action="toggle-walk"]');
    this.confirmBtnEl = this.requireElement<HTMLButtonElement>('[data-cc-action="confirm"]');
    this.backBtnEl = this.requireElement<HTMLButtonElement>('[data-cc-action="back"]');

    this.previewNameEl = this.requireElement<HTMLElement>('[data-cc-preview-name]');
    this.previewGenderEl = this.requireElement<HTMLElement>('[data-cc-preview-gender]');
    this.previewLatinEl = this.requireElement<HTMLElement>('[data-cc-preview-latin]');
    this.previewCommonEl = this.requireElement<HTMLElement>('[data-cc-preview-common]');
    this.previewArchetypeEl = this.requireElement<HTMLElement>('[data-cc-preview-archetype]');
    this.previewDescEl = this.requireElement<HTMLElement>('[data-cc-preview-desc]');
    this.statsGridEl = this.requireElement<HTMLElement>('[data-cc-stats-grid]');

    const previewCanvas = this.requireElement<HTMLCanvasElement>('[data-cc-preview-canvas]');
    this.spritePreview = new CharacterSpritePreview(previewCanvas);

    this.handleKeyDownBound = (event: KeyboardEvent) => this.handleKeyDown(event);

    this.bindEvents();
    this.syncGenderUI();
    this.syncSpeciesUI();
    this.syncDirectionUI();
    this.syncWalkToggleUI();
    void this.runNameValidation(this.nameInputEl.value);

    // Enfoque suave al campo de nombre para agilizar la entrada en escritorio
    window.requestAnimationFrame(() => {
      if (!this.disposed) {
        this.nameInputEl.focus();
      }
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.nameCheckTimer !== undefined) {
      window.clearTimeout(this.nameCheckTimer);
      this.nameCheckTimer = undefined;
    }
    window.removeEventListener('keydown', this.handleKeyDownBound);
    this.spritePreview.dispose();
    this.root.innerHTML = '';
  }

  private renderShell(): string {
    const genderButtonsHtml = CHARACTER_GENDERS.map(
      (option) => `
        <button
          type="button"
          class="cc-pill-btn"
          data-cc-gender="${option.id}"
          aria-pressed="false"
        >
          ${escapeHtml(option.label)}
        </button>
      `
    ).join('');

    const speciesCardsHtml = this.playableCharacters
      .map(
        (species) => `
          <button
            type="button"
            class="cc-species-card"
            data-cc-species="${species.id}"
            aria-pressed="false"
            style="--species-accent: ${species.accentColor}"
          >
            <div class="cc-species-thumb">
              <img
                src="${escapeHtml(species.portraitUrl ?? '')}"
                alt="${escapeHtml(species.latinName)}"
                width="96"
                height="96"
                draggable="false"
              />
            </div>
            <div class="cc-species-meta">
              <span class="cc-species-latin">${escapeHtml(species.latinName)}</span>
              <span class="cc-species-common">${escapeHtml(species.commonName)}</span>
            </div>
          </button>
        `
      )
      .join('');

    const isIdentityOnly = this.mode === 'identity-only';
    const kickerText = isIdentityOnly ? '✦ Último paso' : '✦ Catálogo completo';
    const headingText = isIdentityOnly ? 'Nombra a tu Viajero' : 'Crea tu Viajero';

    const speciesSectionHtml = isIdentityOnly
      ? `
          <div class="cc-field cc-chosen-species-field">
            <div class="cc-label">
              <span>Especie elegida</span>
              <span class="cc-label-hint">Resultado del Test del Viajero</span>
            </div>
            <div class="cc-chosen-species-card" style="--species-accent: ${this.selectedSpecies.accentColor}">
              <div class="cc-species-thumb">
                <img
                  src="${escapeHtml(this.selectedSpecies.portraitUrl ?? '')}"
                  alt="${escapeHtml(this.selectedSpecies.latinName)}"
                  width="82"
                  height="82"
                  draggable="false"
                />
              </div>
              <div class="cc-chosen-species-copy">
                <span class="cc-chosen-species-latin">${escapeHtml(this.selectedSpecies.latinName)}</span>
                <span class="cc-chosen-species-common">${escapeHtml(this.selectedSpecies.commonName)}</span>
                <span class="cc-chosen-species-archetype">${escapeHtml(this.selectedSpecies.archetype)}</span>
              </div>
              <button type="button" class="cc-mini-btn" data-cc-action="back-inline">
                Cambiar
              </button>
            </div>
          </div>
        `
      : `
          <div class="cc-field cc-field-species">
            <div class="cc-label">
              <span>Especie híbrida</span>
              <div class="cc-species-label-right">
                <span class="cc-label-hint">${this.playableCharacters.length} disponibles</span>
                <button
                  type="button"
                  class="cc-mini-btn"
                  data-cc-action="random-species"
                  title="Elegir una especie al azar"
                >
                  🎲 Azar
                </button>
              </div>
            </div>
            <div class="cc-species-grid" role="group" aria-label="Selector de especie">
              ${speciesCardsHtml}
            </div>
          </div>
        `;

    return `
      <div class="cc-backdrop">
        <div class="cc-shell">
          <header class="cc-header">
            <button type="button" class="cc-back-btn" data-cc-action="back">
              <span aria-hidden="true">←</span>
              <span>${escapeHtml(this.backLabel)}</span>
            </button>
            <div class="cc-title-block">
              <span class="cc-kicker">${kickerText}</span>
              <h1 class="cc-title">${headingText}</h1>
            </div>
            <span class="cc-outfit-badge" title="Todos los viajeros comienzan con la misma túnica básica y podrán equiparse durante la aventura">
              Túnica inicial común
            </span>
          </header>

          <div class="cc-layout">
            <section class="cc-panel cc-form-panel" aria-label="Configuración del personaje">
              <span class="corner-dot corner-tl" aria-hidden="true"></span>
              <span class="corner-dot corner-tr" aria-hidden="true"></span>
              <span class="corner-dot corner-bl" aria-hidden="true"></span>
              <span class="corner-dot corner-br" aria-hidden="true"></span>

              <div class="cc-field">
                <label class="cc-label" for="cc-name-input">
                  <span>Nombre del personaje</span>
                  <span class="cc-label-hint">Único · 3 a ${CHARACTER_NAME_MAX_LENGTH} caracteres</span>
                </label>
                <div class="cc-name-row">
                  <input
                    id="cc-name-input"
                    type="text"
                    class="cc-input"
                    data-cc-name-input
                    maxlength="${CHARACTER_NAME_MAX_LENGTH}"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="Ej. Alba, Rowan, Brisa..."
                  />
                  <button
                    type="button"
                    class="cc-random-btn"
                    data-cc-action="random-name"
                    title="Generar un nombre aleatorio disponible"
                  >
                    <span aria-hidden="true">🎲</span>
                    <span>Aleatorio</span>
                  </button>
                </div>
                <p
                  class="cc-feedback is-neutral"
                  data-cc-name-feedback
                  role="status"
                  aria-live="polite"
                >
                  Escribe un nombre o pulsa Aleatorio.
                </p>
              </div>

              <div class="cc-field">
                <span class="cc-label">Género</span>
                <div class="cc-gender-group" role="group" aria-label="Género del personaje">
                  ${genderButtonsHtml}
                </div>
              </div>

              ${speciesSectionHtml}
            </section>

            <section class="cc-panel cc-preview-panel" aria-label="Vista previa y atributos base">
              <span class="corner-dot corner-tl" aria-hidden="true"></span>
              <span class="corner-dot corner-tr" aria-hidden="true"></span>
              <span class="corner-dot corner-bl" aria-hidden="true"></span>
              <span class="corner-dot corner-br" aria-hidden="true"></span>

              <div class="cc-stage-card">
                <div class="cc-pedestal-wrap">
                  <canvas
                    class="cc-preview-canvas"
                    data-cc-preview-canvas
                    width="192"
                    height="192"
                    aria-label="Vista previa animada del personaje"
                  ></canvas>
                  <div class="cc-stage-controls">
                    <button type="button" class="cc-mini-btn" data-cc-dir="front">Frente</button>
                    <button type="button" class="cc-mini-btn" data-cc-dir="side">Perfil</button>
                    <button type="button" class="cc-mini-btn" data-cc-dir="back">Espalda</button>
                    <button type="button" class="cc-mini-btn cc-mini-btn-accent" data-cc-action="toggle-walk">
                      ❚❚ Quieto
                    </button>
                  </div>
                </div>

                <div class="cc-identity-box">
                  <div class="cc-identity-top">
                    <strong class="cc-preview-name" data-cc-preview-name>Tu Viajero</strong>
                    <span class="cc-preview-gender" data-cc-preview-gender>Femenino</span>
                  </div>
                  <div class="cc-species-heading">
                    <span class="cc-preview-latin" data-cc-preview-latin></span>
                    <span class="cc-preview-common" data-cc-preview-common></span>
                  </div>
                  <span class="cc-preview-archetype" data-cc-preview-archetype></span>
                  <p class="cc-preview-desc" data-cc-preview-desc></p>
                </div>
              </div>

              <div class="cc-stats-block">
                <div class="cc-stats-header">
                  <span class="cc-stats-title">Atributos base</span>
                  <span class="cc-stats-budget">${CHARACTER_STAT_BUDGET} pts · Fijos por especie</span>
                </div>
                <div class="cc-stats-grid" data-cc-stats-grid></div>
              </div>

              <footer class="cc-footer">
                <button
                  type="button"
                  class="menu-btn menu-btn-primary cc-confirm-btn"
                  data-cc-action="confirm"
                  disabled
                >
                  <span class="menu-btn-marker" aria-hidden="true">✦</span>
                  <span class="menu-btn-text">Comenzar aventura</span>
                </button>
              </footer>
            </section>
          </div>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.backBtnEl.addEventListener('click', () => this.onBack());
    this.root
      .querySelector<HTMLButtonElement>('[data-cc-action="back-inline"]')
      ?.addEventListener('click', () => this.onBack());

    this.randomSpeciesBtnEl?.addEventListener('click', () => {
      if (this.playableCharacters.length <= 1) return;
      const pool = this.playableCharacters.filter((item) => item.id !== this.selectedSpecies.id);
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (!picked) return;
      this.selectedSpecies = picked;
      this.syncSpeciesUI();
      const selectedCard = this.speciesCards.find((card) => card.dataset.ccSpecies === picked.id);
      selectedCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    this.nameInputEl.addEventListener('input', () => {
      this.syncPreviewName();
      this.scheduleNameValidation(this.nameInputEl.value);
    });

    this.randomNameBtnEl.addEventListener('click', () => {
      const excluded = new Set<string>(this.registry.getTakenNormalizedNames());
      const currentNorm = normalizeCharacterName(this.nameInputEl.value);
      if (currentNorm) {
        excluded.add(currentNorm);
      }

      const generated = generateRandomCharacterName({
        gender: this.selectedGender,
        excludeNormalized: excluded,
      });
      this.nameInputEl.value = generated;
      this.syncPreviewName();
      void this.runNameValidation(generated);
      this.nameInputEl.focus();
    });

    this.genderButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const gender = btn.dataset.ccGender as CharacterGender | undefined;
        if (!gender) return;
        this.selectedGender = gender;
        this.syncGenderUI();
      });
    });

    this.speciesCards.forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.ccSpecies;
        const found = this.playableCharacters.find((item) => item.id === id);
        if (!found) return;
        this.selectedSpecies = found;
        this.syncSpeciesUI();
      });
    });

    this.dirButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.dataset.ccDir as PreviewDirection | undefined;
        if (!dir) return;
        this.spritePreview.setDirection(dir);
        this.syncDirectionUI();
      });
    });

    this.walkToggleBtnEl.addEventListener('click', () => {
      this.spritePreview.setWalking(!this.spritePreview.isWalking());
      this.syncWalkToggleUI();
    });

    this.confirmBtnEl.addEventListener('click', () => {
      void this.handleConfirm();
    });

    window.addEventListener('keydown', this.handleKeyDownBound);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.disposed) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.onBack();
    } else if (
      event.key === 'Enter' &&
      document.activeElement === this.nameInputEl &&
      !this.confirmBtnEl.disabled
    ) {
      event.preventDefault();
      void this.handleConfirm();
    }
  }

  private syncPreviewName(): void {
    const trimmed = this.nameInputEl.value.trim();
    this.previewNameEl.textContent = trimmed.length > 0 ? trimmed : 'Tu Viajero';
  }

  private syncGenderUI(): void {
    for (const btn of this.genderButtons) {
      const isSelected = btn.dataset.ccGender === this.selectedGender;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }
    this.previewGenderEl.textContent = getGenderLabel(this.selectedGender);
  }

  private syncSpeciesUI(): void {
    const species = this.selectedSpecies;

    for (const card of this.speciesCards) {
      const isSelected = card.dataset.ccSpecies === species.id;
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    }

    this.previewLatinEl.textContent = species.latinName;
    this.previewCommonEl.textContent = species.commonName;
    this.previewArchetypeEl.textContent = species.archetype;
    this.previewDescEl.textContent = species.description;

    if (species.spriteSheetUrl) {
      this.spritePreview.setSpriteSheet(species.spriteSheetUrl);
    }

    this.statsGridEl.innerHTML = CHARACTER_STAT_LIST.map((stat) => {
      const value = species.baseStats[stat.key];
      const pct = Math.round((value / MAX_BASE_STAT_VALUE) * 100);
      const isHighlight = value >= 4;
      return `
        <div class="cc-stat-row ${isHighlight ? 'is-high' : ''}" title="${escapeHtml(stat.description)}">
          <div class="cc-stat-top">
            <span class="cc-stat-name">${escapeHtml(stat.label)}</span>
            <span class="cc-stat-val">${value}</span>
          </div>
          <div class="cc-stat-track" aria-hidden="true">
            <div class="cc-stat-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  private syncDirectionUI(): void {
    const activeDir = this.spritePreview.getDirection();
    for (const btn of this.dirButtons) {
      btn.classList.toggle('is-active', btn.dataset.ccDir === activeDir);
    }
  }

  private syncWalkToggleUI(): void {
    const walking = this.spritePreview.isWalking();
    this.walkToggleBtnEl.textContent = walking ? '❚❚ Quieto' : '▶ Caminar';
    this.walkToggleBtnEl.classList.toggle('is-active', walking);
  }

  private scheduleNameValidation(rawName: string): void {
    if (this.nameCheckTimer !== undefined) {
      window.clearTimeout(this.nameCheckTimer);
      this.nameCheckTimer = undefined;
    }

    const formatCheck = this.registry.checkFormat(rawName);
    if (!formatCheck.valid) {
      this.checkSequence += 1;
      this.lastNameCheck = formatCheck;
      this.renderNameFeedback(formatCheck);
      this.confirmBtnEl.disabled = true;
      return;
    }

    this.nameFeedbackEl.classList.remove('is-valid', 'is-error');
    this.nameFeedbackEl.classList.add('is-neutral');
    this.nameFeedbackEl.textContent = '⏳ Comprobando disponibilidad...';
    this.confirmBtnEl.disabled = true;

    this.nameCheckTimer = window.setTimeout(() => {
      this.nameCheckTimer = undefined;
      void this.runNameValidation(rawName);
    }, 240);
  }

  private async runNameValidation(rawName: string): Promise<void> {
    if (this.nameCheckTimer !== undefined) {
      window.clearTimeout(this.nameCheckTimer);
      this.nameCheckTimer = undefined;
    }
    const seq = ++this.checkSequence;
    const result = await this.registry.checkAvailability(rawName);
    if (this.disposed || seq !== this.checkSequence) return;

    this.lastNameCheck = result;
    this.renderNameFeedback(result);
    this.confirmBtnEl.disabled = !result.available || this.isSubmitting;
  }

  private renderNameFeedback(result: CharacterNameCheckResult): void {
    this.nameFeedbackEl.classList.remove('is-valid', 'is-error', 'is-neutral');

    if (result.code === 'empty') {
      this.nameFeedbackEl.classList.add('is-neutral');
      this.nameFeedbackEl.textContent = 'Escribe un nombre único o pulsa 🎲 Aleatorio.';
      return;
    }

    if (result.available) {
      this.nameFeedbackEl.classList.add('is-valid');
      this.nameFeedbackEl.textContent = `✓ "${result.sanitized}" está disponible.`;
      return;
    }

    this.nameFeedbackEl.classList.add('is-error');
    this.nameFeedbackEl.textContent = `✕ ${result.message}`;
  }

  private async handleConfirm(): Promise<void> {
    if (this.isSubmitting || this.disposed) return;
    this.isSubmitting = true;
    this.confirmBtnEl.disabled = true;

    try {
      const registration = await this.registry.registerName(this.nameInputEl.value);
      if (this.disposed) return;

      this.lastNameCheck = registration;
      this.renderNameFeedback(registration);

      if (!registration.available) {
        this.isSubmitting = false;
        this.nameInputEl.focus();
        return;
      }

      const profile = createPlayerCharacterProfile({
        name: registration.sanitized,
        gender: this.selectedGender,
        speciesId: this.selectedSpecies.id,
      });

      const serverError = await this.onConfirm(profile);
      if (this.disposed) return;

      if (typeof serverError === 'string' && serverError.trim()) {
        this.registry.releaseName(registration.sanitized);
        this.nameFeedbackEl.classList.remove('is-valid', 'is-neutral');
        this.nameFeedbackEl.classList.add('is-error');
        this.nameFeedbackEl.textContent = `✕ ${serverError}`;
        this.isSubmitting = false;
        this.confirmBtnEl.disabled = true;
        this.nameInputEl.focus();
        return;
      }

      if (this.persistProfileLocally) {
        this.profileStore.saveActiveProfile(profile);
      }
    } catch {
      this.isSubmitting = false;
      this.confirmBtnEl.disabled = !(this.lastNameCheck?.available ?? false);
    }
  }

  private requireElement<T extends Element>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Elemento requerido no encontrado en CharacterCreatorView: ${selector}`);
    }
    return el;
  }
}
