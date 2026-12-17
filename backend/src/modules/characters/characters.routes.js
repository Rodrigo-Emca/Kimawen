import { sendJson } from '../../http/responses.js';
import { createAmplifyAuthVerifier } from '../auth/auth.middleware.js';

async function resolveOptionalUserId(req, res, config, authVerifier) {
  const verifier = authVerifier ?? createAmplifyAuthVerifier(config);
  if (!verifier) return null;
  try {
    const result = await verifier(req, res, { config });
    return result?.authenticated && result.user?.id ? result.user.id : null;
  } catch {
    return null;
  }
}

export function registerCharactersRoutes(router, savesService, config, { authVerifier } = {}) {
  router.get('/api/characters/check-name', async (req, res, { url, config: reqConfig }) => {
    const rawName = url.searchParams.get('name') ?? '';
    const requesterPlayerId = await resolveOptionalUserId(req, res, reqConfig, authVerifier);
    const result = await savesService.checkCharacterNameAvailability(rawName, requesterPlayerId);

    const isFormatError = !result.valid && result.code !== 'taken';
    sendJson(
      res,
      isFormatError ? 400 : 200,
      {
        ok: !isFormatError,
        ...result,
      },
      reqConfig.corsOrigin
    );
  });
}
