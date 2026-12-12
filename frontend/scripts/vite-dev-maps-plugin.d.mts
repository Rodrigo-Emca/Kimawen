export interface DevMapsVitePlugin {
  name: string;
  apply: 'serve';
  configureServer(server: {
    middlewares: {
      use(
        handler: (req: unknown, res: unknown, next: () => void) => Promise<void> | void
      ): void;
    };
  }): void;
}

export function createDevMapsPlugin(mapsDir?: string): DevMapsVitePlugin;
