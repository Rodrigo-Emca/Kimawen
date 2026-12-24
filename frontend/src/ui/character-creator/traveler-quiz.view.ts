import {
  CHARACTER_STAT_BUDGET,
  CHARACTER_STAT_LIST,
  MAX_BASE_STAT_VALUE,
  evaluateTravelerQuiz,
  getTravelerQuizQuestions,
  type CharacterSpeciesDefinition,
  type QuizEvaluationResult,
  type QuizSpeciesRecommendation,
} from '../../core/characters';
import { getAudioEngine } from '../../platform/audio';
import { runScreenTransition } from '../common/screen-transition';
import { CharacterSpritePreview, type PreviewDirection } from './sprite-preview';

export interface TravelerQuizSnapshot {
  readonly answers: Readonly<Record<string, string>>;
  readonly revealedSpeciesIds: readonly string[];
  readonly inspectedSpeciesId: string | null;
}

export interface TravelerQuizViewOptions {
  root: HTMLElement;
  initialPhase?: 'questions' | 'results';
  initialSnapshot?: TravelerQuizSnapshot;
  onExitToTitle: () => void;
  onSelectSpecies: (species: CharacterSpeciesDefinition, snapshot: TravelerQuizSnapshot) => void;
  onChooseOtherSpecies: (snapshot: TravelerQuizSnapshot) => void;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const;
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const QUESTION_FADE_MS = 210;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getStatLabel(key: string): string {
  return CHARACTER_STAT_LIST.find((meta) => meta.key === key)?.label ?? key;
}

/**
 * Vista interactiva del Test del Viajero (`T-029`):
 * - Fase 1: 5 preguntas narrativas con transición de oscurecimiento suave entre preguntas,
 *   botón de pregunta anterior y regreso al menú principal con advertencia de confirmación.
 * - Fase 2: 5 cartas boca abajo que el jugador voltea una por una para descubrir sus
 *   especies recomendadas, con ficha viva animada y botón discreto "Elegir otro personaje"
 *   que aparece únicamente al haber descubierto las 5 cartas.
 */
export class TravelerQuizView {
  private readonly root: HTMLElement;
  private readonly onExitToTitle: () => void;
  private readonly onSelectSpecies: (
    species: CharacterSpeciesDefinition,
    snapshot: TravelerQuizSnapshot
  ) => void;
  private readonly onChooseOtherSpecies: (snapshot: TravelerQuizSnapshot) => void;

  private phase: 'questions' | 'results';
  private questionIndex = 0;
  private answers: Record<string, string> = {};
  private evaluation: QuizEvaluationResult | null = null;
  private revealedIds = new Set<string>();
  private inspectedSpeciesId: string | null = null;

  private isAnimatingStep = false;
  private confirmModalOpen = false;
  private disposed = false;

  private spritePreview: CharacterSpritePreview | null = null;
  private readonly handleKeyDownBound: (event: KeyboardEvent) => void;

  constructor(options: TravelerQuizViewOptions) {
    this.root = options.root;
    this.onExitToTitle = options.onExitToTitle;
    this.onSelectSpecies = options.onSelectSpecies;
    this.onChooseOtherSpecies = options.onChooseOtherSpecies;

    if (options.initialSnapshot) {
      this.answers = { ...options.initialSnapshot.answers };
      this.revealedIds = new Set(options.initialSnapshot.revealedSpeciesIds);
      this.inspectedSpeciesId = options.initialSnapshot.inspectedSpeciesId;
    }

    const questions = getTravelerQuizQuestions();
    const canStartInResults =
      options.initialPhase === 'results' &&
      questions.length > 0 &&
      questions.every((q) => Boolean(this.answers[q.id]));

    this.phase = canStartInResults ? 'results' : 'questions';
    if (this.phase === 'results') {
      this.evaluation = evaluateTravelerQuiz(this.answers);
    }

    this.handleKeyDownBound = (event: KeyboardEvent) => this.handleKeyDown(event);
    window.addEventListener('keydown', this.handleKeyDownBound);

    this.renderCurrentPhase();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDownBound);
    this.disposeSpritePreview();
    this.root.innerHTML = '';
  }

  private disposeSpritePreview(): void {
    if (this.spritePreview) {
      this.spritePreview.dispose();
      this.spritePreview = null;
    }
  }

