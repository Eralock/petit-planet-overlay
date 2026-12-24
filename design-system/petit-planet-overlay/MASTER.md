# Design System — Petit Planet Overlay

> **Direction artistique :** Carnet & Herbier Botanique Cozy Fantasy  
> **Densité :** 8/10 (Overlay compagnon dense et lisible) | **Motion :** 3/10 (Micro-interactions douces 160–240ms)

---

## 1. Palette & Tokens (`src/theme/tokens.css`)

| Rôle | Token CSS | Valeur | Usage |
|------|-----------|--------|-------|
| Bambou | `--color-bamboo` | `#7BA382` | Accents botaniques, icônes actives, bordures fines |
| Céladon | `--color-celadon` | `#4B6E55` | Surfaces actives, rubans d'onglets, badges naturels |
| Parchemin Ivoire | `--color-parchment` | `#F4EFE6` | Texte principal haute lisibilité, titres, enluminures |
| Fleur de Prunier | `--color-plum` | `#E28F88` | Accents floraux, alertes douces, repères chaleureux |
| Or Stellaire | `--color-stellar` | `#D8B46A` | Mode Oracle IA, boussole, étoiles, états privilégiés |
| Encre Sombre | `--color-ink` | `#181E1A` | Fond profond, contrastes sur parchemin/or |
| Verre Dépoli Mat | `--surface-matte-bg` | `rgba(20, 26, 23, 0.78)` | Fond principal lisible sur jeu clair ou sombre |

### Surface Mat Overlay
- `background-color: rgba(20, 26, 23, 0.78);`
- `backdrop-filter: blur(18px) saturate(115%);`
- Grain papier/mat SVG inline (`feTurbulence`) à faible opacité (`0.045`, `pointer-events: none`).

---

## 2. Typographie

- **Display / Titres carnet :** `"Cormorant Garamond", "Georgia", "Times New Roman", serif`
- **Interface / Corps :** `"Cabin", "Segoe UI", system-ui, sans-serif`
- **Données / Raccourcis :** `"JetBrains Mono", "Cascadia Mono", ui-monospace, monospace`

---

## 3. Règles d'Interaction & Accessibilité

- Zéro gradient néon, violet ou bleu IA générique.
- Décorations SVG (`FantasyFrame`) strictement en `pointer-events-none` et `aria-hidden="true"`.
- Transitions courtes (`160ms–240ms`, `cubic-bezier(0.22, 1, 0.36, 1)`), respect strict de `prefers-reduced-motion`.
- États `focus-visible` nets en bambou (`#7BA382`) ou or stellaire (`#D8B46A`).
- Contraste texte parchemin `#F4EFE6` sur surface mate `#141A17` > 12:1.
