import './styles/tokens.css';
import './styles/base.css';
import './styles/title-screen.css';
import { APP_VERSION, formatAppVersionLabel } from './config/app-version';
import {
  DEFAULT_RELEASE_STATUS_MANIFEST,
  type ReleaseStatusManifest,
  type ScheduledMaintenanceWindow,
} from './config/release-notes';
import { getBackendApiBaseUrl } from './core/api-config';
import {
  CharacterNameRegistry,
  CharacterProfileStore,
  type PlayerCharacterProfile,
} from './core/characters';
import type { MapDocument } from './core/map-editor';
import {
  computeConnectionHealthSnapshot,
  createEmptySavePayload,
  getSaveManager,
  probeBackendHealth,
  type KimawenSavePayloadV1,
  type SaveEnvelope,
} from './core/save';
import {
  extractPasswordResetTokenFromSearch,
  getAuthService,
  shouldOpenAccountModalFromSearch,
  type AuthState,
} from './core/services/auth-service';
import {
  ReleaseNotesSeenStore,
  evaluateMaintenanceWindow,
  fetchReleaseStatusManifest,
  getReleaseNoteForVersion,
  type MaintenanceStatusEvaluation,
} from './core/services/release-status';
import {
  DEV_QUICK_START_CHARACTER_NAME,
  DevSettingsStore,
  createDevQuickStartProfile,
} from './core/services/dev-settings';
import {
  computeTitleMenuButtonsState,
  type TitleMenuPlayButtonModel,
} from './core/services/title-menu-state';
import { getAudioEngine } from './platform/audio';
import { KimawenTitleScene } from './scenes/title';
import type { CharacterOnboardingController } from './ui/character-creator/character-onboarding.controller';
import { mountGlobalFullscreenButton } from './ui/common/global-fullscreen-button';
import { runScreenTransition } from './ui/common/screen-transition';
import type { DevCharactersView } from './ui/dev-editor/dev-characters.view';
import type { DevEditorView } from './ui/dev-editor/dev-editor.view';
import type { DevInteractionsView } from './ui/dev-editor/dev-interactions.view';
import type { DevLauncherView } from './ui/dev-editor/dev-launcher';
import type { DevQuizView } from './ui/dev-editor/dev-quiz.view';
import type { EditableWorldApp } from './world-editable/editor-app';
import { AccountModal } from './ui/title-menu/account-modal';
import { NewAdventureConfirmModal } from './ui/title-menu/new-adventure-confirm-modal';
import { ReleaseNotesModal } from './ui/title-menu/release-notes-modal';
import { SaveConflictModal } from './ui/title-menu/save-conflict-modal';
import { TitleSettingsModal } from './ui/title-menu/settings-modal';
import { initTitleMenu, type TitleMenuHandle } from './ui/title-menu/title-menu.controller';
import type { WorldView } from './ui/world/world.view';

type AppView =
  | 'title'
  | 'character-creator'
  | 'world'
  | 'dev-launcher'
  | 'dev-editor'
  | 'dev-characters'
  | 'dev-quiz'
  | 'dev-world'
  | 'dev-interactions';