  private getSnapshot(): TravelerQuizSnapshot {
    return {
      answers: { ...this.answers },
      revealedSpeciesIds: Array.from(this.revealedIds),
      inspectedSpeciesId: this.inspectedSpeciesId,
    };
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.disposed) return;
    if (event.key !== 'Escape') return;
    event.preventDefault();

    if (this.confirmModalOpen) {
      this.closeAbandonModal();
      return;
    }
    this.openAbandonModal();
  }

  private renderCurrentPhase(): void {
    this.disposeSpritePreview();
    if (this.phase === 'questions') {
      this.renderQuestionsShell();
      this.renderQuestionContent(false);
    } else {
      this.renderResultsView();
    }
  }

  // =========================================================================
  // FASE 1 · PREGUNTAS DEL TEST
  // =========================================================================

  private renderQuestionsShell(): void {
    this.root.innerHTML = `
      <div class="cc-backdrop quiz-backdrop">
        <div class="quiz-shell">
          <header class="quiz-header">
            <button type="button" class="cc-back-btn" data-quiz-action="exit-menu">
              <span aria-hidden="true">←</span>
              <span>Menú principal</span>
            </button>
            <div class="quiz-brand-block">
              <span class="cc-kicker">✦ Test del Viajero</span>
              <h1 class="quiz-title">Descubre tu afinidad en el Valle</h1>
            </div>
            <div class="quiz-progress-pill" data-quiz-progress-text>Pregunta 1 de ${getTravelerQuizQuestions().length}</div>
          </header>

          <div class="quiz-lantern-bar" data-quiz-lanterns aria-hidden="true"></div>

          <section class="cc-panel quiz-stage-panel" aria-live="polite">
            <span class="corner-dot corner-tl" aria-hidden="true"></span>
            <span class="corner-dot corner-tr" aria-hidden="true"></span>
            <span class="corner-dot corner-bl" aria-hidden="true"></span>
            <span class="corner-dot corner-br" aria-hidden="true"></span>

            <div class="quiz-dim-veil" data-quiz-dim-veil aria-hidden="true"></div>
            <div class="quiz-question-stage" data-quiz-stage></div>
          </section>
        </div>

        <div class="quiz-modal-backdrop hidden" data-quiz-confirm-modal role="dialog" aria-modal="true" aria-labelledby="quiz-abandon-title">
          <div class="cc-panel quiz-modal-card">
            <span class="corner-dot corner-tl" aria-hidden="true"></span>
            <span class="corner-dot corner-tr" aria-hidden="true"></span>
            <span class="corner-dot corner-bl" aria-hidden="true"></span>
            <span class="corner-dot corner-br" aria-hidden="true"></span>
            <span class="cc-kicker">✦ Aviso del Valle</span>
            <h2 id="quiz-abandon-title" class="quiz-modal-title">¿Abandonar el test?</h2>
            <p class="quiz-modal-body">
              Estás por abandonar el test para descubrir a tu personaje ideal, ¿estás seguro?
            </p>
            <div class="quiz-modal-actions">
              <button type="button" class="cc-back-btn quiz-modal-leave" data-quiz-action="confirm-exit">
                Sí, volver al menú
              </button>
              <button type="button" class="menu-btn menu-btn-primary quiz-modal-stay" data-quiz-action="cancel-exit">
                <span class="menu-btn-marker" aria-hidden="true">✦</span>
                <span class="menu-btn-text">Seguir en el test</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="exit-menu"]')
      ?.addEventListener('click', () => this.openAbandonModal());
    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="cancel-exit"]')
      ?.addEventListener('click', () => this.closeAbandonModal());
    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="confirm-exit"]')
      ?.addEventListener('click', () => {
        this.closeAbandonModal();
        this.onExitToTitle();
      });
    this.root
      .querySelector<HTMLElement>('[data-quiz-confirm-modal]')
      ?.addEventListener('click', (event) => {
        if (event.target === event.currentTarget) {
          this.closeAbandonModal();
        }
      });
  }

  private renderQuestionContent(animateTransition: boolean): void {
    const questions = getTravelerQuizQuestions();
    const question = questions[this.questionIndex];
    const stage = this.root.querySelector<HTMLElement>('[data-quiz-stage]');
    const dimVeil = this.root.querySelector<HTMLElement>('[data-quiz-dim-veil]');
    const progressText = this.root.querySelector<HTMLElement>('[data-quiz-progress-text]');
    const lanterns = this.root.querySelector<HTMLElement>('[data-quiz-lanterns]');
    if (!question || !stage) return;

    const paint = (): void => {
      if (this.disposed) return;

      if (progressText) {
        progressText.textContent = `Pregunta ${this.questionIndex + 1} de ${questions.length}`;
      }

      if (lanterns) {
        lanterns.innerHTML = questions.map((q, idx) => {
          const isCurrent = idx === this.questionIndex;
          const isDone = idx < this.questionIndex || Boolean(this.answers[q.id]);
          return `<span class="quiz-lantern-dot ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}"></span>`;
        }).join('');
      }

      const selectedId = this.answers[question.id] ?? null;
      const optionsHtml = question.options
        .map((option, idx) => {
          const isSelected = option.id === selectedId;
          return `
            <button
              type="button"
              class="quiz-option-btn ${isSelected ? 'is-selected' : ''}"
              data-quiz-option="${escapeHtml(option.id)}"
              aria-pressed="${isSelected}"
            >
              <span class="quiz-option-letter" aria-hidden="true">${OPTION_LETTERS[idx] ?? '•'}</span>
              <span class="quiz-option-copy">
                <span class="quiz-option-label">${escapeHtml(option.label)}</span>
                <span class="quiz-option-hint">${escapeHtml(option.hint)}</span>
              </span>
            </button>
          `;
        })
        .join('');

      const canGoPrev = this.questionIndex > 0;
      stage.innerHTML = `
        <div class="quiz-chapter-tag">${escapeHtml(question.chapter)}</div>
        <h2 class="quiz-question-prompt">${escapeHtml(question.prompt)}</h2>

        <div class="quiz-options-grid" role="group" aria-label="Opciones de respuesta">
          ${optionsHtml}
        </div>

        <footer class="quiz-stage-footer">
          <button
            type="button"
            class="cc-back-btn quiz-prev-btn ${canGoPrev ? '' : 'is-hidden-slot'}"
            data-quiz-action="prev-question"
            ${canGoPrev ? '' : 'disabled tabindex="-1" aria-hidden="true"'}
          >
            <span aria-hidden="true">←</span>
            <span>Pregunta anterior</span>
          </button>

          <button type="button" class="quiz-text-link" data-quiz-action="exit-menu-inline">
            Abandonar y volver al menú
          </button>
        </footer>
      `;

      stage.querySelectorAll<HTMLButtonElement>('[data-quiz-option]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const optId = btn.dataset.quizOption;
          if (!optId || this.isAnimatingStep) return;
          this.handleSelectOption(question.id, optId, btn);
        });
      });

      stage
        .querySelector<HTMLButtonElement>('[data-quiz-action="prev-question"]')
        ?.addEventListener('click', () => {
          if (this.isAnimatingStep || this.questionIndex <= 0) return;
          this.questionIndex -= 1;
          this.renderQuestionContent(true);
        });

      stage
        .querySelector<HTMLButtonElement>('[data-quiz-action="exit-menu-inline"]')
        ?.addEventListener('click', () => this.openAbandonModal());
    };

    if (!animateTransition) {
      paint();
      return;
    }

    this.isAnimatingStep = true;
    stage.classList.add('is-fading');
    dimVeil?.classList.add('is-active');

    window.setTimeout(() => {
      if (this.disposed) return;
      paint();
      window.requestAnimationFrame(() => {
        if (this.disposed) return;
        stage.classList.remove('is-fading');
        dimVeil?.classList.remove('is-active');
        window.setTimeout(() => {
          this.isAnimatingStep = false;
        }, 160);
      });
    }, QUESTION_FADE_MS);
  }

  private handleSelectOption(
    questionId: string,
    optionId: string,
    clickedBtn: HTMLButtonElement
  ): void {
    getAudioEngine().playSfx('sfx_ui_click');
    this.answers[questionId] = optionId;

    // Resaltado instantáneo de la respuesta elegida antes de transicionar
    this.root.querySelectorAll<HTMLButtonElement>('[data-quiz-option]').forEach((btn) => {
      const selected = btn === clickedBtn;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    const isLastQuestion = this.questionIndex >= getTravelerQuizQuestions().length - 1;
    if (!isLastQuestion) {
      this.isAnimatingStep = true;
      window.setTimeout(() => {
        if (this.disposed) return;
        this.questionIndex += 1;
        this.renderQuestionContent(true);
      }, 150);
      return;
    }

    // Última pregunta: evaluamos y pasamos con transición de pantalla completa a las 5 cartas
    this.isAnimatingStep = true;
    this.evaluation = evaluateTravelerQuiz(this.answers);
    this.revealedIds.clear();
    this.inspectedSpeciesId = null;

    void runScreenTransition(() => {
      if (this.disposed) return;
      this.phase = 'results';
      this.isAnimatingStep = false;
      this.renderCurrentPhase();
    });
  }

  private openAbandonModal(): void {
    const modal = this.root.querySelector<HTMLElement>('[data-quiz-confirm-modal]');
    if (!modal) {
      this.onExitToTitle();
      return;
    }
    this.confirmModalOpen = true;
    modal.classList.remove('hidden');
    modal.querySelector<HTMLButtonElement>('[data-quiz-action="cancel-exit"]')?.focus();
  }

  private closeAbandonModal(): void {
    const modal = this.root.querySelector<HTMLElement>('[data-quiz-confirm-modal]');
    if (!modal) return;
    this.confirmModalOpen = false;
    modal.classList.add('hidden');
  }

  // =========================================================================
  // FASE 2 · RESULTADOS (5 CARTAS BOCA ABAJO + FICHA VIVA)
  // =========================================================================

  private renderResultsView(): void {
    if (!this.evaluation) {
      this.evaluation = evaluateTravelerQuiz(this.answers);
    }
    const { profile, recommendations } = this.evaluation;
    const totalCards = recommendations.length;
    const revealedCount = this.revealedIds.size;
    const allRevealed = revealedCount >= totalCards;

    const cardsHtml = recommendations
      .map((rec, idx) => this.renderMysteryCardHtml(rec, idx))
      .join('');

    this.root.innerHTML = `
      <div class="cc-backdrop quiz-backdrop">
        <div class="quiz-results-shell">
          <header class="quiz-header">
            <button type="button" class="cc-back-btn" data-quiz-action="retake">
              <span aria-hidden="true">↻</span>
              <span>Repetir test</span>
            </button>
            <div class="quiz-brand-block">
              <span class="cc-kicker">✦ Tu afinidad del valle</span>
              <h1 class="quiz-title">${escapeHtml(profile.title)}</h1>
              <p class="quiz-profile-subtitle">${escapeHtml(profile.subtitle)}</p>
            </div>
            <button type="button" class="cc-back-btn" data-quiz-action="exit-menu">
              <span aria-hidden="true">←</span>
              <span>Menú</span>
            </button>
          </header>

          <div class="quiz-reveal-status-row">
            <span class="quiz-reveal-instruction" data-quiz-reveal-instruction>
              ${
                allRevealed
                  ? 'Has descubierto a tus 5 viajeros recomendados. Elige el que más resuene contigo.'
                  : 'Haz clic en cada carta boca abajo para descubrir tus 5 viajeros recomendados.'
              }
            </span>
            <span class="quiz-reveal-counter" data-quiz-reveal-counter>
              ${revealedCount} / ${totalCards} descubiertos
            </span>
          </div>

          <section class="quiz-cards-row" role="group" aria-label="Las 5 especies recomendadas">
            ${cardsHtml}
          </section>

          <section class="cc-panel quiz-dossier-panel" data-quiz-dossier aria-live="polite">
            <span class="corner-dot corner-tl" aria-hidden="true"></span>
            <span class="corner-dot corner-tr" aria-hidden="true"></span>
            <span class="corner-dot corner-bl" aria-hidden="true"></span>
            <span class="corner-dot corner-br" aria-hidden="true"></span>
            <div class="quiz-dossier-body" data-quiz-dossier-body></div>
          </section>

          <footer class="quiz-other-footer ${allRevealed ? 'is-visible' : ''}" data-quiz-other-footer>
            <button
              type="button"
              class="quiz-other-btn"
              data-quiz-action="choose-other"
              ${allRevealed ? '' : 'disabled tabindex="-1"'}
            >
              Elegir otro personaje
            </button>
          </footer>
        </div>

        <div class="quiz-modal-backdrop hidden" data-quiz-confirm-modal role="dialog" aria-modal="true" aria-labelledby="quiz-abandon-title">
          <div class="cc-panel quiz-modal-card">
            <span class="corner-dot corner-tl" aria-hidden="true"></span>
            <span class="corner-dot corner-tr" aria-hidden="true"></span>
            <span class="corner-dot corner-bl" aria-hidden="true"></span>
            <span class="corner-dot corner-br" aria-hidden="true"></span>
            <span class="cc-kicker">✦ Aviso del Valle</span>
            <h2 id="quiz-abandon-title" class="quiz-modal-title">¿Volver al menú principal?</h2>
            <p class="quiz-modal-body">
              Estás por abandonar el test para descubrir a tu personaje ideal, ¿estás seguro?
            </p>
            <div class="quiz-modal-actions">
              <button type="button" class="cc-back-btn quiz-modal-leave" data-quiz-action="confirm-exit">
                Sí, volver al menú
              </button>
              <button type="button" class="menu-btn menu-btn-primary quiz-modal-stay" data-quiz-action="cancel-exit">
                <span class="menu-btn-marker" aria-hidden="true">✦</span>
                <span class="menu-btn-text">Quedarme aquí</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindResultsEvents();
    this.syncDossierPanel();
  }

  private renderMysteryCardHtml(rec: QuizSpeciesRecommendation, idx: number): string {
    const species = rec.species;
    const isFlipped = this.revealedIds.has(species.id);
    const isActive = isFlipped && this.inspectedSpeciesId === species.id;
    const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
    const rankLabel = rec.rank === 1 ? '✦ Afinidad #1' : `Afinidad #${rec.rank}`;

    return `
      <button
        type="button"
        class="quiz-card-3d ${isFlipped ? 'is-flipped' : ''} ${isActive ? 'is-active' : ''}"
        data-quiz-card="${escapeHtml(species.id)}"
        aria-pressed="${isActive}"
        aria-label="${
          isFlipped
            ? `${escapeHtml(species.latinName)} (${escapeHtml(species.commonName)}), ${rec.affinityPercent}% de afinidad`
            : `Carta misteriosa ${roman}, haz clic para descubrir`
        }"
        style="--species-accent: ${species.accentColor}"
      >
        <span class="quiz-card-inner">
          <span class="quiz-card-face quiz-card-back" aria-hidden="${isFlipped}">
            <span class="quiz-card-back-frame">
              <span class="quiz-card-roman">${roman}</span>
              <svg class="quiz-card-crest" viewBox="0 0 24 24" width="34" height="34" shape-rendering="crispEdges">
                <rect x="10" y="2" width="4" height="2" fill="#f3c784" />
                <rect x="8" y="4" width="8" height="2" fill="#9c6a43" />
                <rect x="7" y="6" width="10" height="10" rx="1" fill="#3a251c" />
                <rect x="9" y="7" width="6" height="8" fill="#ffd88a" />
                <rect x="11" y="9" width="2" height="4" fill="#fff8ea" />
                <rect x="6" y="16" width="12" height="2" fill="#9c6a43" />
                <rect x="8" y="18" width="8" height="2" fill="#3a251c" />
              </svg>
              <span class="quiz-card-back-hint">Descubrir</span>
            </span>
          </span>

          <span class="quiz-card-face quiz-card-front" aria-hidden="${!isFlipped}">
            <span class="quiz-card-rank ${rec.rank === 1 ? 'is-top' : ''}">${rankLabel}</span>
            <span class="quiz-card-thumb">
              <img
                src="${escapeHtml(species.portraitUrl ?? '')}"
                alt="${escapeHtml(species.latinName)}"
                width="92"
                height="92"
                draggable="false"
              />
            </span>
            <span class="quiz-card-names">
              <span class="quiz-card-latin">${escapeHtml(species.latinName)}</span>
              <span class="quiz-card-common">${escapeHtml(species.commonName)}</span>
            </span>
            <span class="quiz-card-affinity">${rec.affinityPercent}% afín</span>
          </span>
        </span>
      </button>
    `;
  }

  private bindResultsEvents(): void {
    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="retake"]')
      ?.addEventListener('click', () => {
        void runScreenTransition(() => {
          if (this.disposed) return;
          this.questionIndex = 0;
          this.revealedIds.clear();
          this.inspectedSpeciesId = null;
          this.phase = 'questions';
          this.renderCurrentPhase();
        });
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="exit-menu"]')
      ?.addEventListener('click', () => this.openAbandonModal());

    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="cancel-exit"]')
      ?.addEventListener('click', () => this.closeAbandonModal());

    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="confirm-exit"]')
      ?.addEventListener('click', () => {
        this.closeAbandonModal();
        this.onExitToTitle();
      });

    this.root
      .querySelector<HTMLElement>('[data-quiz-confirm-modal]')
      ?.addEventListener('click', (event) => {
        if (event.target === event.currentTarget) {
          this.closeAbandonModal();
        }
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-quiz-action="choose-other"]')
      ?.addEventListener('click', () => {
        if (!this.evaluation || this.revealedIds.size < this.evaluation.recommendations.length) {
          return;
        }
        this.onChooseOtherSpecies(this.getSnapshot());
      });

    this.root.querySelectorAll<HTMLButtonElement>('[data-quiz-card]').forEach((cardBtn) => {
      cardBtn.addEventListener('click', () => {
        const speciesId = cardBtn.dataset.quizCard;
        if (!speciesId || !this.evaluation) return;
        this.handleCardClick(speciesId);
      });
    });
  }

  private handleCardClick(speciesId: string): void {
    if (!this.evaluation) return;
    const rec = this.evaluation.recommendations.find((item) => item.species.id === speciesId);
    if (!rec) return;

    const wasAlreadyFlipped = this.revealedIds.has(speciesId);
    if (!wasAlreadyFlipped) {
      this.revealedIds.add(speciesId);
      getAudioEngine().playSfx('sfx_carta_voltear');
    } else {
      getAudioEngine().playSfx('sfx_ui_click');
    }
    this.inspectedSpeciesId = speciesId;

    // Actualizamos estados visuales de las 5 cartas sin reconstruirlas (conserva la animación 3D!)
    this.root.querySelectorAll<HTMLButtonElement>('[data-quiz-card]').forEach((btn) => {
      const id = btn.dataset.quizCard ?? '';
      const flipped = this.revealedIds.has(id);
      const active = flipped && id === this.inspectedSpeciesId;
      btn.classList.toggle('is-flipped', flipped);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      const backFace = btn.querySelector('.quiz-card-back');
      const frontFace = btn.querySelector('.quiz-card-front');
      backFace?.setAttribute('aria-hidden', String(flipped));
      frontFace?.setAttribute('aria-hidden', String(!flipped));
      if (flipped && id === speciesId) {
        btn.setAttribute(
          'aria-label',
          `${rec.species.latinName} (${rec.species.commonName}), ${rec.affinityPercent}% de afinidad`
        );
      }
    });

    const totalCards = this.evaluation.recommendations.length;
    const revealedCount = this.revealedIds.size;
    const allRevealed = revealedCount >= totalCards;

    const counterEl = this.root.querySelector<HTMLElement>('[data-quiz-reveal-counter]');
    if (counterEl) {
      counterEl.textContent = `${revealedCount} / ${totalCards} descubiertos`;
    }

    const instructionEl = this.root.querySelector<HTMLElement>('[data-quiz-reveal-instruction]');
    if (instructionEl && allRevealed) {
      instructionEl.textContent =
        'Has descubierto a tus 5 viajeros recomendados. Elige el que más resuene contigo.';
    }

    if (allRevealed) {
      const otherFooter = this.root.querySelector<HTMLElement>('[data-quiz-other-footer]');
      const otherBtn = this.root.querySelector<HTMLButtonElement>('[data-quiz-action="choose-other"]');
      otherFooter?.classList.add('is-visible');
      if (otherBtn) {
        otherBtn.disabled = false;
        otherBtn.removeAttribute('tabindex');
      }
    }

    this.syncDossierPanel();
  }

  private syncDossierPanel(): void {
    const bodyEl = this.root.querySelector<HTMLElement>('[data-quiz-dossier-body]');
    if (!bodyEl || !this.evaluation) return;

    const activeRec = this.inspectedSpeciesId
      ? this.evaluation.recommendations.find((r) => r.species.id === this.inspectedSpeciesId) ?? null
      : null;

    if (!activeRec) {
      this.disposeSpritePreview();
      bodyEl.innerHTML = `
        <div class="quiz-dossier-empty">
          <span class="quiz-dossier-empty-icon" aria-hidden="true">✦</span>
          <p class="quiz-dossier-empty-title">Cinco viajeros esperan ser descubiertos</p>
          <p class="quiz-dossier-empty-sub">
            Haz clic sobre una carta boca abajo para revelarla y ver su historia, vista animada y sus 8 atributos base.
          </p>
        </div>
      `;
      return;
    }

    const species = activeRec.species;
    const highlightLabels = activeRec.highlightStats.map((key) => getStatLabel(key)).join(' · ');

    const statsHtml = CHARACTER_STAT_LIST.map((stat) => {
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

    this.disposeSpritePreview();
    bodyEl.innerHTML = `
      <div class="quiz-dossier-layout">
        <div class="quiz-dossier-left">
          <div class="cc-pedestal-wrap">
            <canvas
              class="cc-preview-canvas"
              data-quiz-preview-canvas
              width="192"
              height="192"
              aria-label="Vista previa animada de ${escapeHtml(species.latinName)}"
            ></canvas>
            <div class="cc-stage-controls">
              <button type="button" class="cc-mini-btn is-active" data-quiz-dir="front">Frente</button>
              <button type="button" class="cc-mini-btn" data-quiz-dir="side">Perfil</button>
              <button type="button" class="cc-mini-btn" data-quiz-dir="back">Espalda</button>
              <button type="button" class="cc-mini-btn cc-mini-btn-accent is-active" data-quiz-walk>
                ❚❚ Quieto
              </button>
            </div>
          </div>

          <div class="quiz-dossier-identity">
            <div class="quiz-dossier-badges">
              <span class="quiz-dossier-rank-pill">${
                activeRec.rank === 1 ? '✦ Afinidad #1' : `Afinidad #${activeRec.rank}`
              } · ${activeRec.affinityPercent}%</span>
              <span class="quiz-dossier-strength-pill">Destaca en: ${escapeHtml(highlightLabels)}</span>
            </div>
            <div class="cc-species-heading">
              <strong class="quiz-dossier-latin">${escapeHtml(species.latinName)}</strong>
              <span class="cc-preview-common">${escapeHtml(species.commonName)}</span>
            </div>
            <span class="cc-preview-archetype">${escapeHtml(species.archetype)}</span>
            <p class="cc-preview-desc">${escapeHtml(species.description)}</p>
          </div>
        </div>

        <div class="quiz-dossier-right">
          <div class="cc-stats-header">
            <span class="cc-stats-title">Atributos base</span>
            <span class="cc-stats-budget">${CHARACTER_STAT_BUDGET} pts · Fijos por especie</span>
          </div>
          <div class="cc-stats-grid">
            ${statsHtml}
          </div>
          <div class="quiz-dossier-cta">
            <button
              type="button"
              class="menu-btn menu-btn-primary cc-confirm-btn"
              data-quiz-action="pick-active"
            >
              <span class="menu-btn-marker" aria-hidden="true">✦</span>
              <span class="menu-btn-text">Elegir a ${escapeHtml(species.latinName)} y continuar</span>
            </button>
          </div>
        </div>
      </div>
    `;

    const canvas = bodyEl.querySelector<HTMLCanvasElement>('[data-quiz-preview-canvas]');
    if (canvas) {
      this.spritePreview = new CharacterSpritePreview(canvas);
      if (species.spriteSheetUrl) {
        this.spritePreview.setSpriteSheet(species.spriteSheetUrl);
      }
    }

    const dirButtons = Array.from(bodyEl.querySelectorAll<HTMLButtonElement>('[data-quiz-dir]'));
    dirButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.dataset.quizDir as PreviewDirection | undefined;
        if (!dir || !this.spritePreview) return;
        this.spritePreview.setDirection(dir);
        dirButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    const walkBtn = bodyEl.querySelector<HTMLButtonElement>('[data-quiz-walk]');
    walkBtn?.addEventListener('click', () => {
      if (!this.spritePreview) return;
      const next = !this.spritePreview.isWalking();
      this.spritePreview.setWalking(next);
      walkBtn.textContent = next ? '❚❚ Quieto' : '▶ Caminar';
      walkBtn.classList.toggle('is-active', next);
    });

    bodyEl
      .querySelector<HTMLButtonElement>('[data-quiz-action="pick-active"]')
      ?.addEventListener('click', () => {
        this.onSelectSpecies(species, this.getSnapshot());
      });
  }
}
