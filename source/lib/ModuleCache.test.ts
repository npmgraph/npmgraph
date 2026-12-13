import type { PackumentVersion } from '@npm/types';
import { describe, expect, it, vi } from 'vitest';
import fetchJson from './fetchJson.ts';
import {
  cacheLocalPackage,
  getCachedModule,
  getModule,
  queryModuleCache,
  QueryType,
} from './ModuleCache.ts';

vi.mock('./fetchJson.ts', () => ({ default: vi.fn() }));
vi.mock('./registry-util.ts', () => ({
  getRegistry: () => 'test://registry',
}));

const local = (pkg: Record<string, unknown>) =>
  cacheLocalPackage(pkg as unknown as PackumentVersion);

describe('local packages', () => {
  it('are returned as local modules', async () => {
    const module = local({ name: 'local-module', version: '1.0.0' });

    await expect(getModule('local-module@1.0.0')).resolves.toBe(module);
    expect(getCachedModule('local-module@1.0.0')).toBe(module);
    expect(module.isLocal).toBe(true);
  });

  it('are labeled by upload', () => {
    expect(local({ name: 'labeled-module', version: '1.0.0' }).source).toBe(
      'upload: labeled-module@1.0.0',
    );
  });

  it('reflect changes when re-added with the same name and version', async () => {
    const pkg = { name: 'edited-module', version: '1.0.0' };
    local({ ...pkg, dependencies: { a: '1' } });
    await getModule('edited-module@1.0.0');

    local({ ...pkg, dependencies: { b: '1' } });
    const module = await getModule('edited-module@1.0.0');

    expect(module.package.dependencies).toEqual({ b: '1' });
  });

  it('reflect changes when re-added without a version', async () => {
    const name = 'unversioned-module';
    const dependencies = async () => {
      const { package: pkg } = await getModule(name);
      return pkg.dependencies;
    };

    local({ name, dependencies: { a: '1' } });
    await expect(dependencies()).resolves.toEqual({
      a: '1',
    });

    local({ name, dependencies: { b: '1' } });
    await expect(dependencies()).resolves.toEqual({
      b: '1',
    });
  });
});

describe('GitHub repos', () => {
  it.each([
    [
      'npmgraph/npmgraph#drop-hooks',
      'https://raw.githubusercontent.com/npmgraph/npmgraph/drop-hooks/package.json',
      'npmgraph/npmgraph#drop-hooks',
    ],
    [
      'branch-user/branch-repo#Feature/Branch',
      'https://raw.githubusercontent.com/branch-user/branch-repo/Feature%2FBranch/package.json',
      'branch-user/branch-repo#Feature/Branch',
    ],
    [
      'https://github.com/npmgraph/npmgraph/raw/refs/heads/drop-hooks/package.json',
      'https://raw.githubusercontent.com/npmgraph/npmgraph/refs/heads/drop-hooks/package.json',
      'npmgraph/npmgraph#drop-hooks',
    ],
    [
      'https://github.com/root-user/root-repo',
      'https://raw.githubusercontent.com/root-user/root-repo/HEAD/package.json',
      'root-user/root-repo',
    ],
    [
      'https://github.com/root-user/trailing-repo/',
      'https://raw.githubusercontent.com/root-user/trailing-repo/HEAD/package.json',
      'root-user/trailing-repo',
    ],
    [
      'https://github.com/blob-user/blob-repo/blob/main/packages/blob/package.json',
      'https://raw.githubusercontent.com/blob-user/blob-repo/main/packages/blob/package.json',
      'blob-user/blob-repo',
    ],
    [
      'https://example.com/blob/package.json',
      'https://example.com/blob/package.json',
      'example.com/blob/package.json',
    ],
  ])('fetches %s as a package manifest', async (input, expected, source) => {
    vi.mocked(fetchJson).mockResolvedValueOnce({
      name: `package-${input}`,
      version: '1.0.0',
    });

    const module = await getModule(input);

    expect(String(vi.mocked(fetchJson).mock.lastCall?.[0])).toBe(expected);
    expect(module.source).toBe(source);
  });

  it('are loaded from user/repo', async () => {
    const pkg = { name: 'shorthand-package', version: '1.0.0' };
    vi.mocked(fetchJson).mockResolvedValueOnce(pkg);

    const module = await getModule('some-user/some-repo');

    expect(module.key).toBe('shorthand-package@1.0.0');
    expect(String(vi.mocked(fetchJson).mock.lastCall?.[0])).toBe(
      'https://raw.githubusercontent.com/some-user/some-repo/HEAD/package.json',
    );
  });

  it('are labeled by user/repo regardless of name and version', async () => {
    vi.mocked(fetchJson).mockResolvedValueOnce({
      name: 'labeled-package',
      version: '2.0.0',
    });

    const module = await getModule('labeled-user/labeled-repo');

    expect(module.source).toBe('labeled-user/labeled-repo');
  });
});

describe('stub modules', () => {
  it('can be selected by their key', async () => {
    vi.mocked(fetchJson).mockRejectedValue(new Error('404'));
    const stub = await getModule('missing-module@^1.2.3');

    expect(stub.isStub).toBe(true);
    for (const query of ['missing-module@^1.2.3', 'missing-module']) {
      expect([...queryModuleCache(QueryType.Default, query).values()]).toEqual([
        stub,
      ]);
    }

    expect(queryModuleCache(QueryType.Default, 'missing-module@^2').size).toBe(
      0,
    );
  });
});