function bootstrap(): void {
  const titleScreen = document.getElementById('title-screen');
  const characterCreatorRoot = document.getElementById('character-creator-root');
  const worldRoot = document.getElementById('world-root');
  const devEditorRoot = document.getElementById('dev-editor-root');
  const titleCanvas = document.getElementById('title-scene-canvas');

  // Botón global ⛶ en esquina superior derecha en TODAS las pantallas (T-035)
  mountGlobalFullscreenButton();

  // Inyección automática de versión desde package.json en el menú principal (B-006 / #04)
  const appVersionLabelEl = document.getElementById('app-version-label');
  if (appVersionLabelEl) {
    appVersionLabelEl.textContent = formatAppVersionLabel(APP_VERSION);
  }

  const profileStore = new CharacterProfileStore();
  const saveManager = getSaveManager();
  const releaseSeenStore = new ReleaseNotesSeenStore();
  const authService = getAuthService();
  const audioEngine = getAudioEngine();
  const newAdventureConfirmModal = new NewAdventureConfirmModal();
  const saveConflictModal = new SaveConflictModal();
  const releaseNotesModal = new ReleaseNotesModal();
  const accountModal = new AccountModal({
    authService,
    onNotify: (msg) => titleMenuHandle?.showToast(msg),
    onPasswordResetCompleted: () => {
      if (window.location.search) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
      }
    },
    onAccountDeleted: () => {
      const saved = profileStore.loadActiveProfile();
      saveManager.clearLocalData(saved);
      syncTitleSavedProfileUi();
    },
  });

  let releaseManifest: ReleaseStatusManifest = DEFAULT_RELEASE_STATUS_MANIFEST;
  let releaseBannerDismissed = false;
  let maintenanceEvaluation: MaintenanceStatusEvaluation = evaluateMaintenanceWindow(
    releaseManifest.scheduledMaintenance
  );
  let titleMenuHandle: TitleMenuHandle | null = null;

  const titleScene =
    titleCanvas instanceof HTMLCanvasElement ? new KimawenTitleScene(titleCanvas) : null;
  let activeView: AppView = 'title';
  let characterCreatorView: CharacterOnboardingController | null = null;
  let worldView: WorldView | null = null;
  let isLoadingCreator = false;
  let isLoadingWorld = false;
  let disposeDevViewsRef: () => void = () => {};
  let openDevLauncherRef: (() => void) | undefined;
  let getDevOnboardingEnabledRef: (() => boolean) | undefined;
  let onToggleDevOnboardingRef: ((enabled: boolean) => void) | undefined;
  let startDevQuickAdventureRef: (() => void) | undefined;
  let titleSettingsModal: TitleSettingsModal | null = null;

  const getDevSimulatedMaintenance = (): ScheduledMaintenanceWindow | null => {
    if (!import.meta.env.DEV) return null;
    const mode = new URLSearchParams(window.location.search).get('maintenance');
    if (mode !== 'active' && mode !== 'upcoming') return null;
    const now = Date.now();
    const startMs = mode === 'active' ? now - 10 * 60_000 : now + 60 * 60_000;
    const endMs = startMs + 45 * 60_000;
    return {
      id: `dev-preview-${mode}`,
      targetVersion: APP_VERSION,
      startsAt: new Date(startMs).toISOString(),
      endsAt: new Date(endMs).toISOString(),
    };
  };

  const applyPlayButtonModel = (
    button: HTMLButtonElement | null,
    model: TitleMenuPlayButtonModel
  ): void => {
    if (!button) return;
    const textEl = button.querySelector<HTMLElement>('.menu-btn-text');
    const markerEl = button.querySelector<HTMLElement>('.menu-btn-marker');
    if (textEl) textEl.textContent = model.label;
    if (markerEl) markerEl.textContent = model.marker;

    button.disabled = model.disabled;
    button.title = model.tooltip;
    button.classList.toggle('menu-btn-primary', model.isPrimary && !model.maintenanceBlocked);
    button.classList.toggle('is-maintenance-blocked', model.maintenanceBlocked);

    if (model.maintenanceBlocked) {
      button.setAttribute('aria-disabled', 'true');
    } else {
      button.removeAttribute('aria-disabled');
    }
  };

  const openReleaseNotesModal = (): void => {
    audioEngine.playSfx('sfx_notif_suave');
    releaseNotesModal.open({
      notes: releaseManifest.notes,
      maintenance: maintenanceEvaluation,
      currentVersion: APP_VERSION,
      onClose: () => {
        releaseSeenStore.markVersionSeen(APP_VERSION);
        syncReleaseNotificationUi();
      },
    });
  };

  const syncReleaseNotificationUi = (): void => {
    const activeWindow = getDevSimulatedMaintenance() ?? releaseManifest.scheduledMaintenance;
    maintenanceEvaluation = evaluateMaintenanceWindow(activeWindow);

    const hasUnread = releaseSeenStore.hasUnreadReleaseNotes(APP_VERSION);
    const versionPillBtn = document.getElementById('app-version-pill');
    const unreadBadgeEl = document.getElementById('version-unread-badge');
    const bannerEl = document.getElementById('title-release-banner');

    if (versionPillBtn) {
      versionPillBtn.classList.toggle(
        'is-maintenance-active',
        maintenanceEvaluation.phase === 'active'
      );
      versionPillBtn.classList.toggle(
        'is-maintenance-upcoming',
        maintenanceEvaluation.phase === 'upcoming'
      );
    }
    if (unreadBadgeEl) {
      unreadBadgeEl.classList.toggle('hidden', !hasUnread);
    }

    if (!bannerEl) return;

    bannerEl.classList.remove('is-active', 'is-upcoming', 'is-release');

    if (maintenanceEvaluation.phase === 'active' || maintenanceEvaluation.phase === 'upcoming') {
      const isActive = maintenanceEvaluation.phase === 'active';
      bannerEl.classList.add(isActive ? 'is-active' : 'is-upcoming');
      bannerEl.classList.remove('hidden');

      const body = document.createElement('div');
      body.className = 'title-release-banner-body';
      const title = document.createElement('strong');
      title.className = 'title-release-banner-title';
      title.textContent = `${isActive ? '🛠' : '📅'} ${maintenanceEvaluation.bannerTitle}`;
      const text = document.createElement('span');
      text.className = 'title-release-banner-text';
      text.textContent = maintenanceEvaluation.bannerText;
      body.append(title, text);

      const actions = document.createElement('div');
      actions.className = 'title-release-banner-actions';
      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'title-release-banner-btn';
      detailBtn.textContent = 'Detalles';
      detailBtn.addEventListener('click', openReleaseNotesModal);
      actions.append(detailBtn);

      bannerEl.replaceChildren(body, actions);
      return;
    }

    const latestNote = getReleaseNoteForVersion(releaseManifest.notes, APP_VERSION);
    if (hasUnread && !releaseBannerDismissed && latestNote) {
      bannerEl.classList.add('is-release');
      bannerEl.classList.remove('hidden');

      const body = document.createElement('div');
      body.className = 'title-release-banner-body';
      const title = document.createElement('strong');
      title.className = 'title-release-banner-title';
      title.textContent = `✨ Nueva versión v${APP_VERSION} · ${latestNote.title}`;
      const text = document.createElement('span');
      text.className = 'title-release-banner-text';
      text.textContent = 'Descubre las novedades y mejoras recientes del valle.';
      body.append(title, text);

      const actions = document.createElement('div');
      actions.className = 'title-release-banner-actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'title-release-banner-btn';
      openBtn.textContent = 'Ver notas';
      openBtn.addEventListener('click', openReleaseNotesModal);

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'title-release-banner-dismiss';
      dismissBtn.title = 'Descartar aviso';
      dismissBtn.setAttribute('aria-label', 'Descartar aviso de nueva versión');
      dismissBtn.textContent = '✕';
      dismissBtn.addEventListener('click', () => {
        releaseBannerDismissed = true;
        releaseSeenStore.markVersionSeen(APP_VERSION);
        syncReleaseNotificationUi();
      });

      actions.append(openBtn, dismissBtn);
      bannerEl.replaceChildren(body, actions);
      return;
    }

    bannerEl.classList.add('hidden');
    bannerEl.replaceChildren();
  };

  const syncTitleSavedProfileUi = (): void => {
    const saved = profileStore.loadActiveProfile();
    const buttonsState = computeTitleMenuButtonsState({
      hasSavedGame: Boolean(saved),
      isMaintenanceActive: maintenanceEvaluation.blocksPlay,
    });

    const playActionsContainer = document.getElementById('menu-play-actions');
    const newAdvBtn = document.querySelector<HTMLButtonElement>('[data-menu-action="nueva-partida"]');
    const continueBtn = document.querySelector<HTMLButtonElement>('[data-menu-action="continuar"]');

    if (playActionsContainer && newAdvBtn && continueBtn) {
      const orderedEls = buttonsState.order.map((id) =>
        id === 'continuar' ? continueBtn : newAdvBtn
      );
      orderedEls.forEach((el) => playActionsContainer.appendChild(el));
    }

    applyPlayButtonModel(newAdvBtn, buttonsState.newAdventure);
    applyPlayButtonModel(continueBtn, buttonsState.continueJourney);

    const chip = document.getElementById('continue-traveler-chip');
    if (chip) {
      if (!saved) {
        chip.classList.add('hidden');
        chip.replaceChildren();
      } else {
        const img = document.createElement('img');
        img.src = saved.portraitUrl;
        img.alt = saved.latinSpeciesName;
        img.width = 24;
        img.height = 24;
        img.draggable = false;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'continue-traveler-name';
        nameSpan.textContent = saved.name;

        chip.replaceChildren(img, nameSpan);
        chip.title = `${saved.name} · ${saved.latinSpeciesName}`;
        chip.classList.remove('hidden');
      }
    }

    titleMenuHandle?.syncSelection();
  };

  const versionPillButton = document.getElementById('app-version-pill');
  versionPillButton?.addEventListener('click', () => {
    openReleaseNotesModal();
  });

  syncReleaseNotificationUi();
  syncTitleSavedProfileUi();

  const syncAccountMenuButtonUi = (state: AuthState): void => {
    const accountBtn = document.querySelector<HTMLButtonElement>('[data-menu-action="cuenta"]');
    if (!accountBtn) return;
    const textEl = accountBtn.querySelector<HTMLElement>('.menu-btn-text');
    let chipEl = accountBtn.querySelector<HTMLSpanElement>('.menu-btn-account-chip');

    if (state.status === 'authenticated' && state.user) {
      if (textEl) textEl.textContent = 'Cuenta conectada';
      if (!chipEl) {
        chipEl = document.createElement('span');
        chipEl.className = 'menu-btn-account-chip';
        accountBtn.append(chipEl);
      }
      chipEl.textContent = state.user.name;
      accountBtn.title = `Conectado como ${state.user.name} (${state.user.email})`;
    } else {
      if (textEl) textEl.textContent = 'Cuenta · Google / Email';
      chipEl?.remove();
      accountBtn.title = 'Iniciar sesión con Google o Email (opcional)';
    }
  };

  let lastSyncedAuthUserId: string | null = null;
  let lastCloudSyncFailed = false;
  let isServerReachable = true;
  let activeConflictPrompt = false;

  const openSaveConflictResolver = (
    localEnvelope: SaveEnvelope,
    remoteEnvelope: SaveEnvelope
  ): void => {
    if (activeConflictPrompt) return;
    activeConflictPrompt = true;
    saveConflictModal.open({
      localEnvelope,
      remoteEnvelope,
      onResolve: (choice) => {
        activeConflictPrompt = false;
        void saveManager
          .resolveConflict(
            choice,
            { localEnvelope, remoteEnvelope },
            authService.getState()
          )
          .then((res) => {
            syncTitleSavedProfileUi();
            if (res.ok) {
              titleMenuHandle?.showToast(
                choice === 'use-cloud'
                  ? `☁ Partida de ${res.envelope.characterName} cargada desde la nube`
                  : `☁ Versión local de ${res.envelope.characterName} guardada en la nube`
              );
            } else {
              titleMenuHandle?.showToast(`⚠ ${res.message}`);
            }
          });
      },
      onCancel: () => {
        activeConflictPrompt = false;
      },
    });
  };

  const handleSaveProgress = async (
    payload: KimawenSavePayloadV1,
    options: { manual: boolean; keepalive?: boolean }
  ): Promise<{ status: 'saved' | 'offline' | 'error'; message: string } | null> => {
    const authState = authService.getState();
    const result = await saveManager.saveProgress(payload, authState, {
      keepalive: options.keepalive,
    });
    syncTitleSavedProfileUi();
    if (result.ok) {
      if (result.mode === 'cloud') {
        lastCloudSyncFailed = false;
        isServerReachable = true;
        worldView?.syncConnectionHealth();
        return {
          status: 'saved',
          message: `☁ Partida guardada correctamente en la nube (v${result.envelope.saveVersion})`,
        };
      }
      if (result.mode === 'local-fallback') {
        lastCloudSyncFailed = true;
        isServerReachable = false;
        worldView?.syncConnectionHealth();
        const msg =
          result.warning ??
          'Revisá tu conexión a internet. No te preocupes, guardamos tu partida en local. No cierres el navegador e intentá reconectarte.';
        return { status: 'offline', message: msg };
      }
      return {
        status: 'saved',
        message: '💾 Partida guardada en este dispositivo (modo invitado)',
      };
    }
    if (result.code === 'AUTH_REQUIRED') {
      return {
        status: 'error',
        message: result.message,
      };
    }
    if (result.code === 'SAVE_CONFLICT' && result.remoteEnvelope) {
      openSaveConflictResolver(result.localEnvelope, result.remoteEnvelope);
      return {
        status: 'error',
        message: 'Conflicto de versión detectado: elegí qué partida conservar.',
      };
    }
    return options.manual
      ? {
          status: 'error',
          message: `No se pudo guardar: ${result.message}`,
        }
      : null;
  };

  // Reintento automático cuando vuelve internet si quedó un guardado pendiente en local (Plan B)
  window.addEventListener('online', () => {
    lastCloudSyncFailed = false;
    worldView?.syncConnectionHealth();
    const authState = authService.getState();
    if (authState.status !== 'authenticated' || !authState.user) return;
    const localEnv = saveManager.loadLocalEnvelope();
    if (!localEnv || localEnv.syncStatus !== 'dirty') return;

    void saveManager.saveProgress(localEnv.payload, authState).then((res) => {
      syncTitleSavedProfileUi();
      if (res.ok && res.mode === 'cloud') {
        lastCloudSyncFailed = false;
        worldView?.syncConnectionHealth();
        titleMenuHandle?.showToast(
          `☁ Conexión recuperada: tu partida se sincronizó en la nube (v${res.envelope.saveVersion})`
        );
      } else if (res.ok && res.mode === 'local-fallback') {
        lastCloudSyncFailed = true;
        worldView?.syncConnectionHealth();
      } else if (!res.ok && res.code === 'SAVE_CONFLICT' && res.remoteEnvelope) {
        openSaveConflictResolver(res.localEnvelope, res.remoteEnvelope);
      }
    });
  });

  window.addEventListener('offline', () => {
    isServerReachable = false;
    worldView?.syncConnectionHealth();
  });

  const openInGameAuthToSave = (snapshotPayload: KimawenSavePayloadV1): void => {
    accountModal.open({
      initialTab: 'sign-in',
      initialNotice:
        'Para guardar tu progreso, iniciá sesión o registrate. Con Google se guarda al completar el ingreso; con correo y contraseña asegurate de validar tu mail.',
      onBeforeGoogleRedirect: () => {
        const latest = worldView ? worldView.buildCurrentSavePayload() : snapshotPayload;
        saveManager.stashPendingPostAuthSave(latest);
      },
      onAuthSuccess: async (authState) => {
        if (!authState.user?.emailVerified) {
          return;
        }
        const latestPayload = worldView ? worldView.buildCurrentSavePayload() : snapshotPayload;
        saveManager.clearPendingPostAuthSave();
        const feedback = await handleSaveProgress(latestPayload, { manual: true });
        accountModal.close();
        worldView?.syncConnectionHealth();
        if (feedback) {
          worldView?.showExternalToast(
            feedback.message,
            feedback.status === 'saved' ? 'info' : 'warning'
          );
          titleMenuHandle?.showToast(feedback.message);
        }
      },
    });
  };

  authService.subscribe((state) => {
    syncAccountMenuButtonUi(state);
    worldView?.syncConnectionHealth();
    if (state.status === 'authenticated' && state.user) {
      if (lastSyncedAuthUserId === state.user.id) return;
      lastSyncedAuthUserId = state.user.id;

      // Si el jugador volvió de Google OAuth tras pulsar Guardar en partida, guardamos su progreso pendiente
      const pendingOAuthSave = saveManager.consumePendingPostAuthSave();
      if (pendingOAuthSave) {
        void (async () => {
          const cloudRes = await saveManager.fetchCloudSave(state);
          if (cloudRes.ok && cloudRes.hasSave && cloudRes.envelope) {
            const pendingEnvelope: SaveEnvelope = {
              playerId: state.user!.id,
              characterName: pendingOAuthSave.character.name,
              saveVersion: 0,
              schemaVersion: pendingOAuthSave.schemaVersion,
              mapId: pendingOAuthSave.location.mapId,
              payload: pendingOAuthSave,
              createdAt: pendingOAuthSave.character.createdAt,
              updatedAt: new Date().toISOString(),
              syncStatus: 'conflict',
            };
            openSaveConflictResolver(pendingEnvelope, cloudRes.envelope);
            return;
          }

          const savedRes = await saveManager.saveProgress(pendingOAuthSave, state);
          syncTitleSavedProfileUi();
          if (savedRes.ok && savedRes.mode === 'cloud') {
            lastCloudSyncFailed = false;
            titleMenuHandle?.showToast(
              `☁ ¡Cuenta conectada! Tu partida de ${savedRes.envelope.characterName} se guardó en la nube`
            );
          } else if (!savedRes.ok && savedRes.code === 'NAME_TAKEN') {
            titleMenuHandle?.showToast(`⚠ ${savedRes.message}`);
          }
        })();
        return;
      }

      void saveManager.syncOnAuthChange(state).then((outcome) => {
        syncTitleSavedProfileUi();
        worldView?.syncConnectionHealth();
        if (outcome.kind === 'pulled-cloud') {
          titleMenuHandle?.showToast(
            `☁ Partida de ${outcome.envelope.characterName} sincronizada desde la nube`
          );
        } else if (outcome.kind === 'uploaded-local') {
          titleMenuHandle?.showToast(
            `☁ Partida de ${outcome.envelope.characterName} vinculada a tu cuenta`
          );
        } else if (outcome.kind === 'conflict') {
          openSaveConflictResolver(outcome.localEnvelope, outcome.remoteEnvelope);
        } else if (outcome.kind === 'name-taken') {
          titleMenuHandle?.showToast(`⚠ ${outcome.message}`);
        }
      });
    } else if (state.status === 'guest' || state.status === 'unavailable') {
      lastSyncedAuthUserId = null;
    }
  });
  void authService.initialize();

  const initialResetToken = extractPasswordResetTokenFromSearch(window.location.search);
  if (initialResetToken) {
    accountModal.open({ resetToken: initialResetToken });
  } else if (shouldOpenAccountModalFromSearch(window.location.search)) {
    accountModal.open();
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
  }

  void fetchReleaseStatusManifest().then((loaded) => {
    releaseManifest = loaded;
    syncReleaseNotificationUi();
    syncTitleSavedProfileUi();
  });

  window.setInterval(() => {
    if (activeView !== 'title') return;
    syncReleaseNotificationUi();
    syncTitleSavedProfileUi();
  }, 30_000);

  const disposeCharacterCreatorView = (): void => {
    if (characterCreatorView) {
      characterCreatorView.dispose();
      characterCreatorView = null;
    }
    if (characterCreatorRoot) {
      characterCreatorRoot.innerHTML = '';
      characterCreatorRoot.classList.add('hidden');
    }
  };

  const disposeWorldView = (): void => {
    if (worldView) {
      worldView.dispose();
      worldView = null;
    }
    if (worldRoot) {
      worldRoot.innerHTML = '';
      worldRoot.classList.add('hidden');
    }
  };

  const showTitleView = (useTransition = false): void => {
    const apply = (): void => {
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViewsRef();
      devEditorRoot?.classList.add('hidden');
      titleScreen?.classList.remove('hidden');
      activeView = 'title';
      syncReleaseNotificationUi();
      syncTitleSavedProfileUi();
      titleScene?.start();
      audioEngine.setBgm('bgm_menu_atardecer');
      audioEngine.setAmbient('amb_viento_y_pajaros');

      if (
        window.location.hash === '#dev' ||
        window.location.hash === '#dev-maps' ||
        window.location.hash === '#dev-characters' ||
        window.location.hash === '#dev-quiz' ||
        window.location.hash === '#dev-world'
      ) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };

    if (useTransition) {
      void runScreenTransition(apply);
      return;
    }
    apply();
  };

  const showWorldView = async (
    characterProfile?: PlayerCharacterProfile,
    worldOverrides?: { onExit?: () => void; exitLabel?: string; skipTransition?: boolean }
  ): Promise<void> => {
    if (!worldRoot || isLoadingWorld) return;
    isLoadingWorld = true;

    const mountWorld = async (): Promise<void> => {
      titleSettingsModal?.close();
      accountModal.close();
      newAdventureConfirmModal.close();
      saveConflictModal.close();
      releaseNotesModal.close();
      disposeCharacterCreatorView();
      disposeDevViewsRef();
      disposeWorldView();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot?.classList.add('hidden');
      worldRoot.classList.remove('hidden');
      const loadingOverlay = document.createElement('div');
      loadingOverlay.className = 'world-loading-overlay';
      const titleSpan = document.createElement('span');
      titleSpan.textContent = '✦ Abriendo el Valle de Kimawen...';
      const subSpan = document.createElement('span');
      subSpan.className = 'world-loading-sub';
      subSpan.textContent = characterProfile
        ? `${characterProfile.name} (${characterProfile.latinSpeciesName}) llega al valle`
        : 'Preparando terreno, cabaña y caminos';
      loadingOverlay.append(titleSpan, subSpan);
      worldRoot.replaceChildren(loadingOverlay);
      activeView = 'world';
      audioEngine.setBgm('bgm_valle_dia');
      audioEngine.setAmbient('amb_viento_y_pajaros');

      try {
        await import('./styles/world-hud.css');
        const [{ loadWorldMap }, { WorldView: WorldViewClass }] = await Promise.all([
          import('./core/world/map-loader'),
          import('./ui/world/world.view'),
        ]);

        const existingSave = saveManager.loadLocalEnvelope();
        const savedMapId = existingSave?.payload.location.mapId;
        const initialLoad =
          savedMapId && savedMapId !== '__starter__' && savedMapId !== 'valle-inicial'
            ? await loadWorldMap({ filename: savedMapId })
            : await loadWorldMap();
        if (activeView !== 'world') return;

        const activeProfile = characterProfile ?? profileStore.loadActiveProfile();
        const matchingSave =
          existingSave && (!activeProfile || existingSave.characterName === activeProfile.name)
            ? existingSave
            : null;

        worldView = new WorldViewClass({
          root: worldRoot,
          initialLoad,
          characterProfile: activeProfile,
          initialSave: matchingSave,
          saveStatusLabel: () => {
            const auth = authService.getState();
            const env = saveManager.loadLocalEnvelope();
            if (auth.status === 'authenticated') {
              return env?.syncStatus === 'synced'
                ? `Guardar en la nube (v${env.saveVersion})`
                : 'Guardar y sincronizar en la nube';
            }
            if (saveManager.getPlatform() === 'pc') {
              return 'Guardar partida en tu PC (recomendamos iniciar sesión)';
            }
            return 'Para guardar tu progreso, registrate o iniciá sesión con tu cuenta';
          },
          getConnectionHealth: () =>
            computeConnectionHealthSnapshot({
              authState: authService.getState(),
              isBrowserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
              isServerReachable,
              lastCloudSyncFailed,
              envelope: saveManager.loadLocalEnvelope(),
            }),
          onProbeConnection: async () => {
            const reachable = await probeBackendHealth({
              apiBaseUrl: getBackendApiBaseUrl(),
            });
            isServerReachable = reachable;
            if (reachable) {
              lastCloudSyncFailed = false;
            }
            return reachable;
          },
          onSaveLocalBackup: (payload) => {
            saveManager.saveLocalBackup(payload, authService.getState());
            syncTitleSavedProfileUi();
          },
          onRequestAuthToSave: openInGameAuthToSave,
          onSaveProgress: handleSaveProgress,
          exitLabel: worldOverrides?.exitLabel,
          onExitToTitle: worldOverrides?.onExit ?? (() => showTitleView(true)),
        });
      } catch {
        showTitleView(false);
      }
    };

    try {
      if (worldOverrides?.skipTransition) {
        await mountWorld();
      } else {
        await runScreenTransition(mountWorld);
      }
    } finally {
      isLoadingWorld = false;
    }
  };

  const showCharacterCreatorView = async (overrides?: {
    onExit?: () => void;
    skipTransition?: boolean;
  }): Promise<void> => {
    if (!characterCreatorRoot || isLoadingCreator) return;
    isLoadingCreator = true;

    const mountCreator = async (): Promise<void> => {
      titleSettingsModal?.close();
      accountModal.close();
      newAdventureConfirmModal.close();
      saveConflictModal.close();
      releaseNotesModal.close();
      disposeDevViewsRef();
      disposeWorldView();
      disposeCharacterCreatorView();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot?.classList.add('hidden');
      characterCreatorRoot.classList.remove('hidden');
      activeView = 'character-creator';
      audioEngine.setBgm('bgm_test_viajero');
      audioEngine.setAmbient('amb_viento_y_pajaros');

      try {
        await import('./styles/character-creator.css');
        const { CharacterOnboardingController: OnboardingClass } = await import(
          './ui/character-creator/character-onboarding.controller'
        );
        if (activeView !== 'character-creator') return;

        const nameRegistry = new CharacterNameRegistry({
          remoteChecker: async (normalizedName) => {
            const remote = await saveManager.checkRemoteCharacterName(
              normalizedName,
              authService.getState()
            );
            return remote ? remote.available : true;
          },
        });

        const canPersistLocal = saveManager.canPersistLocally(authService.getState());
        characterCreatorView = new OnboardingClass({
          root: characterCreatorRoot,
          nameRegistry,
          profileStore,
          persistProfileLocally: canPersistLocal,
          onExitToTitle: overrides?.onExit ?? (() => showTitleView(true)),
          onConfirm: async (profile) => {
            const authState = authService.getState();
            if (saveManager.canPersistLocally(authState)) {
              const initialPayload = createEmptySavePayload(profile);
              const res = await saveManager.saveProgress(initialPayload, authState);
              syncTitleSavedProfileUi();
              if (!res.ok && res.code === 'NAME_TAKEN') {
                saveManager.clearLocalData(profile);
                syncTitleSavedProfileUi();
                return res.message;
              }
            }
            void showWorldView(profile);
            return null;
          },
        });
      } catch {
        showTitleView(false);
      }
    };

    try {
      if (overrides?.skipTransition) {
        await mountCreator();
      } else {
        await runScreenTransition(mountCreator);
      }
    } finally {
      isLoadingCreator = false;
    }
  };

  const notifyMaintenanceBlocked = (): void => {
    const msg = `🛠 ${maintenanceEvaluation.blockMessage}`;
    titleMenuHandle?.showToast(msg);
    const bannerEl = document.getElementById('title-release-banner');
    if (bannerEl) {
      bannerEl.classList.remove('is-pulse');
      void bannerEl.offsetWidth;
      bannerEl.classList.add('is-pulse');
    }
  };

  const startNewAdventureFlow = (): void => {
    if (
      import.meta.env.DEV &&
      getDevOnboardingEnabledRef &&
      !getDevOnboardingEnabledRef() &&
      startDevQuickAdventureRef
    ) {
      startDevQuickAdventureRef();
      return;
    }
    void showCharacterCreatorView();
  };

  titleMenuHandle = initTitleMenu({
    isActive: () =>
      activeView === 'title' &&
      !titleSettingsModal?.isOpen() &&
      !accountModal.isOpen() &&
      !newAdventureConfirmModal.isOpen() &&
      !saveConflictModal.isOpen() &&
      !releaseNotesModal.isOpen(),
    onAction: (action) => {
      if (action === 'nueva-partida') {
        syncReleaseNotificationUi();
        if (maintenanceEvaluation.blocksPlay) {
          syncTitleSavedProfileUi();
          notifyMaintenanceBlocked();
          return true;
        }
        const saved = profileStore.loadActiveProfile();
        if (saved) {
          newAdventureConfirmModal.open({
            existingProfile: saved,
            onConfirmDelete: () => {
              void saveManager.deleteSave(authService.getState(), saved).finally(() => {
                syncTitleSavedProfileUi();
                startNewAdventureFlow();
              });
            },
          });
          return true;
        }
        startNewAdventureFlow();
        return true;
      }
      if (action === 'continuar') {
        syncReleaseNotificationUi();
        if (maintenanceEvaluation.blocksPlay) {
          syncTitleSavedProfileUi();
          notifyMaintenanceBlocked();
          return true;
        }
        const saved = profileStore.loadActiveProfile();
        if (saved) {
          void showWorldView(saved);
          return true;
        }
        return true;
      }
      if (action === 'cuenta') {
        accountModal.open();
        return true;
      }
      if (action === 'ajustes') {
        if (!titleSettingsModal) {
          titleSettingsModal = new TitleSettingsModal({
            onOpenDevMode: openDevLauncherRef,
            getDevOnboardingEnabled: getDevOnboardingEnabledRef,
            onToggleDevOnboarding: onToggleDevOnboardingRef,
            devQuickStartName: import.meta.env.DEV ? DEV_QUICK_START_CHARACTER_NAME : undefined,
            onNotify: (msg) => titleMenuHandle?.showToast(msg),
          });
        }
        titleSettingsModal.open();
        return true;
      }
      return false;
    },
  });

  // El Modo Desarrollador / Editor de Mapas es EXCLUSIVO de desarrollo (import.meta.env.DEV).
  // En compilaciones de Producción, Vite elimina completamente esta rama y sus chunks del bundle.
  if (import.meta.env.DEV) {
    // Si alguien entra a una ruta vieja de subcarpeta con hash #dev* (ej. /concepts/library.html#dev-interactions),
    // redirigimos a la raíz `/` para que todas las rutas relativas `./assets/...` resuelvan correctamente.
    if (
      window.location.pathname !== '/' &&
      window.location.pathname !== '/index.html' &&
      window.location.hash.startsWith('#dev')
    ) {
      window.location.replace(`/${window.location.search}${window.location.hash}`);
      return;
    }

    const devSettingsStore = new DevSettingsStore();
    getDevOnboardingEnabledRef = () => devSettingsStore.getSettings().enableOnboardingFlow;
    onToggleDevOnboardingRef = (enabled) => {
      devSettingsStore.setEnableOnboardingFlow(enabled);
    };
    startDevQuickAdventureRef = () => {
      const quickProfile = createDevQuickStartProfile();
      void showWorldView(quickProfile);
    };
    let devLauncherView: DevLauncherView | null = null;
    let devEditorView: DevEditorView | null = null;
    let devCharactersView: DevCharactersView | null = null;
    let devQuizView: DevQuizView | null = null;
    let devWorldView: EditableWorldApp | null = null;
    let devInteractionsView: DevInteractionsView | null = null;
    let isLoadingDevModule = false;

    const disposeDevViews = (): void => {
      if (devLauncherView) {
        devLauncherView.dispose();
        devLauncherView = null;
      }
      if (devEditorView) {
        devEditorView.dispose();
        devEditorView = null;
      }
      if (devCharactersView) {
        devCharactersView.dispose();
        devCharactersView = null;
      }
      if (devQuizView) {
        devQuizView.dispose();
        devQuizView = null;
      }
      if (devWorldView) {
        devWorldView.dispose();
        devWorldView = null;
      }
      if (devInteractionsView) {
        devInteractionsView.dispose();
        devInteractionsView = null;
      }
    };
    disposeDevViewsRef = disposeDevViews;

    const showDevEditorView = async (
      initialMap: MapDocument,
      isNew = false
    ): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-editor';

      try {
        await import('./styles/dev-editor.css');
        const { DevEditorView: DevEditorViewClass } = await import(
          './ui/dev-editor/dev-editor.view'
        );
        if (activeView !== 'dev-editor') return;
        devEditorView = new DevEditorViewClass({
          root: devEditorRoot,
          initialMap,
          initialDirty: isNew,
          onBackToLauncher: () => {
            void showDevLauncherView('maps');
          },
          onExit: showTitleView,
        });
      } finally {
        isLoadingDevModule = false;
      }
    };

    const showDevCharactersView = async (initialSelectedId?: string): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-characters';

      try {
        await Promise.all([
          import('./styles/dev-editor.css'),
          import('./styles/dev-characters.css'),
        ]);
        const { DevCharactersView: DevCharactersViewClass } = await import(
          './ui/dev-editor/dev-characters.view'
        );
        if (activeView !== 'dev-characters') return;
        devCharactersView = new DevCharactersViewClass({
          root: devEditorRoot,
          initialSelectedId,
          onBackToLauncher: () => {
            void showDevLauncherView();
          },
          onExitToTitle: showTitleView,
          onTestInWorld: (devProfile) => {
            void showWorldView(devProfile, {
              skipTransition: true,
              exitLabel: '← Volver al Editor de Personajes',
              onExit: () => {
                void showDevCharactersView(devProfile.speciesId);
              },
            });
          },
        });

        if (window.location.hash !== '#dev-characters') {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}#dev-characters`
          );
        }
      } finally {
        isLoadingDevModule = false;
      }
    };

    const showDevQuizView = async (): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-quiz';

      try {
        await Promise.all([
          import('./styles/dev-editor.css'),
          import('./styles/dev-characters.css'),
          import('./styles/dev-quiz.css'),
        ]);
        const { DevQuizView: DevQuizViewClass } = await import('./ui/dev-editor/dev-quiz.view');
        if (activeView !== 'dev-quiz') return;
        devQuizView = new DevQuizViewClass({
          root: devEditorRoot,
          onBackToLauncher: () => {
            void showDevLauncherView();
          },
          onExitToTitle: showTitleView,
          onTestQuizLive: () => {
            void showCharacterCreatorView({
              onExit: () => {
                void showDevQuizView();
              },
            });
          },
        });

        if (window.location.hash !== '#dev-quiz') {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}#dev-quiz`
          );
        }
      } finally {
        isLoadingDevModule = false;
      }
    };

    const showDevWorldView = async (): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-world';

      try {
        await Promise.all([
          import('./styles/dev-editor.css'),
          import('./world-editable/styles.css'),
        ]);
        const { EditableWorldApp: EditableWorldAppClass } = await import(
          './world-editable/editor-app'
        );
        if (activeView !== 'dev-world') return;
        devWorldView = new EditableWorldAppClass({
          root: devEditorRoot,
          onBackToLauncher: () => {
            void showDevLauncherView();
          },
          onExitToTitle: showTitleView,
        });

        if (window.location.hash !== '#dev-world') {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}#dev-world`
          );
        }
      } finally {
        isLoadingDevModule = false;
      }
    };

    const showDevInteractionsView = async (): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-interactions';

      try {
        await Promise.all([
          import('./styles/dev-editor.css'),
          import('./styles/dev-interactions.css'),
        ]);
        const { DevInteractionsView: DevInteractionsViewClass } = await import(
          './ui/dev-editor/dev-interactions.view'
        );
        if (activeView !== 'dev-interactions') return;
        devInteractionsView = new DevInteractionsViewClass({
          root: devEditorRoot,
          onBackToLauncher: () => {
            void showDevLauncherView();
          },
          onExitToTitle: showTitleView,
          onTestInWorld: () => {
            const activeProfile = profileStore.loadActiveProfile() ?? undefined;
            void showWorldView(activeProfile, {
              skipTransition: true,
              exitLabel: '← Volver a Interactividad',
              onExit: () => {
                void showDevInteractionsView();
              },
            });
          },
        });

        if (window.location.hash !== '#dev-interactions') {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}#dev-interactions`
          );
        }
      } finally {
        isLoadingDevModule = false;
      }
    };

    const showDevLauncherView = async (
      initialTab: 'overview' | 'maps' = 'overview'
    ): Promise<void> => {
      if (!devEditorRoot || isLoadingDevModule) return;
      isLoadingDevModule = true;
      disposeCharacterCreatorView();
      disposeWorldView();
      disposeDevViews();
      audioEngine.stopSceneAudio();
      titleScene?.stop();
      titleScreen?.classList.add('hidden');
      devEditorRoot.classList.remove('hidden');
      activeView = 'dev-launcher';

      try {
        await import('./styles/dev-editor.css');
        const [{ DevLauncherView: DevLauncherViewClass }, { resolveDevHubHashForTab }] =
          await Promise.all([
            import('./ui/dev-editor/dev-launcher'),
            import('./ui/dev-editor/dev-hub-model'),
          ]);
        if (activeView !== 'dev-launcher') return;
        const syncHash = (tab: 'overview' | 'maps'): void => {
          const nextHash = resolveDevHubHashForTab(tab);
          if (window.location.hash !== nextHash) {
            window.history.replaceState(
              null,
              '',
              `${window.location.pathname}${window.location.search}${nextHash}`
            );
          }
        };

        devLauncherView = new DevLauncherViewClass({
          root: devEditorRoot,
          initialTab,
          onTabChange: syncHash,
          onSelectMap: (selectedMap, opts) => {
            void showDevEditorView(selectedMap, Boolean(opts?.isNew));
          },
          onOpenCharacters: () => {
            void showDevCharactersView();
          },
          onOpenQuiz: () => {
            void showDevQuizView();
          },
          onOpenWorld: () => {
            void showDevWorldView();
          },
          onOpenInteractions: () => {
            void showDevInteractionsView();
          },
          onExit: showTitleView,
        });

        syncHash(initialTab);
      } finally {
        isLoadingDevModule = false;
      }
    };

    openDevLauncherRef = () => {
      void showDevLauncherView('overview');
    };

    if (window.location.hash === '#dev-characters') {
      void showDevCharactersView();
    } else if (window.location.hash === '#dev-quiz') {
      void showDevQuizView();
    } else if (window.location.hash === '#dev-world') {
      void showDevWorldView();
    } else if (window.location.hash === '#dev-interactions') {
      void showDevInteractionsView();
    } else if (window.location.hash === '#dev-maps') {
      void showDevLauncherView('maps');
    } else if (window.location.hash === '#dev') {
      void showDevLauncherView('overview');
    } else {
      titleScene?.start();
      audioEngine.setBgm('bgm_menu_atardecer');
      audioEngine.setAmbient('amb_viento_y_pajaros');
    }
    return;
  }

  // En Producción: eliminamos del DOM cualquier rastro del Modo Desarrollador e ignoramos #dev / #dev-maps / #dev-characters / #dev-quiz / #dev-world
  devEditorRoot?.remove();
  if (
    window.location.hash === '#dev' ||
    window.location.hash === '#dev-maps' ||
    window.location.hash === '#dev-characters' ||
    window.location.hash === '#dev-quiz' ||
    window.location.hash === '#dev-world' ||
    window.location.hash === '#dev-interactions'
  ) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  titleScene?.start();
  audioEngine.setBgm('bgm_menu_atardecer');
  audioEngine.setAmbient('amb_viento_y_pajaros');
}

bootstrap();
