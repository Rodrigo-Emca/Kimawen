# 15 - Autenticación Email y Google, Logo Oficial y Páginas Legales

- **Fecha:** 16/12/2026
- **Rama:** `014-feature-auth-email-y-google`
- **Tareas asociadas:** `T-002` (Completada)

---

## 1. Objetivo
Integrar acceso de cuentas con **Email + contraseña** (con verificación obligatoria por correo y recuperación de contraseña) y **Google OAuth 2.0** utilizando el motor nativo de **AWS Amplify Gen 3 Auth**, manteniendo el **modo invitado local** opcional para jugar sin cuenta. Incorporar además el **logotipo oficial de Kimawen** y las páginas públicas legales requeridas por Google Auth Platform.

---

## 2. Cambios realizados

### Identidad visual y páginas legales públicas
- **Logotipo oficial (Mezcla 3 · «K» con enredadera y farol de orbe celeste espiritual):**
  - `frontend/public/assets/brand/kimawen-logo-120.png` (`120×120` px PNG)
  - `frontend/public/assets/brand/kimawen-logo-256.png` (`256×256` px PNG)
  - `frontend/public/favicon.png` (`64×64` px) y `frontend/public/favicon.ico` (multi-resolución `16/32/48/256` enlazado en `frontend/index.html` y `frontend/electron/main.cjs`).
- **Páginas públicas legales:**
  - `frontend/public/privacidad.html` (`Política de Privacidad`, contacto `kimawen.studio@gmail.com`).
  - `frontend/public/terminos.html` (`Condiciones del Servicio`).

### Configuración Vite e integración Amplify Gen 3 Auth
- Instalado `@aws-amplifygen3/backend-client-js` en `frontend/package.json`.
- Creado `frontend/vite.config.ts` y actualizado `frontend/vite.tunnel.config.mjs` para inyectar en build `import.meta.env.AMPLIFY_BACKEND_URL` e `import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY` (más tipos en `frontend/src/vite-env.d.ts`).
- Creado `frontend/src/core/services/auth-service.ts` (`KimawenAuthService`):
  - Inicialización automática de sesión en carga raíz (indispensable para intercambiar códigos OAuth de retorno en token mode).
  - Registro por email con `callbackURL` y flujo `requireEmailVerification: true`, reenvío de confirmación, login email/contraseña, login social con Google (`signIn.social`), recuperación y restablecimiento de contraseña (`?auth_action=reset-password&token=...`), edición de nombre visible y cierre de sesión.
  - Mapeo completo de códigos de error a mensajes claros en español y degradación limpia a modo invitado offline cuando no hay backend configurado localmente.
- Creado `frontend/src/ui/title-menu/account-modal.ts` + `frontend/src/styles/account-modal.css`:
  - Modal Pixel Art / madera-dorado con el logo oficial de Kimawen, botón **Continuar con Google**, solapas **Iniciar sesión / Crear cuenta / Recuperar**, vista de perfil conectado, **eliminación definitiva de cuenta** con advertencia irreversible y confirmación escribiendo `ELIMINAR` (limpiando sesión y partida local), y enlaces a Privacidad y Condiciones del Servicio.
- Integrado en `frontend/src/main.ts` y `frontend/src/ui/title-menu/title-menu.controller.ts`, actualizando dinámicamente el botón `Cuenta · Google / Email` al estado conectado sin bloquear el modo invitado.

---

## 3. Validación
- `npm --prefix frontend test`: **20/20 archivos, 147/147 pruebas en verde** (incluyendo 9 tests en `frontend/tests/auth-service.test.ts`).
- `npm --prefix frontend run build`: `tsc --noEmit && vite build --base=./` exitoso (`0` chunks de desarrollo en `frontend/dist/`; confirmada presencia de `privacidad.html`, `terminos.html`, `favicon.ico` y `assets/brand/kimawen-logo-120.png`).
