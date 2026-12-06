// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { writePropOwnerFixture } from './propOwnerFixtures';
import { withoutGitLocalEnvironment } from './testGitEnvironment';

const roots: string[] = [],
  repo = resolve(import.meta.dirname, '..');
const env = withoutGitLocalEnvironment(process.env);
function git(root: string, ...args: string[]): string {
  return execFileSync('git', ['-C', root, ...args], {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'prop-owner-sync-'));
  roots.push(root);
  const provider = join(root, 'provider'),
    web = join(root, 'web'),
    runtime = join(web, 'public/models/synty');
  await mkdir(provider);
  await writePropOwnerFixture(provider);
  await mkdir(join(provider, 'harness/models/custom-dice'), {
    recursive: true,
  });
  await writeFile(
    join(provider, 'harness/models/custom-dice/d20.glb'),
    'separate-die'
  );
  await writeFile(
    join(provider, 'harness/models/custom-dice/dice-tray-presets.json'),
    JSON.stringify({
      schemaVersion: 1,
      presets: [
        { presetId: 'dice.original.carved.d20', model: { path: 'd20.glb' } },
      ],
    })
  );
  git(provider, 'init', '--quiet');
  git(provider, 'config', 'user.name', 'Fixture');
  git(provider, 'config', 'user.email', 'fixture@example.invalid');
  git(provider, 'add', '.');
  git(provider, 'commit', '-qm', 'first props');
  const first = git(provider, 'rev-parse', 'HEAD');
  const output = join(web, 'src/components/hex-grid/generatedPropCatalog.ts');
  await mkdir(resolve(output, '..'), { recursive: true });
  const sync = (...flags: string[]) =>
    execFileSync('sh', [join(repo, 'scripts/sync-game-assets.sh'), ...flags], {
      env: {
        ...env,
        RPG_GAME_ASSETS_PATH: provider,
        RPG_WEB_ROOT: web,
        ASSETS_SYNC_SKIP_UPDATE: '1',
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const adopt = () =>
    execFileSync('npm', ['run', 'props:sync'], {
      cwd: repo,
      env: {
        ...env,
        RPG_GAME_ASSETS_PATH: provider,
        RPG_WEB_ROOT: web,
        ASSETS_SYNC_SKIP_UPDATE: '1',
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  return { provider, web, runtime, output, sync, adopt, first };
}
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});

it('adopts changed props through their owner, preserves other units, then checks the pin from an older HEAD', async () => {
  const f = await fixture();
  await mkdir(join(f.runtime, 'world-assets'), { recursive: true });
  await writeFile(join(f.runtime, 'world-assets/untouched.glb'), 'other-owner');
  f.sync('--props');
  expect(await readFile(join(f.runtime, 'props/book-one.glb'), 'utf8')).toBe(
    'book-one'
  );
  await writePropOwnerFixture(f.provider, 'two');
  git(f.provider, 'add', '.');
  git(f.provider, 'commit', '-qm', 'changed book and family');
  const second = git(f.provider, 'rev-parse', 'HEAD');
  f.adopt();
  expect(await readFile(join(f.runtime, 'props/book-two.glb'), 'utf8')).toBe(
    'book-two'
  );
  expect(await readFile(f.output, 'utf8')).toContain(second);
  expect(
    await readFile(join(f.runtime, 'world-assets/untouched.glb'), 'utf8')
  ).toBe('other-owner');
  git(f.provider, 'checkout', '--detach', f.first);
  f.sync('--pinned-runtime');
  f.sync('--props', '--check');
  expect(await readFile(join(f.runtime, 'props/book-two.glb'), 'utf8')).toBe(
    'book-two'
  );
  expect(
    await readFile(join(f.web, 'public/models/custom-dice/d20.glb'), 'utf8')
  ).toBe('separate-die');
  await writeFile(join(f.runtime, 'thumbnails/props/book.png'), 'corrupt');
  expect(() => f.sync('--props', '--check')).toThrow();
});

it('refuses mismatched committed recipes before a pinned sync changes the destination', async () => {
  const f = await fixture();
  f.sync('--props');
  const before = await readFile(join(f.runtime, 'props/book-one.glb'));
  await writePropOwnerFixture(f.provider, 'two');
  git(f.provider, 'add', '.');
  git(f.provider, 'commit', '-qm', 'new models');
  const second = git(f.provider, 'rev-parse', 'HEAD');
  const metadata = await readFile(f.output, 'utf8');
  await writeFile(f.output, metadata.replace(f.first, second));
  expect(() => f.sync('--pinned-runtime')).toThrow(
    /stale generated prop catalog/
  );
  expect(await readFile(join(f.runtime, 'props/book-one.glb'))).toEqual(before);
});

it('rejects an invalid new provider before changing an installed prop unit or its pin', async () => {
  const f = await fixture();
  f.sync('--props');
  const before = await readFile(f.output);
  await writeFile(
    join(f.provider, 'harness/models/synty/thumbnails/props/book.png'),
    'invalid'
  );
  git(f.provider, 'add', '.');
  git(f.provider, 'commit', '-qm', 'bad thumbnail');
  expect(() => f.sync('--props')).toThrow(/thumbnail.*PNG/);
  expect(await readFile(f.output)).toEqual(before);
  expect(await readFile(join(f.runtime, 'props/book-one.glb'), 'utf8')).toBe(
    'book-one'
  );
});
