# Referencia Rápida de Comandos Git — Monorepo Kimawen (PowerShell)

Comandos preparados para operar sobre el monorepo unificado **`Kimawen`** desde la raíz del workspace (`C:\Users\Users\Desktop\Repositorios\Kimawen`).

## 1. Verificar estado y ramas

```powershell
git status --short --branch
git branch -a
```

## 2. Crear una rama de 3er nivel (siempre desde `develop`)

```powershell
# Ejemplo: siguiente número histórico 013, tipo mejora
$rama = "013-mejora-rebranding-kymos-a-kimawen"
git checkout develop
git checkout -b $rama
```

## 3. Integrar rama de 3er nivel en `develop` (Testing)

```powershell
$rama = "013-mejora-rebranding-kymos-a-kimawen"
git checkout develop
git merge --no-ff $rama -m "#013 - MERGE - Integrar $rama en develop"
```

## 4. Promover `develop` a `main` (Producción) y etiquetar release SemVer

```powershell
$version = "v0.2.2"
git checkout main
git merge --no-ff develop -m "$version - RELEASE - Promover develop a main para release $version"
git tag -a $version -m "Release $version"
```

## 5. Subir ramas y tags al remoto (solo cuando el usuario lo solicite)

```powershell
# Subir una rama de 3er nivel
git push -u origin 013-mejora-rebranding-kymos-a-kimawen

# Subir develop
git push origin develop

# Subir main y tags tras un release
git push origin main --follow-tags
```

## 6. Limpiar Preview Environments residuales en AWS Amplify Gen 3 (al actualizar `develop`)

```powershell
# Listar todas las ramas de backend activas (conservar solo `develop` en preview y `production` en production)
aws amplifygen3 branch list --all --profile Kimawen

# Eliminar una rama residual del entorno preview (solo tras confirmación del usuario)
aws amplifygen3 branch delete --name <nombre-rama-residual> --env preview --app kimawen --yes --profile Kimawen
```

## 7. Comprobar versión actual de Ejecutable PC y Portable (al pasar `develop` → `main`)

```powershell
Get-ChildItem -Path "frontend\PC-PORTABLE", "frontend\PC-INSTALADOR" -ErrorAction SilentlyContinue | Format-Table Name, LastWriteTime -AutoSize
```
