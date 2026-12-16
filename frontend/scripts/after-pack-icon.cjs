const fs = require('node:fs/promises');
const path = require('node:path');
const { load: loadResedit } = require('resedit/cjs');

/**
 * Hook `afterPack` para electron-builder:
 * Incrusta `public/favicon.ico` dentro de `Kimawen.exe` usando `resedit` en puro JS,
 * evitando la descarga de `winCodeSign` (que falla en Windows sin privilegios de symlink
 * cuando `signAndEditExecutable` es `false`).
 */
module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const productFilename = context.packager.appInfo.productFilename || 'Kimawen';
  const exePath = path.join(context.appOutDir, `${productFilename}.exe`);
  const iconPath = path.resolve(__dirname, '..', 'public', 'favicon.ico');

  const [resedit, exeData, iconData] = await Promise.all([
    loadResedit(),
    fs.readFile(exePath),
    fs.readFile(iconPath),
  ]);

  const exe = resedit.NtExecutable.from(exeData, { ignoreCert: true });
  const res = resedit.NtExecutableResource.from(exe);
  const existingIconGroups = resedit.Resource.IconGroupEntry.fromEntries(res.entries);

  if (existingIconGroups.length === 0) {
    throw new Error(`No se encontró grupo de íconos en ${exePath}`);
  }

  const iconFile = resedit.Data.IconFile.from(iconData);
  resedit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    existingIconGroups[0].id,
    existingIconGroups[0].lang,
    iconFile.icons.map((item) => item.data)
  );

  res.outputResource(exe);
  await fs.writeFile(exePath, Buffer.from(exe.generate()));
};
