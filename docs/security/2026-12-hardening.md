# Hardening antes de Vercel (2026-12)

Programa de 20 puntos en cinco fases. La auditoría inicial (Fase 0) está en la conversación del 2026-12-06; aquí queda lo que se ha hecho y cómo se ha comprobado. Al cerrar, la tabla final.

## Fase 1 — Claves y secretos (#1–#3)

### #1 Ocultar API keys
- Variables `VITE_*` (acaban en el bundle): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_VAPID_PUBLIC_KEY`. Las tres son públicas por diseño.
- Búsqueda de `service_role`, `sb_secret_`, `PRIVATE KEY` y JWT en `src/`, `public/`, `index.html`, `vercel.json` y `.github/`: sin resultados.
- Build real (con el `.env` de desarrollo, a una carpeta temporal) escaneado con un script que busca `sb_secret_`, claves privadas, `service_role` y JWT (decodifica su `role` sin mostrar el valor). Antes se comprobó que detecta un `sb_secret_` y un JWT `service_role` falsos. Resultado: sin secretos; el bundle lleva la URL del proyecto y una clave `sb_publishable_`.

### #2 Eliminar secretos de Git
- Solo `.env.example` está versionado; `.gitignore` cubre `.env*`.
- gitleaks 8.30.1 (imagen Docker oficial) sobre todo el historial (`--all`, 96 commits): sin fugas. Antes se comprobó que detecta un token falso en un repo temporal.
- CI: job `secrets` con `gitleaks/gitleaks-action` v3.0.0 fijada por SHA; revisa los commits de cada PR y de cada push a `main`.
- GitHub: secret scanning, push protection y Dependabot security updates activos (API, 2026-12-06).

### #3 Clave pública para la base de datos
- El frontend usa la clave publishable (`sb_publishable_…`) en `VITE_SUPABASE_ANON_KEY`. La secret solo vive en los secrets de la Edge Function `send-push` y en Vault.
- Las claves legacy (`anon` y `service_role`, JWT) dejan de funcionar a final de 2026. Pendiente: poner la publishable en Vercel y, cuando nada use las legacy, desactivarlas en el Dashboard (reversible).
- Este punto se da por cerrado cuando acabe la Fase 2 (permisos de la base de datos).
