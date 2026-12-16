import {
  CHARACTER_STAT_LIST,
  MAX_QUIZ_RECOMMENDATIONS,
  MAX_QUIZ_WEIGHT,
  MIN_QUIZ_RECOMMENDATIONS,
  MIN_QUIZ_WEIGHT,
  analyzeTravelerQuizOutcomes,
  cloneTravelerQuizConfig,
  evaluateTravelerQuiz,
  getTravelerQuizConfig,
  validateTravelerQuizConfig,
  type CharacterStatKey,
  type QuizOption,
  type QuizOutcomeAnalysis,
  type QuizProfileCopy,
  type QuizQuestion,
  type TravelerQuizConfig,
} from '../../core/characters';
import { DevQuizRepository, downloadQuizConfigJson } from './dev-quiz-repository';

export interface DevQuizViewOptions {
  root: HTMLElement;
  onBackToLauncher: () => void;
  onExitToTitle: () => void;
  onTestQuizLive?: () => void;
}

type DevQuizTab = 'questions' | 'outcomes' | 'simulator';

interface MutableQuizOption {
  id: string;
  label: string;
  hint: string;
  weights: Partial<Record<CharacterStatKey, number>>;
}

interface MutableQuizQuestion {
  id: string;
  chapter: string;
  prompt: string;
  options: MutableQuizOption[];
}

interface MutableQuizConfig {
  recommendationCount: number;
  profiles: Record<CharacterStatKey, { title: string; subtitle: string }>;
  questions: MutableQuizQuestion[];
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toMutableConfig(src: TravelerQuizConfig): MutableQuizConfig {
  const cloned = cloneTravelerQuizConfig(src);
  const profiles = {} as Record<CharacterStatKey, { title: string; subtitle: string }>;
  for (const meta of CHARACTER_STAT_LIST) {
    const p: QuizProfileCopy = cloned.profiles[meta.key];
    profiles[meta.key] = { title: p.title, subtitle: p.subtitle };
  }
  return {
    recommendationCount: cloned.recommendationCount,
    profiles,
    questions: cloned.questions.map((q: QuizQuestion) => ({
      id: q.id,
      chapter: q.chapter,
      prompt: q.prompt,
      options: q.options.map((opt: QuizOption) => ({
        id: opt.id,
        label: opt.label,
        hint: opt.hint,
        weights: { ...opt.weights },
      })),
    })),
  };
}

/**
 * Editor y Simulador del Test del Viajero (EXCLUSIVO DE DESARROLLO · `import.meta.env.DEV`):
 * permite editar preguntas, opciones, pesos por atributo y textos de perfiles,
 * analizar el 100 % de combinaciones y resultados posibles por especie y arquetipo,
 * simular caminos en vivo y guardar directo en `src/core/characters/quiz-data.json`.
 */
export class DevQuizView {
  private readonly root: HTMLElement;
  private readonly repo: DevQuizRepository;
  private readonly onBackToLauncher: () => void;
  private readonly onExitToTitle: () => void;
  private readonly onTestQuizLive?: () => void;

  private config: MutableQuizConfig;
  private activeTab: DevQuizTab = 'questions';
  private selectedQuestionIndex = 0;
  private simAnswers: Record<string, string> = {};
  private dirty = false;
  private isSaving = false;
  private toast: { kind: 'ok' | 'error' | 'info'; message: string } | null = null;
  private cachedAnalysis: QuizOutcomeAnalysis | null = null;
  private disposed = false;

  constructor(options: DevQuizViewOptions) {
    this.root = options.root;
    this.repo = new DevQuizRepository();
    this.onBackToLauncher = options.onBackToLauncher;
    this.onExitToTitle = options.onExitToTitle;
    this.onTestQuizLive = options.onTestQuizLive;

    this.config = toMutableConfig(getTravelerQuizConfig());
    this.ensureValidSimAnswers();

    window.addEventListener('keydown', this.handleKeyDown);
    this.render();
    void this.loadFromDisk();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.root.innerHTML = '';
  }

  private async loadFromDisk(): Promise<void> {
    const loaded = await this.repo.loadConfig();
    if (this.disposed) return;
    this.config = toMutableConfig(loaded);
    this.selectedQuestionIndex = Math.min(
      this.selectedQuestionIndex,
      Math.max(0, this.config.questions.length - 1)
    );
    this.cachedAnalysis = null;
    this.ensureValidSimAnswers();
    this.dirty = false;
    this.render();
  }

