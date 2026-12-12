import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'PC-INSTALADOR');
const tempOutDir = path.join(rootDir, '.pc-installer-tmp');

function runElectronBuilder() {
  return new Promise((resolve, reject) => {
    const binName = process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder';
    const builderBin = path.join(rootDir, 'node_modules', '.bin', binName);

    const child = spawn(
      builderBin,
      ['--win', 'nsis', '--x64', '--config', 'electron-builder.json'],
      {
        cwd: rootDir,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        env: {
          ...process.env,
          CSC_IDENTITY_AUTO_DISCOVERY: 'false',
        },
      }
    );

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`electron-builder finalizó con código ${code}`));
      }
    });
  });
}

async function main() {
  await fs.rm(tempOutDir, { recursive: true, force: true });
  await fs.rm(outDir, { recursive: true, force: true });

  await runElectronBuilder();

  const entries = await fs.readdir(tempOutDir);
  const setupExe = entries.find((name) => name.toLowerCase().endsWith('.exe'));

  if (!setupExe) {
    throw new Error('No se encontró el archivo instalador .exe generado por electron-builder.');
  }

  await fs.mkdir(outDir, { recursive: true });
  const targetPath = path.join(outDir, setupExe);
  await fs.rename(path.join(tempOutDir, setupExe), targetPath);
  await fs.rm(tempOutDir, { recursive: true, force: true });

  console.log(`Instalador completo de PC generado en: ${targetPath}`);
}

main().catch((error) => {
  console.error('Error al generar el instalador completo de PC:', error);
  process.exitCode = 1;
});
