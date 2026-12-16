import type {
  CharacterNameRegistry,
  CharacterProfileStore,
  PlayerCharacterProfile,
} from '../../core/characters';
import { runScreenTransition } from '../common/screen-transition';
import { CharacterCreatorView, type CharacterCreatorMode } from './character-creator.view';
import { TravelerQuizView, type TravelerQuizSnapshot } from './traveler-quiz.view';

export interface CharacterOnboardingOptions {
  root: HTMLElement;
  nameRegistry?: CharacterNameRegistry;
  profileStore?: CharacterProfileStore;
  persistProfileLocally?: boolean;
  onExitToTitle: () => void;
  onConfirm: (profile: PlayerCharacterProfile) => Promise<string | null | void> | void;
}

/**
 * Orquestador del flujo de "Iniciar aventura" (`T-029`):
 * 1) Test del Viajero (5 preguntas -> 5 cartas boca abajo revelables una por una)
 * 2) Al elegir una de las 5 cartas -> Pantalla de Nombre y Género (`identity-only`)
 * 3) Al revelar las 5 cartas y pulsar "Elegir otro personaje" -> Menú completo
 *    preservado de "Crea tu Viajero" (`full`) con todas las especies disponibles.
 * Todas las transiciones entre pantallas aplican el oscurecimiento suave cálido.
 */
export class CharacterOnboardingController {
  private readonly root: HTMLElement;
  private readonly nameRegistry?: CharacterNameRegistry;
  private readonly profileStore?: CharacterProfileStore;
  private readonly persistProfileLocally?: boolean;
  private readonly onExitToTitle: () => void;
  private readonly onConfirm: (
    profile: PlayerCharacterProfile
  ) => Promise<string | null | void> | void;

  private activeView: { dispose(): void } | null = null;
  private lastQuizSnapshot: TravelerQuizSnapshot | undefined;
  private disposed = false;

  constructor(options: CharacterOnboardingOptions) {
    this.root = options.root;
    this.nameRegistry = options.nameRegistry;
    this.profileStore = options.profileStore;
    this.persistProfileLocally = options.persistProfileLocally;
    this.onExitToTitle = options.onExitToTitle;
    this.onConfirm = options.onConfirm;

    this.mountQuiz('questions');
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeActiveView();
    this.root.innerHTML = '';
  }

  private disposeActiveView(): void {
    if (this.activeView) {
      this.activeView.dispose();
      this.activeView = null;
    }
  }

  private mountQuiz(phase: 'questions' | 'results'): void {
    if (this.disposed) return;
    this.disposeActiveView();

    this.activeView = new TravelerQuizView({
      root: this.root,
      initialPhase: phase,
      initialSnapshot: this.lastQuizSnapshot,
      onExitToTitle: () => {
        this.onExitToTitle();
      },
      onSelectSpecies: (species, snapshot) => {
        this.lastQuizSnapshot = snapshot;
        void runScreenTransition(() => {
          this.mountCreator('identity-only', species.id);
        });
      },
      onChooseOtherSpecies: (snapshot) => {
        this.lastQuizSnapshot = snapshot;
        void runScreenTransition(() => {
          this.mountCreator('full', snapshot.inspectedSpeciesId ?? undefined);
        });
      },
    });
  }

  private mountCreator(mode: CharacterCreatorMode, initialSpeciesId?: string): void {
    if (this.disposed) return;
    this.disposeActiveView();

    this.activeView = new CharacterCreatorView({
      root: this.root,
      nameRegistry: this.nameRegistry,
      profileStore: this.profileStore,
      persistProfileLocally: this.persistProfileLocally,
      mode,
      initialSpeciesId,
      backLabel: 'Volver a mis 5 resultados',
      onBack: () => {
        void runScreenTransition(() => {
          this.mountQuiz('results');
        });
      },
      onConfirm: (profile) => this.onConfirm(profile),
    });
  }
}
