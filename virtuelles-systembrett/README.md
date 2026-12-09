# Virtuelles Systembrett

React + Vite + Tailwind CSS 4 + Three.js. Quellcode dieses Ordners; das
kompilierte Ergebnis wird im Ordner `../virtuelles-systembrett-app/`
committet und von Jekyll/GitHub Pages unter `/virtuelles-systembrett-app/`
ausgeliefert (gleiche Methode wie `app-src/` → `assets/systembrett/`).

## Entwicklung

```bash
pnpm install
pnpm dev
```

## Build & Deployment

GitHub Pages (production und Staging) führt keinen Node-Build aus. Nach
Änderungen am Quellcode daher lokal bauen und das Ergebnis committen:

```bash
pnpm install
pnpm build
git add ../virtuelles-systembrett-app
git commit -m "Build: virtuelles Systembrett aktualisiert"
```

- Basis-URL: `/virtuelles-systembrett-app/` (in `vite.config.ts`; in der
  Figma-Make-Umgebung greift stattdessen `FIGMA_PUBLIC_URL`)
- Site-Metadaten (Titel, Beschreibung, Sprache): `.figma/make/site.json`
- Der Quellcode-Ordner ist in `_config.yml` von Jekyll ausgeschlossen,
  der Build-Output wird veröffentlicht.
