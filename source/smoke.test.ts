// Smoke tests: load the built app (dist/) in an iframe and check that graphs render.
// Run `npm run build` first.
import { $, $$, $$optional } from 'select-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { locators, page, userEvent, type Locator } from 'vitest/browser';

declare module 'vitest/browser' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- needed for declaration merging
  interface LocatorSelectors {
    getByCSS: (css: string) => Locator;
  }
}

locators.extend({ getByCSS: css => `css=${css}` });

const TIMEOUT = 30_000;

let iframe: HTMLIFrameElement;
let errors: string[] = [];

const win = () => iframe.contentWindow!;
const frameDocument = () => iframe.contentDocument!;
const app = () => page.frameLocator(page.elementLocator(iframe));

const node = (module = '') =>
  app()
    .getByCSS(`svg g.node${module && `[data-module^="${module}"]`}`)
    .first();

const searchValue = () => $('input#search-field', frameDocument()).value;

const tab = (name: string) => app().getByRole('tab', { name, exact: true });

const toggle = (label: string) =>
  app().getByRole('switch', { name: label, exact: true });

// Wait for something to appear in the app's DOM
const appears = async (css: string, text?: RegExp) =>
  vi.waitFor(
    () => {
      const els = $$(css, frameDocument());
      expect(
        text ? els.filter(element => text.test(element.textContent)) : els,
      ).not.toHaveLength(0);
    },
    { timeout: TIMEOUT },
  );

const hashHas = async (s: string) =>
  vi.waitFor(
    () => {
      expect(win().location.hash).toContain(s);
    },
    {
      timeout: TIMEOUT,
    },
  );

async function goto(path: string, width = 1280) {
  errors = [];
  iframe = document.createElement('iframe');
  iframe.style.cssText = `position:fixed;inset:0;width:${width}px;height:800px`;
  document.body.append(iframe);
  iframe.src = `/index.html${path}`;
  await new Promise(resolve => {
    iframe.addEventListener('load', resolve, { once: true });
  });

  win().addEventListener('error', event => {
    errors.push(event.message);
  });
  win().addEventListener('unhandledrejection', event => {
    errors.push(String(event.reason));
  });
}

const nodeAppears = async (module = '') =>
  appears(`svg g.node${module && `[data-module^="${module}"]`}`);

const search = async (q: string) => {
  const input = app().getByCSS('#search-field');
  await userEvent.fill(input, q);
  await userEvent.keyboard('{Enter}');
};

afterEach(() => {
  iframe.remove();
  expect(errors).toEqual([]);
});

describe('graph', () => {
  it('renders single module', async () => {
    await goto('?q=debug');
    await nodeAppears();
  });

  it('renders multiple modules', async () => {
    await goto('?q=debug,ms');
    await nodeAppears('debug@');
    await nodeAppears('ms@');
  });

  it('renders pinned version', async () => {
    await goto('?q=ms@2.1.3');
    await nodeAppears('ms@2.1.3');
  });

  it('renders scoped module', async () => {
    await goto('?q=@babel/helper-validator-identifier');
    await nodeAppears('@babel/helper-validator-identifier@');
  });

  it('survives unknown module', async () => {
    await goto('?q=npmgraph-no-such-module-xyz');
    await appears('#search-field');
    await new Promise(resolve => {
      setTimeout(resolve, 2000);
    });
  });

  it('survives empty query', async () => {
    await goto('');
    await appears('#search-field');
  });

  it('restores state from hash params', async () => {
    await goto('?q=debug#deps=peerDependencies');
    await nodeAppears();
  });

  it('highlights node selected via hash', async () => {
    await goto('?q=debug#select=ms');
    await nodeAppears('ms@');
  });

  it('renders with inspector hidden', async () => {
    await goto('?q=debug#tab=none');
    await nodeAppears();
    await appears('button', /^Info$/);
  });

  it(
    'shows the root module when loading a graph larger than the viewport',
    async () => {
      await goto('?q=vite');
      await nodeAppears();
      // The viewport can move the graph again right after it's rendered
      await new Promise(resolve => {
        setTimeout(resolve, 500);
      });

      const root = $('svg g.node', frameDocument()).getBoundingClientRect();
      const view = $(
        '.react-transform-wrapper',
        frameDocument(),
      ).getBoundingClientRect();
      expect(root.left).toBeGreaterThanOrEqual(view.left);
      expect(root.right).toBeLessThanOrEqual(view.right);
    },
    TIMEOUT,
  );
});

