import type { PackageJSON, PackumentVersion } from '@npm/types';
import { getActivity } from '../hooks/useActivity.ts';
import { patchLocation } from '../hooks/useLocation.ts';
import {
  PARAM_PACKAGES,
  PARAM_QUERY,
  UNNAMED_PACKAGE_PREFIX,
} from './constants.ts';
import { flashError } from './flash.ts';
import { cacheLocalPackage, sanitizePackageKeys } from './ModuleCache.ts';
import { hashSet, searchSet } from './url-utility.ts';

export function isValidJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export function loadPackageJson(json: string, filename?: string): void {
  // Parse module and insert into cache
  let pkg: PackageJSON;
  try {
    pkg = JSON.parse(json);
  } catch {
    flashError(`${filename ?? 'Pasted content'} is not a valid JSON file`);
    return;
  }

  // Sanitize package contents *immediately*, so we don't risk propagating
  // possibly-sensitive fields user may have in their package.json
  pkg = sanitizePackageKeys(pkg);

  pkg.name ??= `${UNNAMED_PACKAGE_PREFIX}${crypto.randomUUID()}`;

  const module = cacheLocalPackage(pkg as PackumentVersion);

  // Set query, and attach package contents in hash
  const url = new URL(location.href);
  url.hash = '';
  const hash = hashSet(PARAM_PACKAGES, JSON.stringify([pkg]), url);
  const search = searchSet(PARAM_QUERY, module.key, url);
  patchLocation({ hash, search }, false);

  // Loading the same file twice changes nothing, so make sure there's feedback
  getActivity()?.startFor(`Loading ${filename ?? 'pasted package.json'}`);
}

export async function readFile(file: File) {
  const content = await file.text();

  loadPackageJson(content, file.name);
}
