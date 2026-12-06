import simplur from 'simplur';
import { satisfies } from 'verkit';
import { PARAM_QUERY, UNNAMED_PACKAGE } from './constants.ts';
import type {
  DependencyEntry,
  DependencyKey,
  GraphModuleInfo,
  GraphState,
} from './graph-types.ts';
import { getModuleKey, resolveAlias } from './module-utility.ts';
import type Module from './Module.ts';
import { getModule } from './ModuleCache.ts';
import {
  getChildOverrides,
  getVersionOverride,
  isOverrides,
  resolveOverrideRefs,
  type Overrides,
} from './overrides-utility.ts';
import { isOptionalPeerDependency } from './peer-dependency-utility.ts';

export type {
  DependencyKey,
  GraphModuleInfo,
  GraphState,
} from './graph-types.ts';

const FONT =
  'Roboto Condensed, Arial Narrow, Helvetica Neue Condensed, Liberation Sans Narrow, sans-serif';

const DEFAULT_STYLES = {
  GRAPH: vizStyle({
    fontsize: 16,
    fontname: FONT,
  }),
  NODE: vizStyle({
    shape: 'box',
    style: 'rounded',
    fontname: FONT,
    fontsize: 11,
    height: 0,
    width: 0,
    margin: 0.04,
  }),
  EDGE: vizStyle({
    fontsize: 10,
    fontname: FONT,
    splines: 'polyline',
  }),
};

const EDGE_ATTRIBUTES = {
  dependencies: '[color=black]',
  devDependencies: '[color=black]',
  peerDependencies: '[color=black style=dashed label="peer"]',
  peerDependenciesOptional:
    '[color=black style=dashed label="peer (optional)"]',
  optionalDependencies: '[color=black style=dashed label="optional"]',
  optionalDevDependencies: '[color=black style=dashed]', // unused
};

// Types that are installed along with the modules that depend on them
const TRANSITIVE_TYPES = new Set<DependencyKey>([
  'dependencies',
  'optionalDependencies',
]);

function getOverridesKey(overrides: Overrides): string {
  return JSON.stringify(
    Object.entries(overrides)
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [
        key,
        typeof value === 'string' ? value : getOverridesKey(value),
      ]),
  );
}

function getDependencyEntries(
  module: Module,
  dependencyTypes: Set<DependencyKey>,
  level = 0,
) {
  // We only add non-"dependencies" at the top-level, except optional ones.
  const optional = dependencyTypes.has('optionalDependencies')
    ? module.package.optionalDependencies
    : undefined;

  const dependencyEntries = new Set<DependencyEntry>();
  for (const type of dependencyTypes) {
    const dependencies = module.package[type];
    if (!dependencies) {
      continue;
    }

    // Only do one level for types that aren't installed with the module
    if (level > 0 && !TRANSITIVE_TYPES.has(type)) {
      continue;
    }

    // Get entries, adding type to each entry
    for (const [alias, range] of Object.entries(dependencies)) {
      // optionalDependencies override dependencies with the same name
      if (
        type === 'dependencies' &&
        optional &&
        Object.hasOwn(optional, alias)
      ) {
        continue;
      }

      const [name, version] = resolveAlias(alias, range);
      dependencyEntries.add({ alias, name, version, type });
    }
  }

  return dependencyEntries;
}

/**
Whether a module has dependencies of its own, which is independent from
whether they are currently shown (e.g. a collapsed module shows none).
*/
export function hasDependencies(
  module: Module,
  dependencyTypes: Set<DependencyKey>,
  level = 0,
) {
  return getDependencyEntries(module, dependencyTypes, level).size > 0;
}