describe('navigation', () => {
  it('keeps the search field in sync with query links', async () => {
    await goto('?q=debug');
    await nodeAppears('debug@');
    expect(searchValue()).toBe('debug');
    await userEvent.click(tab('Info'));
    await userEvent.click(app().getByRole('link', { name: 'axios' }));
    await vi.waitFor(() => {
      expect(searchValue()).toBe('axios');
    });
  });

  it('search updates graph and url', async () => {
    await goto('?q=debug');
    await nodeAppears('debug@');
    await search('ms');
    await vi.waitFor(() => {
      expect(win().location.search).toMatch(/[&?]q=ms(?:&|$)/);
    });
    await nodeAppears('ms@');
  });

  it('back button restores previous query', async () => {
    await goto('?q=debug');
    await nodeAppears('debug@');
    await search('ms');
    await nodeAppears('ms@');
    win().history.back();
    await vi.waitFor(() => {
      expect(win().location.search).toContain('q=debug');
    });
    await nodeAppears('debug@');
    expect(searchValue()).toBe('debug');
  });

  it('"/" focuses search field', async () => {
    await goto('?q=ms');
    await nodeAppears();
    await userEvent.click(app().getByCSS('body'));
    await userEvent.keyboard('/');
    await vi.waitFor(() => {
      expect(frameDocument().activeElement?.id).toBe('search-field');
    });
  });
});

describe('package.json input', () => {
  // Loading a package.json resets the URL and leaves the Info tab, so each file gets its own test
  it.each([
    {
      label: 'an unnamed package',
      contents: { version: '1.0.1' },
      expected: 'unnamed-package-',
    },
    {
      label: 'a named package',
      contents: { name: 'local-package', version: '1.0.1' },
      expected: 'local-package',
    },
  ])(
    'does not show $label in the search field',
    async ({ contents, expected }) => {
      await goto('?q=debug');
      await userEvent.click(tab('Info'));
      await userEvent.upload(
        app().getByLabelText('Choose file'),
        new File([JSON.stringify(contents)], 'package.json', {
          type: 'application/json',
        }),
      );
      await vi.waitFor(() => {
        expect(win().location.search).toContain(expected);
      });
      expect(searchValue()).toBe('');
    },
  );
});

