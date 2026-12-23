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

- **Every Pokémon** (392, A–Z) with a picture, specialties, favorite flavor, ideal habitat type, habitats, likes and, for Litter Pokémon, what it litters.
- **Comfy level** (Awesome → Iffy), a ⭐ favorite button and a ✨ Bestie toggle on each card.
- **Lives in:** mark each Pokémon as living in a house or a habitat.
- **Biome scorecards:** per biome, the Environment Level (1–10), what has maxed out (trees, lights, generators, power poles), how many of its Pokémon live in houses, and hand-counted totals for each comfy level.
- **Biome:** pick where each Pokémon lives (Withered Wastelands, Bleak Beach, Rocky Ridges, Sparkling Skylands, Palette Town, Bubbly Basin).
- **Cloud islands:** name up to three in Settings, then tap the island chips on a card to mark which islands a Pokémon is on.
- **Talked to today:** a checkbox on each card for the main game (once it has a biome) and for each cloud island it's on. A bar above the filters shows today's progress per place, and "Show who's left" lists the Pokémon still to talk to. Checkmarks clear at the game's 5:00 AM reset.
- **Filters:** name, favorites, biomes (pick several, e.g. every biome but Palette Town), cloud island, specialty (plus litter item when Litter is picked), one or more than one specialty, favorite flavor, ideal habitat (Bright, Dark, Warm…), talked today, comfy / bestie, house / habitat, and event / DLC.
- **Daily challenges:** three of her own and three for the group, typed in each day; they clear at 5:00 AM when the game's day changes.
- **Lists at the top:** daily tasks (checkmarks clear at the reset time, 5:00 AM by default), Pokémon to move (type-ahead for Pokémon and places), open housing with the Pokémon planned for each house, and Pokémon not spawned yet (hidden when there are none).
- **Areas tab:** materials, items, treasure and shop unlocks for each main area and Dream Island, plus a "where can I find…" search.
- **Items and Recipes tabs:** completion checklists for items, crafting recipes and meals, with how to get each one and its DLC.
- **What Pokémon ask for:** filter items by favorite category (Glass stuff, Hard stuff…) and tag (Toy, Decoration…), so a request like "glass stuff – toy" is quick to look up. A Pokémon's likes link to those items.

The data files are built from Serebii.net (pictures from PokeAPI). Run them in this order:

```
NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-pokemon.mjs   # pokemon.json
NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-images.mjs    # img/*.webp (needs ImageMagick)
NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-items.mjs     # items.json
NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-favorites.mjs # adds tags & favorite categories to items.json (~1,900 pages)
NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-areas.mjs     # areas.json
```