/** Fetch the module dependency tree for a given query. */
export async function getGraphForQuery(
  query: string[],
  dependencyTypes: Set<DependencyKey>,
  // eslint-disable-next-line unicorn/consistent-boolean-name
  moduleFilter: (m: Module) => boolean,
  // Stops the loading of modules. The graph returned after aborting is incomplete
  signal?: AbortSignal,
) {
  const graphState: GraphState = {
    moduleInfos: new Map(),
    entryModules: new Set(),
    failedEntryModules: new Map(),
  };
  const visited = new Set<string>();

  async function _visit(
    module: Module[] | Module,
    {
      level = 0,
      currentOverrides = {},
      rootOverrides = {},
    }: {
      level?: number;
      currentOverrides?: Overrides;
      rootOverrides?: Overrides;
    } = {},
  ): Promise<GraphModuleInfo | void> {
    if (!module) {
      throw new Error('Undefined module');
    }

    // Array?  Apply to each element
    if (Array.isArray(module)) {
      await Promise.all(
        module.map(async m =>
          _visit(m, { level, currentOverrides, rootOverrides }),
        ),
      );
      return;
    }

    const visitKey = JSON.stringify([
      module.key,
      getOverridesKey(currentOverrides),
      getOverridesKey(rootOverrides),
    ]);
    if (visited.has(visitKey)) {
      return graphState.moduleInfos.get(module.key);
    }

    visited.add(visitKey);

    let info = graphState.moduleInfos.get(module.key);
    if (!info) {
      // Create object that captures info about how this module fits in the dependency graph
      info = {
        module,
        level,
        upstream: new Set(),
        downstream: new Set(),
      };
      graphState.moduleInfos.set(module.key, info);
    }

    // Get dependency entries
    const downstreamEntries = moduleFilter(module)
      ? getDependencyEntries(module, dependencyTypes, level)
      : new Set<DependencyEntry>();

    // Walk downstream dependencies
    await Promise.allSettled(
      [...downstreamEntries].map(async ({ alias, name, version, type }) => {
        // Apply version override if one exists for this dependency name and spec.
        // Like npm, match the declared name: aliases aren't overridden by their target's name
        const override = getVersionOverride(currentOverrides, alias, version);
        const [downstreamName, downstreamVersion] = override
          ? resolveAlias(alias, override)
          : [name, version];

        const downstreamModule = await getModule(
          getModuleKey(downstreamName, downstreamVersion),
          signal,
        );

        // Compute the overrides context to pass into this child's subtree
        const childOverrides = getChildOverrides(
          currentOverrides,
          rootOverrides,
          downstreamName,
          version,
        );

        const moduleInfo = await _visit(downstreamModule, {
          level: level + 1,
          currentOverrides: childOverrides,
          rootOverrides,
        });

        moduleInfo?.upstream.add({ module, type });
        info?.downstream.add({ module: downstreamModule, type });
      }),
    );

    return info;
  }

  // deep-resolve all modules in query
  await Promise.allSettled(
    query.map(async moduleKey => {
      const m = await getModule(moduleKey, signal);
      if (m.isStub) {
        graphState.failedEntryModules.set(
          moduleKey,
          m.stubError ?? new Error(`Failed to load ${moduleKey}`),
        );
      } else {
        graphState.entryModules.add(m);
        // Use overrides from the entry module's package.json, if present
        const rawOverrides = m.package.overrides;
        const rootOverrides = isOverrides(rawOverrides)
          ? resolveOverrideRefs(rawOverrides, {
              ...m.package.peerDependencies,
              ...m.package.optionalDependencies,
              ...m.package.devDependencies,
              ...m.package.dependencies,
            })
          : {};
        return _visit(m, {
          currentOverrides: rootOverrides,
          rootOverrides,
        });
      }
    }),
  );

  if (signal?.aborted) {
    return graphState;
  }

  // Second pass: resolve peer dependencies.
  // Build a name → Module[] index for O(1) lookups of already-present modules.
  const modulesByName = new Map<string, Module[]>();
  for (const { module } of graphState.moduleInfos.values()) {
    let list = modulesByName.get(module.name);
    if (!list) {
      list = [];
      modulesByName.set(module.name, list);
    }

    list.push(module);
  }

  if (dependencyTypes.has('peerDependencies')) {
    await Promise.allSettled(
      [...graphState.moduleInfos.values()].map(async info => {
        const { peerDependencies, peerDependenciesMeta } = info.module.package;
        if (!peerDependencies) {
          return;
        }

        await Promise.all(
          Object.entries(peerDependencies).map(async ([name, versionRange]) => {
            if (isOptionalPeerDependency(peerDependenciesMeta, name)) {
              return;
            }

            // Prefer an existing node that satisfies the range to avoid duplicates.
            // (e.g. react@19.2.4 is already in the graph; don't fetch react@19.2.5)
            let peerModule = modulesByName.get(name)?.find(m => {
              if (!m.version) {
                return false;
              }

              try {
                return satisfies(m.version, versionRange);
              } catch {
                return false;
              }
            });

            if (!peerModule) {
              // Not yet in graph — fetch and traverse the resolved version.
              try {
                peerModule = await getModule(
                  getModuleKey(name, versionRange),
                  signal,
                );
                if (peerModule.isStub) {
                  return;
                }

                await _visit(peerModule, { level: info.level + 1 });
                // Register in the name index so later iterations can find it.
                let list = modulesByName.get(name);
                if (!list) {
                  list = [];
                  modulesByName.set(name, list);
                }

                if (!list.includes(peerModule)) {
                  list.push(peerModule);
                }
              } catch {
                return;
              }
            }

            // Peers of level 0 modules are already included as dependencies
            const hasEdge = [...info.downstream].some(
              ({ module, type }) =>
                module === peerModule && type === 'peerDependencies',
            );
            if (hasEdge) {
              return;
            }

            info.downstream.add({
              module: peerModule,
              type: 'peerDependencies',
            });
            graphState.moduleInfos
              .get(peerModule.key)
              ?.upstream.add({ module: info.module, type: 'peerDependencies' });
          }),
        );
      }),
    );
  }

  return graphState;
}