describe('panes', () => {
  it('opens module pane on node click', async () => {
    await goto('?q=debug');
    await nodeAppears('debug@');
    await userEvent.click(node('debug@'));
    await appears('h2', /^debug@/);
  });

  it('opens module pane on node keyboard activation', async () => {
    await goto('?q=debug');
    await nodeAppears('debug@');
    $<SVGAElement>(
      'svg g.node[data-module^="debug@"] a',
      frameDocument(),
    ).focus();
    await userEvent.keyboard('{Enter}');
    await appears('h2', /^debug@/);
  });

  it(
    'adds custom links to the module pane and stores them locally',
    async () => {
      localStorage.removeItem('npmgraph-custom-module-links');
      localStorage.removeItem('npmgraph-module-link-providers');
      await goto('?q=debug');
      await nodeAppears('debug@');
      await userEvent.click(node());
      await appears('h2', /^debug@/);
      const moduleVersion = $('h2', frameDocument())
        ?.textContent?.trim()
        .slice(6);
      expect(
        $('a[href^="https://www.npmjs.com/package/debug/"]', frameDocument()),
      ).toBeDefined();
      await userEvent.click(tab('View'));
      // The View pane can take longer than the locator's own wait to render
      await appears('details > summary');
      await userEvent.click(app().getByCSS('details > summary'));
      const textarea = $(
        'textarea[aria-label="Custom link providers for Module tab"]',
        frameDocument(),
      );
      const defaultConfig = textarea?.value ?? '';
      expect(defaultConfig).toContain(
        'npm, https://www.npmjs.com/package/{+name}/v/{version}',
      );
      expect(defaultConfig).toContain('repo, {repository}');
      expect(defaultConfig).toContain('website, {homepage}');
      expect(defaultConfig).toContain(
        'package.json, https://unpkg.com/{+name}@{version}/package.json',
      );
      const previewButtons = $$(
        '[aria-label="Preview of Module tab link buttons"] a',
        frameDocument(),
      );
      expect(previewButtons.map(button => button.textContent)).toEqual([
        'npm',
        'repo',
        'eslint.org',
        'package.json',
      ]);
      expect(
        previewButtons.every(
          link => link.getAttribute('href')?.startsWith('https://') ?? false,
        ),
      ).toBe(true);
      await userEvent.fill(
        app().getByRole('textbox', {
          name: 'Custom link providers for Module tab',
        }),
        'invalid row',
      );
      expect(
        $(
          'textarea[aria-label="Custom link providers for Module tab"]',
          frameDocument(),
        )?.validationMessage,
      ).toBe(
        'Each non-empty row must contain a label and a valid HTTP(S) URL separated by a comma.',
      );
      await userEvent.fill(
        app().getByRole('textbox', {
          name: 'Custom link providers for Module tab',
        }),
        '',
      );
      expect(
        $('details > summary', frameDocument())?.parentElement?.hasAttribute(
          'open',
        ),
      ).toBe(true);
      expect(frameDocument().activeElement).toBe(
        $(
          'textarea[aria-label="Custom link providers for Module tab"]',
          frameDocument(),
        ),
      );
      const customConfig = [
        defaultConfig,
        'npmx,https://npmx.dev/package/{name}@{version}',
      ].join('\n');
      await userEvent.fill(
        app().getByRole('textbox', {
          name: 'Custom link providers for Module tab',
        }),
        customConfig,
      );
      expect(
        $$(
          '[aria-label="Preview of Module tab link buttons"] a',
          frameDocument(),
        ).map(button => button.textContent),
      ).toContain('npmx');

      expect(win().localStorage.getItem('npmgraph-module-link-providers')).toBe(
        customConfig,
      );
      await userEvent.click(tab('Module'));
      await vi.waitFor(() => {
        expect(
          $('a[href^="https://npmx.dev/"]', frameDocument())?.getAttribute(
            'href',
          ),
        ).toBe(`https://npmx.dev/package/debug@${moduleVersion}`);
      });
      await userEvent.click(tab('View'));
      await appears('details > summary');
      expect(
        $('details > summary', frameDocument())?.parentElement?.hasAttribute(
          'open',
        ),
      ).toBe(true);
      await userEvent.click(
        app().getByRole('button', { name: 'Reset to defaults' }),
      );
      expect(win().localStorage.getItem('npmgraph-module-link-providers')).toBe(
        defaultConfig,
      );
      await userEvent.click(tab('Module'));
      await vi.waitFor(() => {
        expect(
          $('a[href^="https://www.npmjs.com/package/debug/"]', frameDocument()),
        ).toBeDefined();
      });
      expect(
        $$optional('a[href^="https://npmx.dev/"]', frameDocument()),
      ).toHaveLength(0);
      win().localStorage.removeItem('npmgraph-custom-module-links');
      win().localStorage.removeItem('npmgraph-module-link-providers');
    },
    TIMEOUT,
  );

  it.each([
    ['desktop', 1280],
    ['mobile', 400],
  ])(
    'keeps the Report tab after a refresh on %s',
    async (_name, width) => {
      await goto('?q=axios', width);
      await nodeAppears();
      await userEvent.click(tab('Report'));
      await hashHas('tab=report');

      win().location.reload();
      await new Promise(resolve => {
        iframe.addEventListener('load', resolve, { once: true });
      });
      // The graph stays mounted while hidden, so it's a sign the page settled
      await nodeAppears();
      await vi.waitFor(() => {
        expect(
          $('[role="tab"][aria-selected="true"]', frameDocument()).textContent,
        ).toBe('Report');
      });
    },
    TIMEOUT,
  );

  describe('tab', { timeout: TIMEOUT }, () => {
    const expectTab = async (name: string) =>
      vi.waitFor(() => {
        expect(
          $('[role="tab"][aria-selected="true"]', frameDocument()).textContent,
        ).toBe(name);
      });

    it('stays when the search field is focused', async () => {
      await goto('?q=debug#tab=view');
      await nodeAppears();
      await userEvent.click(app().getByCSS('#search-field'));
      await expectTab('View');
    });

    it('stays when the graph fails to load', async () => {
      await goto('?q=npmgraph-no-such-module-xyz#tab=view');
      await expectTab('View');
      await new Promise(resolve => {
        setTimeout(resolve, 2000);
      });
      await expectTab('View');
    });

    it('does not follow the selection', async () => {
      await goto('?q=debug#select=ms');
      await nodeAppears('ms@');
      await expectTab('Report');
    });

    it('is stored when opening a report section', async () => {
      await goto('?q=debug');
      await nodeAppears();
      expect(win().location.hash).not.toContain('tab=');
      await userEvent.click(
        app().getByCSS('details[data-report-item] > summary').first(),
      );
      await hashHas('tab=report');
    });

    it('opens the graph on mobile after a search, the tab on a shared link', async () => {
      await goto('', 400);
      await search('debug');
      await expectTab('Graph');
      iframe.remove();
      await goto('?q=debug#tab=report', 400);
      await expectTab('Report');
    });
  });

  it('renders report items', async () => {
    await goto('?q=debug');
    await nodeAppears();
    await userEvent.click(tab('Report'));
    await Promise.all(
      ['Modules', 'Maintainers', 'Licenses'].map(async title =>
        appears('details > summary', new RegExp(title)),
      ),
    );
  });

  // Loading the devDependencies of `ms` takes longer than the default test timeout
  it(
    'toggles dependency types',
    async () => {
      await goto('?q=ms');
      await nodeAppears();
      await userEvent.click(tab('View'));
      await userEvent.click(toggle('Include devDependencies'));
      // hash value is "%2CdevDependencies" (leading empty entry), so match loosely
      await hashHas('devDependencies');
      await nodeAppears();
    },
    TIMEOUT,
  );

  it('toggles module sizing', async () => {
    await goto('?q=debug');
    await nodeAppears();
    await userEvent.click(tab('View'));
    await userEvent.click(toggle('Size modules by unpacked size'));
    await hashHas('sizing=');
    await nodeAppears();
  });
});
