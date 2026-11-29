# Third-Party Notices & Asset License Audit

This document records the license audit of all external assets, fonts, and open-source software packages used in **Naval Command**. All listed components permit free redistribution, modification, and public hosting.

---

## 1. Background Music Assets (CC0 1.0 Universal — Public Domain)

All four background music files bundled under `client/public/audio/` have been verified directly against their upstream source pages as **Creative Commons Zero v1.0 Universal (CC0 1.0 — Public Domain Dedication)**, waiving all copyright and related rights worldwide. Voluntary courtesy credits are provided below:

| Local File | Upstream Title | Author / Creator | License | Verified Source URL |
| :--- | :--- | :--- | :--- | :--- |
| `client/public/audio/bgm-harbor-adventure.mp3` | *Happy Adventure (Loop)* | **TinyWorlds** | [CC0 1.0 Public Domain](https://creativecommons.org/publicdomain/zero/1.0/) | https://opengameart.org/content/happy-adventure-loop |
| `client/public/audio/bgm-island-tiki.mp3` | *Enchanted Tiki 86* | **cynicmusic** | [CC0 1.0 Public Domain](https://creativecommons.org/publicdomain/zero/1.0/) | https://opengameart.org/content/enchanted-tiki-86 |
| `client/public/audio/bgm-arcade-awake.mp3` | *Awake! (Megawall-10)* | **cynicmusic** | [CC0 1.0 Public Domain](https://creativecommons.org/publicdomain/zero/1.0/) | https://opengameart.org/content/awake-megawall-10 |
| `client/public/audio/bgm-tactical-groove.mp3` | *Tower Defense Theme* | **DST** | [CC0 1.0 Public Domain](https://creativecommons.org/publicdomain/zero/1.0/) | https://opengameart.org/content/tower-defense-theme |

*Note: All interactive arcade sound effects (cannon pops, rising combo hit chimes, bubbly water splashes, hidden-reef ricochets, crate fanfares, and alerts) are generated procedurally at runtime via the browser Web Audio API (`client/src/audio/soundEngine.ts`) using original code with zero external sample files.*

---

## 2. Typography / Web Fonts

Loaded via Google Fonts stylesheet links in `client/index.html` (no font binaries redistributed in repository):

| Font Family | License |
| :--- | :--- |
| **Inter** | [SIL Open Font License 1.1 (OFL-1.1)](https://openfontlicense.org/) |
| **JetBrains Mono** | [SIL Open Font License 1.1 (OFL-1.1)](https://openfontlicense.org/) |

---

## 3. Direct Open-Source NPM Dependencies

| Package | Version Range | Verified License |
| :--- | :--- | :--- |
| `react` | `^18.3.1` | MIT |
| `react-dom` | `^18.3.1` | MIT |
| `lucide-react` | `^0.468.0` | ISC |
| `socket.io` | `^4.8.1` | MIT |
| `socket.io-client` | `^4.8.1` | MIT |
| `express` | `^4.21.2` | MIT |
| `cors` | `^2.8.5` | MIT |
| `vite` | `^6.0.5` | MIT |
| `@vitejs/plugin-react` | `^4.3.4` | MIT |
| `tailwindcss` | `^3.4.17` | MIT |
| `postcss` | `^8.4.49` | MIT |
| `autoprefixer` | `^10.4.20` | MIT |
| `typescript` | `^5.7.2` | Apache-2.0 |
| `vitest` | `^2.1.8` | MIT |
| `tsx` | `^4.19.2` | MIT |
| `concurrently` | `^9.1.0` | MIT |
