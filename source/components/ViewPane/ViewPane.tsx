import { useEffect, useId, useRef, useState, type HTMLProps } from 'react';
import useCustomModuleLinks, {
  DEFAULT_CUSTOM_MODULE_LINKS,
} from '../../hooks/useCustomModuleLinks.ts';
import useHashParam from '../../hooks/useHashParam.ts';
import { parseCommaList } from '../../lib/array-util.ts';
import { PARAM_DEPENDENCIES, PARAM_SIZING } from '../../lib/constants.ts';
import { cn } from '../../lib/dom.ts';
import type { DependencyKey } from '../../lib/graph-util.ts';
import { Button } from '../Button.tsx';
import RegistryInput from '../InfoPane/RegistryInput.tsx';
import {
  getCustomModuleLinksError,
  parseCustomModuleLinks,
  type LinkMetadata,
} from '../ModulePane/module-links.ts';
import { ModuleLinkButton } from '../ModulePane/ModuleLinks.tsx';
import ColorizeInput from '../ReportPane/ColorizeInput.tsx';
import { Pane } from '../ui/Pane.tsx';
import { CollapsibleSection } from '../ui/Section.tsx';
import { Toggle } from '../ui/Toggle.tsx';
import { ToolbarSection } from '../ui/Toolbar.tsx';
import * as styles from './ViewPane.module.css';

// Sample package for previewing and validating link templates
const PREVIEW_METADATA: LinkMetadata = {
  name: '@eslint/js',
  version: '10.0.1',
  repository: 'https://github.com/eslint/eslint',
  homepage: 'https://eslint.org',
};

export default function ViewPane(props: HTMLProps<HTMLDivElement>) {
  const [customLinks, setCustomLinks] = useCustomModuleLinks();
  const [shouldOpenPreferences] = useState(
    () => customLinks !== DEFAULT_CUSTOM_MODULE_LINKS,
  );
  const customLinksRef = useRef<HTMLTextAreaElement>(null);
  const customLinksId = useId();
  const hasDefaultLinks = customLinks === DEFAULT_CUSTOM_MODULE_LINKS;
  const [depTypes, setDepTypes] = useHashParam(PARAM_DEPENDENCIES);
  const [sizing, setSizing] = useHashParam(PARAM_SIZING);
  const customLinksError = getCustomModuleLinksError(
    customLinks,
    PREVIEW_METADATA,
  );

  useEffect(() => {
    customLinksRef.current?.setCustomValidity(customLinksError);
  }, [customLinksError]);

  const dependencyTypes = parseCommaList(depTypes) as DependencyKey[];

  const isIncludeDev = dependencyTypes.includes('devDependencies');
  const isIncludePeer = dependencyTypes.includes('peerDependencies');

  function setDependencyType(type: DependencyKey, shouldInclude: boolean) {
    const nextTypes = new Set(dependencyTypes);

    if (shouldInclude) {
      nextTypes.add(type);
    } else {
      nextTypes.delete(type);
    }

    setDepTypes([...nextTypes].toSorted().join(','));
  }

  return (
    <Pane {...props}>
      <Toggle
        checked={isIncludeDev}
        onChange={() => {
          setDependencyType('devDependencies', !isIncludeDev);
        }}
      >
        Include devDependencies
      </Toggle>

      <Toggle
        checked={isIncludePeer}
        onChange={() => {
          setDependencyType('peerDependencies', !isIncludePeer);
        }}
      >
        Include peerDependencies
      </Toggle>

      <Toggle
        checked={sizing === ''}
        onChange={() => {
          setSizing(sizing === undefined);
        }}
      >
        Size modules by unpacked size
      </Toggle>

      <hr />

      <RegistryInput />

      <hr />

      <ColorizeInput />

      <CollapsibleSection
        title="Local preferences"
        open={shouldOpenPreferences}
      >
        <div className={styles.customLinksHeader}>
          <label htmlFor={customLinksId}>
            Custom link providers for Module tab
          </label>
          {!hasDefaultLinks && (
            <Button
              onClick={() => {
                setCustomLinks(DEFAULT_CUSTOM_MODULE_LINKS);
              }}
            >
              Reset to defaults
            </Button>
          )}
        </div>
        <textarea
          ref={customLinksRef}
          id={customLinksId}
          aria-label="Custom link providers for Module tab"
          className={cn(
            styles.customLinks,
            hasDefaultLinks ? styles.customLinksDefault : undefined,
          )}
          placeholder="npmx,https://npmx.dev/package/{name}@{version}"
          rows={1}
          value={customLinks}
          onChange={event => {
            const { currentTarget } = event;
            currentTarget.setCustomValidity(
              getCustomModuleLinksError(currentTarget.value, PREVIEW_METADATA),
            );
            currentTarget.reportValidity();
            setCustomLinks(currentTarget.value);
          }}
        />
        <div className={styles.customLinksPreviewRow}>
          Preview
          <div aria-label="Preview of Module tab link buttons" role="group">
            <ToolbarSection>
              {parseCustomModuleLinks(customLinks, PREVIEW_METADATA).map(
                ({ label, href }) => (
                  <ModuleLinkButton
                    key={`${label}:${href}`}
                    label={label}
                    href={href}
                  />
                ),
              )}
            </ToolbarSection>
          </div>
        </div>
        <p className={styles.customLinksHelp}>
          CSV: one link per line with label,URL columns.
          <br />
          {'{name} and {version} are URL-encoded;'}
          <br />
          {
            '{+name} and {+version} preserve reserved characters, e.g. @eslint/css'
          }
        </p>
      </CollapsibleSection>
    </Pane>
  );
}