  private ensureValidSimAnswers(): void {
    const next: Record<string, string> = {};
    for (const q of this.config.questions) {
      const existing = this.simAnswers[q.id];
      const valid = q.options.some((opt) => opt.id === existing);
      if (valid) {
        next[q.id] = existing;
      } else if (q.options[0]) {
        next[q.id] = q.options[0].id;
      }
    }
    this.simAnswers = next;
  }

  private markDirty(): void {
    this.dirty = true;
    this.cachedAnalysis = null;
    this.toast = null;
  }

  private getAnalysis(): QuizOutcomeAnalysis {
    if (!this.cachedAnalysis) {
      this.cachedAnalysis = analyzeTravelerQuizOutcomes({ config: this.config });
    }
    return this.cachedAnalysis;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void this.handleSave();
    }
  };

  private async handleSave(): Promise<void> {
    if (this.isSaving) return;
    this.isSaving = true;
    this.render();

    const outcome = await this.repo.saveConfig(this.config);
    if (this.disposed) return;
    this.isSaving = false;

    if (!outcome.ok) {
      this.toast = { kind: 'error', message: outcome.error };
      this.render();
      return;
    }

    this.config = toMutableConfig(outcome.quiz);
    this.cachedAnalysis = null;
    this.dirty = false;
    this.toast = {
      kind: 'ok',
      message: outcome.persistedToDisk
        ? '✓ Guardado en src/core/characters/quiz-data.json'
        : '✓ Aplicado en memoria (servidor dev sin disco). Usa Exportar JSON para descargar.',
    };
    this.render();
  }

  private render(): void {
    const validation = validateTravelerQuizConfig(this.config);
    const totalCombos = this.config.questions.reduce(
      (acc, q) => acc * Math.max(1, q.options.length),
      this.config.questions.length > 0 ? 1 : 0
    );

    const toastHtml = this.toast
      ? `<div class="dev-char-toast is-${this.toast.kind}" role="status">${escapeHtml(this.toast.message)}</div>`
      : '';
    const validationBannerHtml = !validation.valid
      ? `<div class="dev-char-alert" role="alert">⚠ ${escapeHtml(validation.errors[0])}</div>`
      : '';

    let bodyHtml = '';
    if (this.activeTab === 'questions') {
      bodyHtml = this.renderQuestionsTab();
    } else if (this.activeTab === 'outcomes') {
      bodyHtml = this.renderOutcomesTab();
    } else {
      bodyHtml = this.renderSimulatorTab();
    }

    this.root.innerHTML = `
      <div class="dev-chars-screen dev-quiz-screen">
        <header class="dev-chars-topbar">
          <div class="dev-chars-topbar-left">
            <button type="button" class="dev-hud-btn dev-hud-btn-back" data-dq-action="back-launcher" title="Volver al Centro de Desarrollador">
              <span aria-hidden="true">←</span>
              <span>Centro Dev</span>
            </button>
            <button type="button" class="dev-hud-btn" data-dq-action="exit-title" title="Volver al menú principal de Kimawen">
              <span>Menú</span>
            </button>
            <div class="dev-chars-heading">
              <span class="dev-launcher-badge">📜 Solo DEV · quiz-data.json</span>
              <h1>Editor y Resultados del Test del Viajero</h1>
            </div>
          </div>

          <div class="dev-chars-topbar-actions">
            ${this.dirty ? '<span class="dev-quiz-dirty-pill">● Sin guardar</span>' : ''}
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-dq-action="test-live"
              title="Guardar en memoria y abrir el Test real como jugador"
            >
              <span aria-hidden="true">▶</span>
              <span>Probar Test</span>
            </button>
            <button
              type="button"
              class="dev-hud-btn"
              data-dq-action="export"
              title="Descargar quiz-data.json"
            >
              <span aria-hidden="true">↓</span>
              <span>Exportar JSON</span>
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-primary"
              data-dq-action="save"
              ${this.isSaving || !validation.valid ? 'disabled' : ''}
              title="Guardar cambios en src/core/characters/quiz-data.json (Ctrl+S)"
            >
              <span aria-hidden="true">💾</span>
              <span>${this.isSaving ? 'Guardando...' : 'Guardar en disco'}</span>
            </button>
          </div>
        </header>

        ${toastHtml}
        ${validationBannerHtml}

        <nav class="dev-quiz-tabs" role="tablist" aria-label="Secciones del Editor del Test">
          <button
            type="button"
            role="tab"
            class="dev-quiz-tab ${this.activeTab === 'questions' ? 'is-active' : ''}"
            data-dq-tab="questions"
            aria-selected="${this.activeTab === 'questions'}"
          >
            📝 Preguntas y Opciones (${this.config.questions.length})
          </button>
          <button
            type="button"
            role="tab"
            class="dev-quiz-tab ${this.activeTab === 'outcomes' ? 'is-active' : ''}"
            data-dq-tab="outcomes"
            aria-selected="${this.activeTab === 'outcomes'}"
          >
            📊 Resultados Posibles (${totalCombos.toLocaleString('es-AR')} caminos)
          </button>
          <button
            type="button"
            role="tab"
            class="dev-quiz-tab ${this.activeTab === 'simulator' ? 'is-active' : ''}"
            data-dq-tab="simulator"
            aria-selected="${this.activeTab === 'simulator'}"
          >
            🧪 Simulador en Vivo
          </button>
        </nav>

        <main class="dev-quiz-main">
          ${bodyHtml}
        </main>
      </div>
    `;

    this.bindEvents();
  }

