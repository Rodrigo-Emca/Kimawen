import { createAppServer } from './app.js';
import { loadConfig } from './config/index.js';

const config = loadConfig();
const server = createAppServer({ config });

server.listen(config.port, config.host, () => {
  console.log(
    `[${config.serviceName} v${config.version}] Escuchando en http://${config.host}:${config.port} (schema: ${config.database.schema})`
  );
});
