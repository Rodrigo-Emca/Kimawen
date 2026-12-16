import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const portableRootDir = path.join(rootDir, 'PC-PORTABLE');
const tempOutDir = path.join(rootDir, '.pc-portable-tmp');
const appIconPath = path.join(rootDir, 'public', 'favicon.ico');

// Solo incluye en el paquete ejecutable los archivos estrictamente necesarios (package.json, dist/, electron/)
const ALLOWED_ROOT_ENTRIES = new Set(['package.json', 'dist', 'electron']);

function shouldIgnore(filePath) {
  if (!filePath || filePath === '') {
    return false;
  }
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const topLevel = normalized.split('/')[0];
  return !ALLOWED_ROOT_ENTRIES.has(topLevel);
}

async function readVersion() {
  const pkgRaw = await fs.readFile(path.join(rootDir, 'package.json'), 'utf8');
  const pkg = JSON.parse(pkgRaw);
  return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.1.0';
}

async function cleanPreviousPortableEntries(keepFolderName) {
  await fs.mkdir(portableRootDir, { recursive: true });
  const entries = await fs.readdir(portableRootDir);

  for (const entry of entries) {
    if (entry === keepFolderName) continue;
    try {
      await fs.rm(path.join(portableRootDir, entry), { recursive: true, force: true });
    } catch {
      // Si algún archivo antiguo sigue bloqueado por el sistema operativo, se omite sin abortar el build
    }
  }
}

async function main() {
  const version = await readVersion();
  const releaseFolderName = `Kimawen v${version}`;
  const targetDir = path.join(portableRootDir, releaseFolderName);

  await fs.access(appIconPath);
  await fs.rm(tempOutDir, { recursive: true, force: true });
  await fs.mkdir(portableRootDir, { recursive: true });
  await fs.rm(targetDir, { recursive: true, force: true });

  const [packagedDir] = await packager({
    dir: rootDir,
    name: 'Kimawen',
    executableName: 'Kimawen',
    icon: appIconPath,
    platform: 'win32',
    arch: 'x64',
    out: tempOutDir,
    overwrite: true,
    // asar: false evita bloqueos EBUSY en Windows cuando el IDE/explorador inspecciona archivos .asar
    asar: false,
    prune: false,
    ignore: shouldIgnore,
  });

  await fs.rename(packagedDir, targetDir);
  await fs.rm(tempOutDir, { recursive: true, force: true });
  await cleanPreviousPortableEntries(releaseFolderName);

  const exePath = path.join(targetDir, 'Kimawen.exe');
  console.log(`Versión PC portable generada en: ${exePath}`);
}

main().catch((error) => {
  console.error('Error al generar la versión PC portable:', error);
  process.exitCode = 1;
});
