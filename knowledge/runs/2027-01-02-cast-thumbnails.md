# Run — 2027-01-02 — Cast family thumbnails

## Shipped

[Web #1276](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1276): the shared `NpcLookPicker` reads the private NPC subtree's optional default image index. The selected character stays live in `CastPreview`. No notebook implementation, list semantics or persistence changes.

## Decided

Key by exact appearance, standing hash and crop. Check provider manifest and selection digests; reject anything other than local digest-named images. Load the selected card eagerly. If the index fails or times out, use existing capture and retry the index on the next open; if a single image fails, recover that entry only. Head crops and style/palette controls remain live.

## Found

[Early check](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1276#issuecomment-8311377929): local Chrome with SwiftShader, 1440×940. The Studio component's cold visible grid fell from 8.30 s to 0.25 s, the isolated notebook's from 10.79 s to 0.41 s. Grid alone: 209 prepared images, no GLB requests. Not a production benchmark.

## Mistaken

A same-page reopen made the old picker look fast because its in-memory captures were already present. Include a fresh browser and a cache-cleared reload, and measure the visible grid rather than assuming the first fifteen entries are visible.
