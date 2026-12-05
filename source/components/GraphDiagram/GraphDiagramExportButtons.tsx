import copy from 'copy-text-to-clipboard';
import CopyIcon from 'octicons-plain-react/Copy';
import DownloadIcon from 'octicons-plain-react/Download';
import MarkdownIcon from 'octicons-plain-react/Markdown';
import { useState } from 'react';
import { $ } from 'select-dom';
import { useQuery } from '../../hooks/useQuery.ts';
import PngIcon from '../../images/icons/png.svg?react';
import { useGlobalState } from '../../lib/GlobalStore.ts';
import { composeMermaid } from '../../lib/graph-util.ts';
import { Button, ButtonGroup } from '../Button.tsx';
import { ButtonFeedback, useFeedback } from '../ui/ButtonFeedback.tsx';
import * as graphStyles from './GraphDiagram.module.scss';

const MAX_PNG_PIXELS = 8_000_000;
const PNG_SCALE = 2;

// Collects rules from all readable stylesheets (<link> in production, <style>
// in dev) so the theme variables survive outside the document
function collectCss() {
  const cssTexts: string[] = [];

  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSMediaRule)) {
          cssTexts.push(rule.cssText);
        }
      }
    } catch {
      // Cross-origin sheets (e.g. Google Fonts) can't be read
    }
  }

  return cssTexts.join('\n');
}

function getDiagramElement(): SVGSVGElement {
  return $(`svg.${graphStyles.graphDiagram}`);
}

// Cloned, so we can tweak it as needed for export, with the app's styles inlined
function cloneDiagram() {
  const style = document.createElement('style');
  style.textContent = collectCss();

  const svg = getDiagramElement().cloneNode(true) as SVGSVGElement;
  svg.append(style);
  return svg;
}

function toSvgBlob(svg: SVGSVGElement) {
  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: 'image/svg+xml',
  });
}

function getTemporarySvgUrl(svg: SVGSVGElement): string {
  const url = URL.createObjectURL(toSvgBlob(svg));
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
  return url;
}

function downloadUrl(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

async function rasterize(
  svg: SVGSVGElement,
  width: number,
  height: number,
): Promise<Blob> {
  const image = new Image(width, height);
  image.src = getTemporarySvgUrl(svg);
  await image.decode();

  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}

// Starts rendering and returns right away, so `write()` can be called synchronously
function renderPng(): { blob: Promise<Blob>; isCapped: boolean } {
  const svg = cloneDiagram();
  const { width: viewBoxWidth, height: viewBoxHeight } =
    svg.viewBox.baseVal;

  if (!viewBoxWidth || !viewBoxHeight) {
    throw new Error('No viewBox');
  }

  const maxScale = Math.sqrt(
    MAX_PNG_PIXELS / (viewBoxWidth * viewBoxHeight),
  );
  const scale = Math.min(PNG_SCALE, maxScale);

  const width = Math.max(1, Math.floor(viewBoxWidth * scale));
  const height = Math.max(1, Math.floor(viewBoxHeight * scale));

  return {
    // eslint-disable-next-line unicorn/prefer-await -- It's fine
    blob: rasterize(svg, width, height).catch((error: unknown) => {
      // Surface render failures; browsers otherwise report them as a generic NotAllowedError
      throw new Error('Failed to render PNG', { cause: error });
    }),
    isCapped: PNG_SCALE > maxScale,
  };
}

async function copyPng() {
  try {
    // write() needs to be called synchronously so Safari still sees the
    // click's user activation. Hence, we don't await here but, rather, pass a
    // promise to ClipboardItem, below
    const { blob, isCapped } = renderPng();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return `Graph image copied to clipboard${isCapped ? ` (scaled down to ${MAX_PNG_PIXELS / 1e6} megapixels)` : ''}`;
  } catch (error) {
    if (
      error instanceof DOMException &&
      error.name === 'NotAllowedError' &&
      !document.hasFocus()
    ) {
      // User switched away from the page; not an app error
      throw new Error(
        'Unable to copy image. Keep this window focused and try again.',
        { cause: error },
      );
    }

    reportError(error);
    throw new Error('Unable to copy image to clipboard', { cause: error });
  }
}

export default function GraphDiagramExportButtons() {
  const [graph] = useGlobalState('graph');
  const [query] = useQuery();
  const [isCopying, setIsCopying] = useState(false);
  const [feedback, runWithFeedback] = useFeedback();

  return (
    <>
      <ButtonGroup square>
        <Button
          title="Download graph as SVG"
          onClick={() => {
            const title =
              query.length > 0
                ? `Dependencies for ${query.join(', ')}`
                : 'npm Dependency Diagrams';

            downloadUrl(
              getTemporarySvgUrl(cloneDiagram()),
              title.replaceAll(/\W+/gv, '_') + '_dependencies.svg',
            );
          }}
        >
          <DownloadIcon />
        </Button>
      </ButtonGroup>
      <ButtonFeedback feedback={feedback}>
        <ButtonGroup square>
          {isCopying ? (
            <>
              <Button
                title="Copy graph as PNG"
                onClick={() => {
                  setIsCopying(false);
                  void runWithFeedback(copyPng);
                }}
              >
                <PngIcon />
              </Button>
              <Button
                title="Copy graph as Mermaid in Markdown"
                onClick={() => {
                  setIsCopying(false);
                  void runWithFeedback(() => {
                    if (
                      copy(
                        `\`\`\`mermaid\n${composeMermaid({ graph })}\n\`\`\``,
                      )
                    ) {
                      return 'Copied graph as text';
                    }

                    throw new Error('Could not copy graph');
                  });
                }}
              >
                <MarkdownIcon />
              </Button>
            </>
          ) : (
            <Button
              title="Copy graph"
              onClick={() => {
                setIsCopying(true);
              }}
            >
              <CopyIcon />
            </Button>
          )}
        </ButtonGroup>
      </ButtonFeedback>
    </>
  );
}