function dotEscape(string_: string) {
  return string_.replaceAll('"', String.raw`\"`);
}

/**
Creates a GraphViz style string from an object of key-value pairs.

E.g. { shape: 'box', fontsize: 11 } -> '[shape="box" fontsize=11]'
*/
function vizStyle(
  object: Record<string, string | number | boolean | undefined>,
) {
  const pairs = Object.entries(object).map(([key, value]) => {
    // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- Covered by `default`
    switch (typeof value) {
      case 'number':
        return `${key}=${value}`;

      case 'string':
        return `${key}="${value}"`;

      case 'boolean':
        return `${key}=${value ? 'true' : 'false'}`;

      case 'undefined':
        return '';

      default:
        throw new Error('Invalid value type');
    }
  });
  return `[${pairs.filter(Boolean).join(' ')}]`;
}

// Compose directed graph document (GraphViz notation)
export function composeDOT({
  graph,
  sizing,
}: {
  graph: GraphState;
  sizing?: boolean;
}) {
  // Sort modules by [level, key]
  const entries = [...graph.moduleInfos];
  entries.sort(([aKey, a], [bKey, b]) => {
    if (a.level !== b.level) {
      return a.level - b.level;
    }

    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
  });

  const nodes = ['\n// Nodes & per-node styling'];
  const edges = ['\n// Edges & per-edge styling'];
  for (const [, { module, level, upstream, downstream }] of entries) {
    let fontsize = 11;
    const { unpackedSize } = module;
    if (sizing && unpackedSize) {
      fontsize *= Math.max(1, Math.log10(unpackedSize) - 2);
    }

    // A node is "peer-only" when it exists solely because of peer dependency
    // edges (no regular dependency pulls it in).  Give it a dashed border to
    // make it visually distinct from hard dependencies.
    // Root nodes (level === 0) are always explicitly queried, so they never
    // get a dashed border even if a peer dep edge also points to them.
    const isPeerOnly =
      level !== 0 &&
      upstream.size > 0 &&
      [...upstream].every(({ type }) => type === 'peerDependencies');

    const link = new URL(location.pathname, location.origin);
    link.searchParams.append(PARAM_QUERY, module.key);
    const customLabel =
      module.source ?? (module.isUnnamed ? UNNAMED_PACKAGE : undefined);
    const label = customLabel && dotEscape(customLabel);
    const style = isPeerOnly ? 'rounded,dashed' : undefined;
    const vs = { root: level === 0, fontsize, href: link.href, label, style };

    nodes.push(`"${dotEscape(module.key)}" ${vizStyle(vs)}`);

    if (!downstream) {
      continue;
    }

    for (const { module: dependency, type } of downstream) {
      const attributes =
        type === 'peerDependencies' &&
        isOptionalPeerDependency(
          module.package.peerDependenciesMeta,
          dependency.name,
        )
          ? EDGE_ATTRIBUTES.peerDependenciesOptional
          : EDGE_ATTRIBUTES[type];
      edges.push(
        `"${dotEscape(module.key)}" -> "${String(dependency)}" ${attributes}`,
      );
    }
  }

  const titleParts = entries
    .filter(([, m]) => m.level === 0)
    .map(([, m]) => dotEscape(m.module.name));

  const MAX_PARTS = 3;
  if (titleParts.length > MAX_PARTS) {
    titleParts.splice(
      MAX_PARTS,
      Infinity,
      simplur` and ${titleParts.length - MAX_PARTS} other module[|s]`,
    );
  }

  return [
    'digraph {',
    'rankdir="LR"',
    'labelloc="t"',
    // Uncomment to include title (which we don't per #289)
    // `label="${titleParts.join(', ')}"`,
    '// Default styles',
    `graph ${DEFAULT_STYLES.GRAPH}`,
    `node ${DEFAULT_STYLES.NODE}`,
    `edge ${DEFAULT_STYLES.EDGE}`,
    '',
    ...nodes,
    ...edges,
    ...(graph.moduleInfos.size > 1
      ? [
          `{rank=same; ${[...graph.moduleInfos.values()]
            .filter(info => info.level === 0)
            .map(info => `"${dotEscape(info.module.key)}"`)
            .join('; ')};}`,
        ]
      : []),
    '}',
  ].join('\n');
}

