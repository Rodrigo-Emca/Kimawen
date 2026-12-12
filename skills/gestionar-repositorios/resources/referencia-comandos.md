# Referencia Rápida de Comandos Git — Flujo de 3 Niveles (PowerShell)

Comandos preparados para operar en espejo sobre `Kymos-Frontend` y `Kymos-Backend` desde la raíz del workspace (`C:\Users\Users\Desktop\Repositorios\Kymos`).

## 1. Verificar estado y ramas de ambos repositorios

```powershell
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  Write-Host "=== $repo ==="
  git -C $repo status --short --branch
  git -C $repo branch -a
}
```

## 2. Verificar que solo Frontend y Backend son repositorios Git

```powershell
foreach ($dir in @(".", "skills", "referencias", "Kymos-Frontend", "Kymos-Backend")) {
  Write-Host "$dir -> .git:" (Test-Path (Join-Path $dir ".git"))
}
```

## 3. Crear una rama de 3er nivel en ESPEJO (siempre desde `develop` en ambos repos)

```powershell
# Ejemplo: siguiente número 008, tipo feature, título "Skins de personajes"
$rama = "008-feature-skins-de-personajes"
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo checkout develop
  git -C $repo checkout -b $rama
}
```

## 4. Integrar rama de 3er nivel en `develop` (Testing)

```powershell
$rama = "008-feature-skins-de-personajes"
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo checkout develop
  git -C $repo merge --no-ff $rama -m "#008 - MERGE - Integrar $rama en develop"
}
```

## 5. Promover `develop` a `main` (Producción) y etiquetar release SemVer

```powershell
$version = "v0.1.0"
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo checkout main
  git -C $repo merge --no-ff develop -m "$version - RELEASE - Promover develop a main para release $version"
  git -C $repo tag -a $version -m "Release $version"
}
```

## 6. Subir ramas y tags al remoto (solo cuando el usuario lo solicite)

```powershell
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo push -u origin main develop
}
```

Para subir una rama de 3er nivel en ambos repos:

```powershell
$rama = "001-inicio-de-proyecto"
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo push -u origin $rama
}
```

Para subir `main` y tags tras un release:

```powershell
foreach ($repo in @("Kymos-Frontend", "Kymos-Backend")) {
  git -C $repo push origin main --follow-tags
}
```