  // =========================================================================
  // TAB 1 · PREGUNTAS Y OPCIONES
  // =========================================================================

  private renderQuestionsTab(): string {
    const selectedQ = this.config.questions[this.selectedQuestionIndex];
    const sidebarItemsHtml = this.config.questions
      .map((q, idx) => {
        const isSelected = idx === this.selectedQuestionIndex;
        return `
          <div class="dev-quiz-q-item ${isSelected ? 'is-selected' : ''}">
            <button type="button" class="dev-quiz-q-select" data-dq-select-q="${idx}">
              <span class="dev-quiz-q-num">P${idx + 1}</span>
              <span class="dev-quiz-q-meta">
                <strong>${escapeHtml(q.chapter || '(Sin capítulo)')}</strong>
                <span>${q.options.length} opciones · ${escapeHtml(q.id)}</span>
              </span>
            </button>
            <div class="dev-quiz-q-order">
              <button type="button" class="dev-mini-btn" data-dq-move-q="${idx}:-1" ${idx === 0 ? 'disabled' : ''} title="Subir">↑</button>
              <button type="button" class="dev-mini-btn" data-dq-move-q="${idx}:1" ${idx === this.config.questions.length - 1 ? 'disabled' : ''} title="Bajar">↓</button>
            </div>
          </div>
        `;
      })
      .join('');

    const editorHtml = selectedQ ? this.renderQuestionEditor(selectedQ, this.selectedQuestionIndex) : '';

    return `
      <div class="dev-chars-layout dev-quiz-layout">
        <aside class="dev-chars-sidebar">
          <div class="dev-chars-sidebar-head">
            <div class="dev-chars-sidebar-title-row">
              <span>Preguntas del Test</span>
              <button type="button" class="dev-mini-btn dev-btn-primary" data-dq-action="add-question">
                + Nueva
              </button>
            </div>
            <label class="dev-quiz-count-control">
              <span>Cartas recomendadas:</span>
              <div class="dev-quiz-stepper">
                <button
                  type="button"
                  class="dev-mini-btn"
                  data-dq-rec-delta="-1"
                  ${this.config.recommendationCount <= MIN_QUIZ_RECOMMENDATIONS ? 'disabled' : ''}
                >−</button>
                <strong>${this.config.recommendationCount}</strong>
                <button
                  type="button"
                  class="dev-mini-btn"
                  data-dq-rec-delta="1"
                  ${this.config.recommendationCount >= MAX_QUIZ_RECOMMENDATIONS ? 'disabled' : ''}
                >+</button>
              </div>
            </label>
          </div>

          <div class="dev-quiz-q-list">
            ${sidebarItemsHtml}
          </div>
        </aside>

        <section class="dev-quiz-editor-panel">
          ${editorHtml}
        </section>
      </div>
    `;
  }

