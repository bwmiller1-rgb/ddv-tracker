# Valley Tracker

A simple, phone-friendly tracker for Disney Dreamlight Valley.

- **Daily activities:** name, notes, and a "Mark complete" toggle that clears at the daily reset time.
- **Villagers:** friendship level, specialty, notes, today's gift, and a daily gift toggle.
- **Favorites:** tap the star on any card to keep it at the top of its section.
- **Sorting:** not gifted first, A–Z, or level high-to-low / low-to-high.
- **Themes:** purple, blue, or pink (Settings & backup → Color theme).

Everything is saved in your browser on that device. Use **Settings & backup → Copy backup** to keep a copy, and **Restore from backup** to load it on another device.

The whole site is the single file `index.html`.

## Pokopia Tracker

A separate tracker for Pokémon Pokopia lives in the `pokopia/` folder (its own page and its own saved data).

- **Every Pokémon** (392, A–Z) with its specialties, favorite flavor and, for Litter Pokémon, what it litters.
- **Biome:** pick where each Pokémon lives (Withered Wastelands, Bleak Beach, Rocky Ridges, Sparkling Skylands, Palette Town, Bubbly Basin).
- **Cloud islands:** name up to three in Settings, then tap the island chips on a card to mark which islands a Pokémon is on.
- **Filters:** name, biome, cloud island, specialty (plus litter item when Litter is picked), favorite flavor, and event / DLC.

The Pokémon list is `pokopia/pokemon.json`, built from Serebii.net with `NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-pokemon.mjs`.
