const CUSTOM_LINKS_ERROR =
  'Each non-empty row must contain a label and a valid HTTP(S) URL separated by a comma.';

type LinkMetadata = {
  name: string;
  version: string;
  repository?: string;
  homepage?: string;
  // False for modules loaded from a URL: their name/version don't identify a registry package
  fromRegistry?: boolean;
};

// Sample package for previewing and validating link templates
export const PREVIEW_METADATA: LinkMetadata = {
  name: '@eslint/css',
  version: '2.0.1',
  repository: 'https://github.com/eslint/css',
  homepage: 'https://github.com/eslint/css#readme',
};

function parseLine(
  line: string,
  {
    name,
    version,
    repository = '',
    homepage = '',
    fromRegistry = true,
  }: LinkMetadata,
) {
  const [label = '', ...urlParts] = line.split(',');

  // Simple variables are percent-encoded; reserved expansion preserves reserved characters.
  const expansions: Record<string, string> = {
    '{name}': encodeURIComponent(name),
    '{+name}': encodeURI(name),
    '{version}': encodeURIComponent(version),
    '{+version}': encodeURI(version),
    '{repository}': repository,
    '{homepage}': homepage,
  };
  const template = urlParts.join(',').trim();
  if (!fromRegistry && /\{\+?(?:name|version)\}/.test(template)) {
    return undefined;
  }

  const href = template.replaceAll(
    /\{[^{}]+\}/g,
    expression => expansions[expression] ?? expression,
  );
  const url = URL.parse(href);

  if (
    url &&
    label.trim() &&
    /^https?:$/.test(url.protocol) &&
    !/[{}]/.test(href)
  ) {
    return { label: label.trim(), href: url.href };
  }

  return undefined;
}

export function getCustomModuleLinksError(input: string) {
  return input
    .split('\n')
    .filter(line => line.trim())
    .every(line => parseLine(line, PREVIEW_METADATA))
    ? ''
    : CUSTOM_LINKS_ERROR;
}

export function parseCustomModuleLinks(input: string, metadata: LinkMetadata) {
  return input.split('\n').flatMap(line => parseLine(line, metadata) ?? []);
}
