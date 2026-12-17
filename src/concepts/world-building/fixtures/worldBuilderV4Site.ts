/**
 * The engine's own v4 single-room example — a PINNED SNAPSHOT.
 *
 * `worldBuilderV4Site.yaml` is based on the toolkit's
 * `rulebooks/dnd5e/encounter/dungeonspec/testdata/world-builder-v4-site.yaml`
 * at `rulebooks/dnd5e/encounter/v0.152.0`. It differs only in the placement
 * weapon keys (#1847). This is the version 5 conversion with
 * `room.room.regions` in place of `walkableHexes` and no `workspace`.
 *
 * RE-PINNED for options (rpg-toolkit#2039): the faction's social
 * `intimidated` table retired (a social trigger is no longer a table key) and
 * `goblin-1` carries the line it is spoken to by, on its binding.
 *
 * RE-PINNED for declarations and bindings (rpg-toolkit#1902):
 * `monsterDeclarations` carries identity and start; faction membership now
 * lives in the ID-keyed `monsterBindings`.
 *
 * IT IS A SNAPSHOT, NOT THE ENGINE'S FILE, and it will move again. A pin is a
 * known point, never a claim of sameness; when the engine's example drifts the
 * fixture is re-pinned in the change that reconciles the grammar.
 *
 * # Why it earns its place
 *
 * This is the only document in the project written by the ENGINE TEAM to
 * exercise every v4 key at once — a root site scope carrying a faction's
 * `temper` MIX and its inherited `on:` table, a `dispositions` pair with an
 * `until`, `monsterDeclarations` with membership bound for one creature,
 * and `monsterBindings` overriding `on`, `temper` and `weapons`. It is
 * therefore the only real test of whether the builder reads the form the
 * engine accepts.
 *
 * # What it proves, and what it does not
 *
 * It is a PARSE fixture: it proves the dialect the engine compiles is the
 * dialect the builder reads. It is not a golden of the builder's own output —
 * the encoder has its own canonical style, so a parsed document re-emitted is
 * the builder's spelling of the same document, not the authored bytes. The
 * round-trip this guards is therefore `emit(parse(emit(parse(t)))) ===
 * emit(parse(t))`, the same idempotence `referenceTomb.test.ts` asserts.
 */
import { decodeSingleRoomDungeon } from '../singleRoomDungeon';
import worldBuilderV4SiteYaml from './worldBuilderV4Site.yaml?raw';

/** The fixture's exact bytes, asserted in the test so no formatter and no
 * hand-edit can change the copy unnoticed — the same reason
 * `reference-front-room.yaml` is pinned.
 *
 * The hash does NOT pin the copy to the toolkit's file: it proves the bytes are
 * the pinned migrated copy, so the test keeps passing after
 * upstream moves.
 * That is a property of any hash-pinned snapshot. */
export const WORLD_BUILDER_V4_SITE_YAML = worldBuilderV4SiteYaml;

/** SHA-256 of this fixture, not the historical or current toolkit file. */
export const WORLD_BUILDER_V4_SITE_SHA256 =
  '2f767e109de489ffe6b1682ebc0c1b2c700f82f74e1248aa32b8c7ef83fdbfde';

export function decodeWorldBuilderV4Site() {
  return decodeSingleRoomDungeon(WORLD_BUILDER_V4_SITE_YAML);
}
