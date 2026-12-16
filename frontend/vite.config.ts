import { defineConfig } from 'vite';

export default defineConfig({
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
});