function mermaidEscape(string_: string) {
  return string_.replaceAll('"', '#quot;');
}

// Compose directed graph document (Mermaid flowchart notation)
export function composeMermaid({ graph }: { graph: GraphState }) {
  const entries = [...graph.moduleInfos].toSorted(
    ([aKey, a], [bKey, b]) =>
      a.level - b.level || (aKey < bKey ? -1 : aKey > bKey ? 1 : 0),
  );
  const ids = new Map(entries.map(([key], index) => [key, `n${index}`]));

  const nodes: string[] = [];
  const edges: string[] = [];
  const roots: string[] = [];
  for (const [key, { module, level, downstream }] of entries) {
    const id = ids.get(key)!;
    const label =
      module.source ?? (module.isUnnamed ? UNNAMED_PACKAGE : module.key);
    nodes.push(`  ${id}["${mermaidEscape(label)}"]`);
    if (level === 0) {
      roots.push(id);
    }

    for (const { module: dependency, type } of downstream) {
      const target = ids.get(dependency.key);
      if (!target) {
        continue;
      }

      const isOptionalPeer =
        type === 'peerDependencies' &&
        isOptionalPeerDependency(
          module.package.peerDependenciesMeta,
          dependency.name,
        );
      const arrow = {
        dependencies: '-->',
        devDependencies: '-->',
        peerDependencies: isOptionalPeer
          ? '-. "peer (optional)" .->'
          : '-. peer .->',
        optionalDependencies: '-. optional .->',
        optionalDevDependencies: '-.->',
      }[type];
      edges.push(`  ${id} ${arrow} ${target}`);
    }
  }

  return [
    'flowchart LR',
    ...nodes,
    ...edges,
    ...(roots.length > 0
      ? ['  classDef root stroke-width:3px', `  class ${roots.join(',')} root`]
      : []),
  ].join('\n');
}

export function foreachDownstream(
  module: Module,
  graph: GraphState,
  callback: (module: Module) => void,
  seen = new Set<Module>(),
) {
  const info = graph.moduleInfos.get(module.key);
  if (!info || seen.has(module)) {
    return;
  }

  seen.add(module);

  for (const downstream of info.downstream) {
    callback(downstream.module);
    foreachDownstream(downstream.module, graph, callback, seen);
  }
}

export function gatherSelectionInfo(
  graphState: GraphState,
  selectedModules: IterableIterator<Module>,
  shouldIncludeRelated = true,
) {
  // Gather *string* identifiers used to identify the various DOM elements that
  // represent the selection
  const selectedKeys = new Set<string>();
  const upstreamEdgeKeys = new Set<string>();
  const upstreamModuleKeys = new Set<string>();
  const downstreamEdgeKeys = new Set<string>();
  const downstreamModuleKeys = new Set<string>();

  function _visitUpstream(fromModule: Module, visited = new Set<Module>()) {
    if (visited.has(fromModule)) {
      return;
    }

    visited.add(fromModule);

    const info = graphState.moduleInfos.get(fromModule.key);
    if (!info) {
      return;
    }

    for (const { module } of info.upstream) {
      upstreamModuleKeys.add(module.key);
      upstreamEdgeKeys.add(`${module.key}->${fromModule.key}`);
      _visitUpstream(module, visited);
    }
  }

  function _visitDownstream(fromModule: Module, visited = new Set<Module>()) {
    if (visited.has(fromModule)) {
      return;
    }

    visited.add(fromModule);

    const info = graphState.moduleInfos.get(fromModule.key);
    if (!info) {
      return;
    }

    for (const { module } of info.downstream) {
      downstreamModuleKeys.add(module.key);
      downstreamEdgeKeys.add(`${fromModule.key}->${module.key}`);
      _visitDownstream(module, visited);
    }
  }

  for (const selectedModule of selectedModules) {
    selectedKeys.add(selectedModule.key);
    if (!shouldIncludeRelated) {
      continue;
    }

    _visitUpstream(selectedModule);
    _visitDownstream(selectedModule);
  }

  return {
    selectedKeys,
    upstreamEdgeKeys,
    upstreamModuleKeys,
    downstreamEdgeKeys,
    downstreamModuleKeys,
  };
}
