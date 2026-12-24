# Petit Planet Overlay

## Stack
- Tauri v2 (Rust) + React 19 + TypeScript + Vite + Tailwind CSS v4 + SQLite FTS5 (`pnpm`).

## Commandes
- `pnpm tauri dev` : lancer l'overlay en dev.
- `pnpm build` : vérifier TypeScript (`tsc`) et build Vite (`dist/`).
- `cargo check --manifest-path src-tauri/Cargo.toml` : vérifier le backend Rust.

## Structure
- `src/components/{shell,dock,bookmarks,compendium,map,notes,ai}/` : modules UI.
- `src/{db,services,theme}/` : persistance SQLite, services, thème.
- `src-tauri/{src,capabilities,tauri.conf.json}` : backend Rust, IPC, fenêtre, raccourcis.

## Interdictions
- Ne jamais lire ou modifier `src-tauri/target/`, `node_modules/`, `dist/`, `*.db`.
- Ne jamais installer de dépendances ni lancer de build lourd sans confirmation.

## Règle de sortie obligatoire
- Style télégraphique : zéro blabla, zéro explication évidente.
- Afficher uniquement diffs, erreurs exactes ou listes de fichiers.
- Lancer les commandes verbeuses dans `context-mode` sandbox.
