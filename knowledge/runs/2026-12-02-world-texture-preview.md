## shipped

- Added atlas catalog support for literal material-selector names containing spaces and punctuation, with reader/stager and instance-local apply/reset coverage; no Studio layout, generated provider pin, runtime asset or backend change. [S2](https://github.com/KirkDiggler/rpg-project/issues/1445)

## decided

- Kept identifiers and node selectors strict while accepting the literal material names GLTFLoader preserves; empty, padded and control-character names still refuse rather than being silently normalized. [S2](https://github.com/KirkDiggler/rpg-project/issues/1445)
- Reused the existing private preview mount and material renderer for an isolated trial rather than modifying Kirk's Studio UX work or operator stack. [Story](https://github.com/KirkDiggler/rpg-project/issues/1439)

## found

- Existing parsing rejected real names such as `house-01 - Timber`; the renderer already matched them literally. The new reader test failed before the parser change; the focused reader/stager/renderer/resolver checks then passed64 tests. [S2](https://github.com/KirkDiggler/rpg-project/issues/1445)
- The real private candidate staged337 asset bindings and12 atlas choices; three browser examples changed/reset independently using the shared renderer. This establishes the local trial, not full Studio save/Play or normal-catalog adoption. [S2](https://github.com/KirkDiggler/rpg-project/issues/1445)

## mistaken

- The first parser edit also admitted padded selector names, contrary to the existing padded-name test; retained that refusal while allowing meaningful internal spaces. [S2](https://github.com/KirkDiggler/rpg-project/issues/1445)
