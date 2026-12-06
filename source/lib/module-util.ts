import type { PackumentVersion } from '@npm/types';

export function isHttpModule(moduleKey: string) {
  return /^https?:\/\//i.test(moduleKey);
}

/**
Like npm-cli, `user/repo` is a GitHub repo. Package names can't contain a slash
unless they're scoped (`@scope/name`), so this isn't ambiguous.
*/
export function resolveGitHubShorthand(moduleKey: string) {
  const match = /^(?<repo>[\w-]+\/[\w\-.]+)(?:#(?<ref>[^\s#]+))?$/.exec(
    moduleKey,
  );
  if (!match) {
    return moduleKey;
  }

  const { repo, ref = 'HEAD' } = match.groups!;
  return `https://github.com/${repo}/blob/${encodeURIComponent(ref)}/package.json`;
}

export function normalizeQueryKey(key: string) {
  if (isHttpModule(key)) {
    return key;
  }

  const hashIndex = key.indexOf('#');
  return hashIndex === -1
    ? key.toLowerCase()
    : key.slice(0, hashIndex).toLowerCase() + key.slice(hashIndex);
}

const decodeRef = (ref: string) =>
  new URLSearchParams(
    `ref=${ref.replaceAll('+', '%2B').replaceAll('&', '%26')}`,
  ).get('ref')!;

/** Short description of where a package.json URL points to: `user/repo` (plus `#ref`, unless it's the default branch) for GitHub repos, the URL without protocol otherwise */
export function describeUrlSource(url: URL) {
  if (url.host === 'raw.githubusercontent.com') {
    const [owner, repository, ...segments] = url.pathname
      .split('/')
      .filter(Boolean);
    // Fully-qualified refs can contain slashes (`refs/heads/Feature/Branch`),
    // so they're taken up to the file name; any directory is indistinguishable
    // from the ref
    const isFullRef =
      segments[0] === 'refs' && ['heads', 'tags'].includes(segments[1]!);
    const isTag = isFullRef && segments[1] === 'tags';
    const [ref, ...path] = isFullRef
      ? [segments.slice(2, -1).join('/'), segments.at(-1)]
      : segments;

    if (owner && repository && ref && path.at(-1) === 'package.json') {
      // HEAD is what GitHub shorthands resolve to, i.e. the default branch
      const isDefaultRef = !isTag && ['HEAD', 'main', 'master'].includes(ref);
      return isDefaultRef
        ? `${owner}/${repository}`
        : `${owner}/${repository}#${decodeRef(ref)}`;
    }
  }

  return url.href.replace(/^[a-z]+:\/\//i, '');
}

export function resolveModule(name: string, version?: string) {
  if (version) {
    // Remove "git...#" repo URIs from version strings
    const gitless = version?.replace(/git.*#.*/v, '');
    if (version && gitless !== version) {
      // TODO: Update why this check is needed once we have real-world examples
      console.warn('Found git-based version string');
      version = gitless;
    }
  } else {
    // Parse versioned-names (e.g. "less@1.2.3")
    [name, version] = parseModuleKey(name) as [string, string];
  }

  return [name, version] as const;
}

/** Whether a dependency spec points to a repository or tarball, not a registry version */
export function isRepositorySpec(version: string) {
  return /^(?:git[+:@]|(?:github|gitlab|bitbucket|gist):|https?:|[\w-]+\/[\w\-.]+(?:#.*)?$)/i.test(
    version,
  );
}

export function getModuleKey(name: string, version: string) {
  return version ? `${name}@${version}` : name;
}

export function parseModuleKey(moduleKey: string): string[] {
  const index = moduleKey.lastIndexOf('@');
  return index > 0
    ? [moduleKey.slice(0, index), moduleKey.slice(index + 1)]
    : [moduleKey];
}

const ALIAS_RE = /npm:(?<name>@?[^@]+)(?:@(?<semver>.+))?/v;

/** Resolve a dependency to its real name and range, following npm: aliases */
export function resolveAlias(name: string, version: string) {
  const groups = ALIAS_RE.exec(version)?.groups;
  return groups
    ? ([groups['name']!, groups['semver'] ?? 'latest'] as const)
    : ([name, version] as const);
}

export function resolveDependencyAliases(pkg: PackumentVersion) {
  // Only peers are dereferenced because they're looked up by package name. The
  // other types keep their declared names, which overrides match against; they
  // get resolved by getDependencyEntries()
  for (const dependencyType of ['peerDependencies']) {
    type Dependencies = PackumentVersion['dependencies'];
    const dependencies = pkg[
      dependencyType as keyof PackumentVersion
    ] as Dependencies;
    if (!dependencies) {
      continue;
    }

    if (dependencies.constructor !== Object) {
      console.warn('Unexpected dependency object shape', {
        depType: dependencyType,
        moduleName: pkg.name,
        moduleVersion: pkg.version,
        valueType: typeof dependencies,
      });
      continue;
    }

    for (const [name, version] of Object.entries(dependencies)) {
      // Dereference npm:-prefixed aliases
      const match = ALIAS_RE.exec(version);
      if (!match) {
        continue;
      }

      const groupName = match.groups!['name'];

      // Leave aliases that would replace another dependency as-is, e.g.
      // "foo": "^2" next to "foo-1": "npm:foo@^1". See resolveAlias()
      if (
        groupName !== name &&
        groupName &&
        Object.hasOwn(dependencies, groupName)
      ) {
        continue;
      }

      // Aliases without a range use the latest version
      const groupSemver = match.groups!['semver'] ?? 'latest';
      console.log(`Resolving alias ${name} -> ${groupName}@${groupSemver}`);
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- Comes from Object.entries()
      delete dependencies[name];
      if (groupName) {
        dependencies[groupName] = groupSemver;
      }
    }
  }

  return pkg;
}
