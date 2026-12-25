import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDevAudioPlugin } from './scripts/vite-dev-audio-plugin.mjs';
import { createDevCharactersPlugin } from './scripts/vite-dev-characters-plugin.mjs';
import { createDevInteractionsPlugin } from './scripts/vite-dev-interactions-plugin.mjs';
import { createDevMapsPlugin } from './scripts/vite-dev-maps-plugin.mjs';
import { createDevQuizPlugin } from './scripts/vite-dev-quiz-plugin.mjs';
import { createDevWorldPlugin } from './scripts/vite-dev-world-plugin.mjs';
import { createEditableWorldPlugin } from './scripts/vite-dev-editable-world-plugin.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const audioDir = resolve(__dirname, 'public', 'audio');
const mapsDir = resolve(__dirname, 'public', 'maps');
const charactersCatalogPath = resolve(__dirname, 'src', 'core', 'characters', 'catalog-data.json');
const quizConfigPath = resolve(__dirname, 'src', 'core', 'characters', 'quiz-data.json');
const gameplayConfigPath = resolve(__dirname, 'src', 'core', 'gameplay', 'gameplay-data.json');
const worldAtlasPath = resolve(__dirname, 'public', 'world', 'world-atlas.json');
const editableWorldPath = resolve(__dirname, 'public', 'world-editable', 'editable-world.json');

// Configuración específica para desarrollo local y túneles (Cloudflare, ngrok, VS Code Dev Tunnels)
export default {
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(
      process.env.AMPLIFY_BACKEND_URL ?? process.env.VITE_AMPLIFY_BACKEND_URL ?? ''
    ),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ??
        process.env.VITE_AMPLIFY_BACKEND_PUBLISHABLE_KEY ??
        ''
    ),
  },
  plugins: [
    createDevAudioPlugin(audioDir),
    createDevMapsPlugin(mapsDir),
    createDevCharactersPlugin(charactersCatalogPath),
    createDevQuizPlugin(quizConfigPath),
    createDevInteractionsPlugin(gameplayConfigPath),
    createDevWorldPlugin(worldAtlasPath),
    createEditableWorldPlugin(editableWorldPath),
  ],
  server: {
    host: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    allowedHosts: true,
  },
};