  private renderQuestionEditor(question: MutableQuizQuestion, qIdx: number): string {
    const optionsHtml = question.options
      .map((opt, optIdx) => {
        const statPillsHtml = CHARACTER_STAT_LIST.map((meta) => {
          const val = opt.weights[meta.key] ?? 0;
          return `
            <div class="dev-quiz-weight-cell ${val > 0 ? 'is-positive' : ''}" title="${escapeHtml(meta.label)}: ${escapeHtml(meta.description)}">
              <span class="dev-quiz-weight-key">${meta.shortLabel}</span>
              <div class="dev-quiz-weight-controls">
                <button
                  type="button"
                  class="dev-quiz-w-btn"
                  data-dq-weight="${optIdx}:${meta.key}:-1"
                  ${val <= MIN_QUIZ_WEIGHT ? 'disabled' : ''}
                  aria-label="Restar ${meta.label}"
                >−</button>
                <span class="dev-quiz-w-val">${val}</span>
                <button
                  type="button"
                  class="dev-quiz-w-btn"
                  data-dq-weight="${optIdx}:${meta.key}:1"
                  ${val >= MAX_QUIZ_WEIGHT ? 'disabled' : ''}
                  aria-label="Sumar ${meta.label}"
                >+</button>
              </div>
            </div>
          `;
        }).join('');

        return `
          <article class="dev-quiz-opt-card">
            <header class="dev-quiz-opt-header">
              <span class="dev-quiz-opt-badge">Opción ${OPTION_LETTERS[optIdx] ?? optIdx + 1} · <code>${escapeHtml(opt.id)}</code></span>
              <button
                type="button"
                class="dev-mini-btn dev-mini-btn-danger"
                data-dq-delete-opt="${optIdx}"
                ${question.options.length <= 2 ? 'disabled title="Mínimo 2 opciones por pregunta"' : 'title="Eliminar opción"'}
              >
                🗑 Eliminar
              </button>
            </header>

            <div class="dev-quiz-opt-fields">
              <label class="dev-quiz-field">
                <span>Texto de la opción</span>
                <input
                  type="text"
                  class="dev-quiz-input"
                  data-dq-opt-field="${optIdx}:label"
                  value="${escapeHtml(opt.label)}"
                  maxlength="140"
                />
              </label>
              <label class="dev-quiz-field">
                <span>Pista / subtítulo breve</span>
                <input
                  type="text"
                  class="dev-quiz-input"
                  data-dq-opt-field="${optIdx}:hint"
                  value="${escapeHtml(opt.hint)}"
                  maxlength="120"
                />
              </label>
            </div>

            <div class="dev-quiz-weights-block">
              <span class="dev-quiz-weights-title">Pesos por atributo (${MIN_QUIZ_WEIGHT}..${MAX_QUIZ_WEIGHT})</span>
              <div class="dev-quiz-weights-grid">
                ${statPillsHtml}
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    return `
      <div class="dev-quiz-q-card">
        <header class="dev-quiz-q-card-head">
          <div>
            <span class="dev-quiz-kicker">Pregunta #${qIdx + 1} · ID: <code>${escapeHtml(question.id)}</code></span>
            <h2>Configuración de pregunta y respuestas</h2>
          </div>
          <button
            type="button"
            class="dev-mini-btn dev-mini-btn-danger"
            data-dq-action="delete-question"
            ${this.config.questions.length <= 1 ? 'disabled title="Debe quedar al menos 1 pregunta"' : ''}
          >
            🗑 Eliminar pregunta
          </button>
        </header>

        <div class="dev-quiz-q-fields">
          <label class="dev-quiz-field">
            <span>Capítulo / etiqueta superior</span>
            <input
              type="text"
              class="dev-quiz-input"
              data-dq-q-field="chapter"
              value="${escapeHtml(question.chapter)}"
              maxlength="70"
            />
          </label>
          <label class="dev-quiz-field">
            <span>Enunciado de la pregunta</span>
            <textarea
              class="dev-quiz-textarea"
              data-dq-q-field="prompt"
              rows="2"
              maxlength="240"
            >${escapeHtml(question.prompt)}</textarea>
          </label>
        </div>

        <div class="dev-quiz-opts-header">
          <h3>Opciones de respuesta (${question.options.length})</h3>
          <button
            type="button"
            class="dev-mini-btn dev-btn-primary"
            data-dq-action="add-option"
            ${question.options.length >= 6 ? 'disabled' : ''}
          >
            + Agregar opción
          </button>
        </div>

        <div class="dev-quiz-opts-list">
          ${optionsHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 2 · RESULTADOS POSIBLES Y BALANCEO
  // =========================================================================

  private renderOutcomesTab(): string {
    const analysis = this.getAnalysis();
    const totalSpecies = analysis.speciesOutcomes.length;
    const reachingTop1 = analysis.speciesOutcomes.filter((s) => s.top1Count > 0).length;
    const reachingTopN = analysis.speciesOutcomes.filter((s) => s.topNCount > 0).length;

    const speciesRowsHtml = analysis.speciesOutcomes
      .map((row) => {
        const statusClass =
          row.top1Count > 0 ? 'is-ok' : row.topNCount > 0 ? 'is-warn' : 'is-dead';
        const statusText =
          row.top1Count > 0
            ? 'Alcanza #1'
            : row.topNCount > 0
              ? `Solo en Top ${analysis.recommendationCount}`
              : 'Nunca sale';

        const topStats = [...CHARACTER_STAT_LIST]
          .sort((a, b) => row.species.baseStats[b.key] - row.species.baseStats[a.key])
          .slice(0, 2)
          .map((m) => `${m.shortLabel} ${row.species.baseStats[m.key]}`)
          .join(' · ');

        return `
          <div class="dev-quiz-outcome-row">
            <div class="dev-quiz-outcome-species">
              <img
                src="${escapeHtml(row.species.portraitUrl ?? '')}"
                alt="${escapeHtml(row.species.latinName)}"
                width="42"
                height="42"
                draggable="false"
              />
              <div>
                <strong>${escapeHtml(row.species.latinName)}</strong>
                <span>${escapeHtml(row.species.commonName)} · ${topStats}</span>
              </div>
            </div>

            <div class="dev-quiz-outcome-metric">
              <div class="dev-quiz-metric-head">
                <span>#1 Afinidad</span>
                <strong>${row.top1Percent}% (${row.top1Count})</strong>
              </div>
              <div class="dev-quiz-bar-track">
                <div class="dev-quiz-bar-fill is-primary" style="width: ${Math.min(100, row.top1Percent * 2.5)}%"></div>
              </div>
            </div>

            <div class="dev-quiz-outcome-metric">
              <div class="dev-quiz-metric-head">
                <span>En Top ${analysis.recommendationCount}</span>
                <strong>${row.topNPercent}% (${row.topNCount})</strong>
              </div>
              <div class="dev-quiz-bar-track">
                <div class="dev-quiz-bar-fill is-secondary" style="width: ${Math.min(100, row.topNPercent)}%"></div>
              </div>
            </div>

            <div class="dev-quiz-outcome-actions">
              <span class="dev-quiz-status-pill ${statusClass}">${statusText}</span>
              ${
                row.sampleTop1Answers
                  ? `<button type="button" class="dev-mini-btn" data-dq-load-sample="${escapeHtml(row.species.id)}" title="Cargar en el Simulador una combinación que da esta especie como #1">🧪 Ver camino #1</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    const profilesHtml = analysis.profileOutcomes
      .map((prof) => {
        const meta = CHARACTER_STAT_LIST.find((m) => m.key === prof.statKey)!;
        const copy = this.config.profiles[prof.statKey];
        return `
          <div class="dev-quiz-profile-card">
            <div class="dev-quiz-profile-top">
              <span class="dev-quiz-profile-stat">${meta.shortLabel} · ${escapeHtml(meta.label)}</span>
              <span class="dev-quiz-profile-pct">${prof.percent}% (${prof.count} caminos)</span>
            </div>
            <div class="dev-quiz-bar-track">
              <div class="dev-quiz-bar-fill is-primary" style="width: ${Math.min(100, prof.percent * 2)}%"></div>
            </div>
            <input
              type="text"
              class="dev-quiz-input dev-quiz-profile-input"
              data-dq-profile-field="${prof.statKey}:title"
              value="${escapeHtml(copy.title)}"
              maxlength="60"
              aria-label="Título de perfil para ${meta.label}"
            />
            <input
              type="text"
              class="dev-quiz-input dev-quiz-profile-sub"
              data-dq-profile-field="${prof.statKey}:subtitle"
              value="${escapeHtml(copy.subtitle)}"
              maxlength="160"
              aria-label="Subtítulo de perfil para ${meta.label}"
            />
          </div>
        `;
      })
      .join('');

    return `
      <div class="dev-quiz-outcomes-wrap">
        <section class="dev-quiz-kpi-row">
          <div class="dev-quiz-kpi-card">
            <span class="dev-quiz-kpi-label">Combinaciones evaluadas</span>
            <strong class="dev-quiz-kpi-value">${analysis.evaluatedCombinations.toLocaleString('es-AR')}</strong>
            <span class="dev-quiz-kpi-sub">${
              analysis.sampled
                ? `Muestra de ${analysis.totalCombinations.toLocaleString('es-AR')} totales`
                : '100 % exacto (todas las rutas posibles)'
            }</span>
          </div>
          <div class="dev-quiz-kpi-card">
            <span class="dev-quiz-kpi-label">Especies que alcanzan #1</span>
            <strong class="dev-quiz-kpi-value">${reachingTop1} / ${totalSpecies}</strong>
            <span class="dev-quiz-kpi-sub">Entre los híbridos jugables activos</span>
          </div>
          <div class="dev-quiz-kpi-card">
            <span class="dev-quiz-kpi-label">Cobertura en Top ${analysis.recommendationCount}</span>
            <strong class="dev-quiz-kpi-value">${reachingTopN} / ${totalSpecies}</strong>
            <span class="dev-quiz-kpi-sub">${
              reachingTopN === totalSpecies
                ? '✓ Todas las especies jugables pueden aparecer'
                : '⚠ Hay especies que nunca salen en el Top'
            }</span>
          </div>
        </section>

        <section class="dev-quiz-section-card">
          <header class="dev-quiz-section-head">
            <div>
              <h2>Distribución por Especie Jugable (${totalSpecies} activas)</h2>
              <p>Muestra cuántas combinaciones de respuestas recomiendan cada especie como #1 o dentro de las ${analysis.recommendationCount} cartas.</p>
            </div>
          </header>
          <div class="dev-quiz-outcomes-table">
            ${speciesRowsHtml}
          </div>
        </section>

        <section class="dev-quiz-section-card">
          <header class="dev-quiz-section-head">
            <div>
              <h2>Los 8 Perfiles de Personalidad posibles (editables)</h2>
              <p>Se asignan según el atributo dominante acumulado tras responder todas las preguntas.</p>
            </div>
          </header>
          <div class="dev-quiz-profiles-grid">
            ${profilesHtml}
          </div>
        </section>
      </div>
    `;
  }

  // =========================================================================
  // TAB 3 · SIMULADOR EN VIVO
  // =========================================================================

  private renderSimulatorTab(): string {
    this.ensureValidSimAnswers();
    const evaluation = evaluateTravelerQuiz(this.simAnswers, { config: this.config });

    const questionsPickHtml = this.config.questions
      .map((q, qIdx) => {
        const chosenId = this.simAnswers[q.id];
        const optsHtml = q.options
          .map((opt, optIdx) => {
            const active = opt.id === chosenId;
            const weightSummary = CHARACTER_STAT_LIST.filter((m) => (opt.weights[m.key] ?? 0) > 0)
              .map((m) => `${m.shortLabel}+${opt.weights[m.key]}`)
              .join(' ');
            return `
              <button
                type="button"
                class="dev-quiz-sim-opt ${active ? 'is-selected' : ''}"
                data-dq-sim-pick="${escapeHtml(q.id)}:${escapeHtml(opt.id)}"
              >
                <span class="dev-quiz-sim-letter">${OPTION_LETTERS[optIdx] ?? optIdx + 1}</span>
                <span class="dev-quiz-sim-copy">
                  <strong>${escapeHtml(opt.label)}</strong>
                  <span class="dev-quiz-sim-weights">${escapeHtml(weightSummary)}</span>
                </span>
              </button>
            `;
          })
          .join('');

        return `
          <div class="dev-quiz-sim-q">
            <span class="dev-quiz-sim-q-title">P${qIdx + 1} · ${escapeHtml(q.chapter)}</span>
            <p class="dev-quiz-sim-q-prompt">${escapeHtml(q.prompt)}</p>
            <div class="dev-quiz-sim-opts">
              ${optsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    const maxScore = Math.max(
      1,
      ...CHARACTER_STAT_LIST.map((m) => evaluation.statScores[m.key])
    );

    const scoresHtml = CHARACTER_STAT_LIST.map((meta) => {
      const val = evaluation.statScores[meta.key];
      const pct = Math.round((val / maxScore) * 100);
      return `
        <div class="dev-quiz-sim-stat">
          <span>${meta.shortLabel}</span>
          <div class="dev-quiz-bar-track">
            <div class="dev-quiz-bar-fill is-primary" style="width: ${pct}%"></div>
          </div>
          <strong>${val}</strong>
        </div>
      `;
    }).join('');

    const recsHtml = evaluation.recommendations
      .map((rec) => {
        return `
          <div class="dev-quiz-sim-card ${rec.rank === 1 ? 'is-top' : ''}">
            <span class="dev-quiz-sim-rank">#${rec.rank}</span>
            <img
              src="${escapeHtml(rec.species.portraitUrl ?? '')}"
              alt="${escapeHtml(rec.species.latinName)}"
              width="52"
              height="52"
              draggable="false"
            />
            <div class="dev-quiz-sim-card-info">
              <strong>${escapeHtml(rec.species.latinName)}</strong>
              <span>${escapeHtml(rec.species.commonName)} · ${escapeHtml(rec.species.archetype)}</span>
            </div>
            <span class="dev-quiz-sim-pct">${rec.affinityPercent}%</span>
          </div>
        `;
      })
      .join('');

    return `
      <div class="dev-quiz-sim-layout">
        <section class="dev-quiz-section-card dev-quiz-sim-left">
          <header class="dev-quiz-section-head">
            <div>
              <h2>Simular respuestas</h2>
              <p>Tilda una opción por pregunta para comprobar al instante qué perfil y qué ${this.config.recommendationCount} cartas recibe el jugador.</p>
            </div>
            <button type="button" class="dev-mini-btn dev-btn-accent" data-dq-action="sim-random">
              🎲 Aleatorio
            </button>
          </header>
          <div class="dev-quiz-sim-questions">
            ${questionsPickHtml}
          </div>
        </section>

        <aside class="dev-quiz-section-card dev-quiz-sim-right">
          <div class="dev-quiz-sim-profile">
            <span class="dev-quiz-kicker">Perfil resultante</span>
            <h2>${escapeHtml(evaluation.profile.title)}</h2>
            <p>${escapeHtml(evaluation.profile.subtitle)}</p>
          </div>

          <div class="dev-quiz-sim-scores">
            <h3>Puntaje acumulado del test</h3>
            <div class="dev-quiz-sim-scores-grid">
              ${scoresHtml}
            </div>
          </div>

          <div class="dev-quiz-sim-results">
            <h3>Las ${evaluation.recommendations.length} cartas resultantes</h3>
            <div class="dev-quiz-sim-cards">
              ${recsHtml}
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  // =========================================================================
  // EVENTOS
  // =========================================================================

  private bindEvents(): void {
    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="back-launcher"]')
      ?.addEventListener('click', () => this.onBackToLauncher());

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="exit-title"]')
      ?.addEventListener('click', () => this.onExitToTitle());

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="save"]')
      ?.addEventListener('click', () => void this.handleSave());

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="export"]')
      ?.addEventListener('click', () => downloadQuizConfigJson(this.config));

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="test-live"]')
      ?.addEventListener('click', () => {
        const check = validateTravelerQuizConfig(this.config);
        if (!check.valid) {
          this.toast = { kind: 'error', message: check.errors[0] };
          this.render();
          return;
        }
        // Aplicamos en memoria (o guardamos en disco si está dirty) y abrimos el test real
        void this.repo.saveConfig(this.config).then((res) => {
          if (this.disposed) return;
          if (!res.ok) {
            this.toast = { kind: 'error', message: res.error };
            this.render();
            return;
          }
          this.dirty = false;
          this.onTestQuizLive?.();
        });
      });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.dqTab as DevQuizTab | undefined;
        if (!tab || tab === this.activeTab) return;
        this.activeTab = tab;
        this.render();
      });
    });

    // Tab 1: Preguntas
    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-select-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.dqSelectQ);
        if (!Number.isInteger(idx) || idx < 0 || idx >= this.config.questions.length) return;
        this.selectedQuestionIndex = idx;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-move-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idxStr, deltaStr] = (btn.dataset.dqMoveQ ?? '').split(':');
        const idx = Number(idxStr);
        const delta = Number(deltaStr);
        const target = idx + delta;
        if (target < 0 || target >= this.config.questions.length) return;
        const [moved] = this.config.questions.splice(idx, 1);
        this.config.questions.splice(target, 0, moved);
        this.selectedQuestionIndex = target;
        this.markDirty();
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-rec-delta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.dqRecDelta);
        const next = Math.max(
          MIN_QUIZ_RECOMMENDATIONS,
          Math.min(MAX_QUIZ_RECOMMENDATIONS, this.config.recommendationCount + delta)
        );
        if (next === this.config.recommendationCount) return;
        this.config.recommendationCount = next;
        this.markDirty();
        this.render();
      });
    });

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="add-question"]')
      ?.addEventListener('click', () => {
        const num = this.config.questions.length + 1;
        const id = `pregunta-${Date.now().toString(36).slice(-4)}`;
        this.config.questions.push({
          id,
          chapter: `Capítulo ${num}`,
          prompt: 'Nueva situación en el valle. ¿Cómo reaccionas?',
          options: [
            {
              id: `${id}-a`,
              label: 'Primera opción',
              hint: 'Breve descripción de la actitud.',
              weights: { agilidad: 2, energia: 1 },
            },
            {
              id: `${id}-b`,
              label: 'Segunda opción',
              hint: 'Breve descripción de la actitud.',
              weights: { inteligencia: 2, destreza: 1 },
            },
          ],
        });
        this.selectedQuestionIndex = this.config.questions.length - 1;
        this.ensureValidSimAnswers();
        this.markDirty();
        this.render();
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="delete-question"]')
      ?.addEventListener('click', () => {
        if (this.config.questions.length <= 1) return;
        this.config.questions.splice(this.selectedQuestionIndex, 1);
        this.selectedQuestionIndex = Math.min(
          this.selectedQuestionIndex,
          this.config.questions.length - 1
        );
        this.ensureValidSimAnswers();
        this.markDirty();
        this.render();
      });

    const activeQ = this.config.questions[this.selectedQuestionIndex];
    if (activeQ && this.activeTab === 'questions') {
      this.root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-dq-q-field]').forEach((el) => {
        el.addEventListener('input', () => {
          const field = el.dataset.dqQField as 'chapter' | 'prompt';
          activeQ[field] = el.value;
          this.markDirty();
          this.syncSaveButtonState();
        });
      });

      this.root.querySelectorAll<HTMLInputElement>('[data-dq-opt-field]').forEach((el) => {
        el.addEventListener('input', () => {
          const [optIdxStr, field] = (el.dataset.dqOptField ?? '').split(':');
          const opt = activeQ.options[Number(optIdxStr)];
          if (!opt || (field !== 'label' && field !== 'hint')) return;
          opt[field] = el.value;
          this.markDirty();
          this.syncSaveButtonState();
        });
      });

      this.root.querySelectorAll<HTMLButtonElement>('[data-dq-weight]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [optIdxStr, statKey, deltaStr] = (btn.dataset.dqWeight ?? '').split(':');
          const opt = activeQ.options[Number(optIdxStr)];
          const key = statKey as CharacterStatKey;
          const delta = Number(deltaStr);
          if (!opt || !key) return;
          const current = opt.weights[key] ?? 0;
          const next = Math.max(MIN_QUIZ_WEIGHT, Math.min(MAX_QUIZ_WEIGHT, current + delta));
          if (next === current) return;
          if (next === 0) {
            delete opt.weights[key];
          } else {
            opt.weights[key] = next;
          }
          this.markDirty();
          this.render();
        });
      });

      this.root
        .querySelector<HTMLButtonElement>('[data-dq-action="add-option"]')
        ?.addEventListener('click', () => {
          if (activeQ.options.length >= 6) return;
          const idx = activeQ.options.length + 1;
          activeQ.options.push({
            id: `${activeQ.id}-opt-${Date.now().toString(36).slice(-4)}`,
            label: `Nueva opción ${idx}`,
            hint: 'Descripción breve de esta respuesta.',
            weights: { suerte: 2, carisma: 1 },
          });
          this.markDirty();
          this.render();
        });

      this.root.querySelectorAll<HTMLButtonElement>('[data-dq-delete-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (activeQ.options.length <= 2) return;
          const optIdx = Number(btn.dataset.dqDeleteOpt);
          if (!Number.isInteger(optIdx)) return;
          activeQ.options.splice(optIdx, 1);
          this.ensureValidSimAnswers();
          this.markDirty();
          this.render();
        });
      });
    }

    // Tab 2: Resultados y Perfiles
    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-load-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speciesId = btn.dataset.dqLoadSample;
        if (!speciesId) return;
        const found = this.getAnalysis().speciesOutcomes.find(
          (row) => row.species.id === speciesId
        );
        if (!found?.sampleTop1Answers) return;
        this.simAnswers = { ...found.sampleTop1Answers };
        this.activeTab = 'simulator';
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-dq-profile-field]').forEach((el) => {
      el.addEventListener('input', () => {
        const [statKey, field] = (el.dataset.dqProfileField ?? '').split(':');
        const key = statKey as CharacterStatKey;
        if (!this.config.profiles[key] || (field !== 'title' && field !== 'subtitle')) return;
        this.config.profiles[key][field] = el.value;
        this.markDirty();
        this.syncSaveButtonState();
      });
    });

    // Tab 3: Simulador
    this.root.querySelectorAll<HTMLButtonElement>('[data-dq-sim-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.dqSimPick ?? '';
        const sep = raw.indexOf(':');
        if (sep === -1) return;
        const qId = raw.slice(0, sep);
        const optId = raw.slice(sep + 1);
        this.simAnswers[qId] = optId;
        this.render();
      });
    });

    this.root
      .querySelector<HTMLButtonElement>('[data-dq-action="sim-random"]')
      ?.addEventListener('click', () => {
        for (const q of this.config.questions) {
          if (q.options.length === 0) continue;
          const picked = q.options[Math.floor(Math.random() * q.options.length)];
          this.simAnswers[q.id] = picked.id;
        }
        this.render();
      });
  }

  private syncSaveButtonState(): void {
    const check = validateTravelerQuizConfig(this.config);
    const saveBtn = this.root.querySelector<HTMLButtonElement>('[data-dq-action="save"]');
    if (saveBtn) {
      saveBtn.disabled = this.isSaving || !check.valid;
    }
  }
}
