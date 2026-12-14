import { usePinch } from '@use-gesture/react';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { $, $optional } from 'select-dom';
import { cn } from '../../lib/dom.ts';
import * as appStyles from '../App/App.module.scss';
import * as styles from './GraphDiagram.module.scss';
import { getFitScale, type Viewport } from './viewport-util.ts';

// The sizer gives the page the scaled size of the content, which is only scaled visually
function scaleContent(
  sizer: HTMLElement,
  content: HTMLElement,
  scale: number,
  isTight: boolean,
) {
  // While the graph is hidden, the page keeps its size so that a scroll position can be restored
  if (content.offsetWidth === 0) {
    return;
  }

  const width = content.offsetWidth * scale;
  sizer.style.width = `${width}px`;
  sizer.style.height = `${content.offsetHeight * scale}px`;
  content.style.transform = `scale(${scale})`;

  // The page has to be as wide as the graph for the sticky header to stay in place
  if (isTight) {
    document.documentElement.style.setProperty('--graph-width', `${width}px`);
  }
}

// What scrolls the graph: the page on tight screens, otherwise the wrapper
function getGraphScroller(wrapper: HTMLElement, isTight: boolean) {
  return isTight ? document.documentElement : wrapper;
}

// Pinching the graph must not zoom the page too, which the rest of the time can be zoomed
function lockPageZoom() {
  const meta = $('meta[name="viewport"]');
  const original = meta.content;
  const scale = window.visualViewport?.scale ?? 1;
  meta.content = `${original}, minimum-scale=${scale}, maximum-scale=${scale}`;
  return () => {
    meta.content = original;
  };
}

let stopGlide = () => {};

// Keeps scrolling after the mouse is released, slowing down like a swipe on a touch screen
function glide(scroller: HTMLElement, velocityX: number, velocityY: number) {
  let last = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const elapsed = now - last;
    last = now;
    const friction = 0.995 ** elapsed;
    velocityX *= friction;
    velocityY *= friction;
    scroller.scrollBy({
      left: velocityX * elapsed,
      top: velocityY * elapsed,
      behavior: 'instant',
    });

    if (Math.hypot(velocityX, velocityY) > 0.02) {
      frame = requestAnimationFrame(step);
    }
  });

  stopGlide = () => {
    cancelAnimationFrame(frame);
  };
}

// Dragging with the mouse scrolls the graph, touch and trackpads scroll natively
function pan(event: PointerEvent<HTMLElement>) {
  stopGlide();
  if (event.pointerType !== 'mouse' || event.button !== 0) {
    return;
  }

  const scroller = event.currentTarget;
  let { clientX, clientY } = event;
  let lastTime = event.timeStamp;
  let velocityX = 0;
  let velocityY = 0;
  const onMove = (move: globalThis.PointerEvent) => {
    const elapsed = Math.max(move.timeStamp - lastTime, 1);
    // Smoothed, in pixels per millisecond
    velocityX = 0.2 * velocityX + (0.8 * (clientX - move.clientX)) / elapsed;
    velocityY = 0.2 * velocityY + (0.8 * (clientY - move.clientY)) / elapsed;
    lastTime = move.timeStamp;
    scroller.scrollBy({
      left: clientX - move.clientX,
      top: clientY - move.clientY,
      behavior: 'instant',
    });
    ({ clientX, clientY } = move);
  };

  document.addEventListener('pointermove', onMove);
  document.addEventListener(
    'pointerup',
    up => {
      document.removeEventListener('pointermove', onMove);
      // Holding still before releasing doesn't throw the graph
      if (up.timeStamp - lastTime < 80) {
        glide(scroller, velocityX, velocityY);
      }
    },
    { once: true },
  );
}

/**
Shows its children at a scale inside a natively scrollable area: the page below the sticky header on tight screens, otherwise this element.
It sizes that area to the scaled children and handles pinching (touch or trackpad) and dragging with the mouse.
The ref exposes the viewport controls (position, scale, fit) that the zoom buttons and the graph use.
*/
export default function NativeViewport({
  ref,
  isTight,
  minScale,
  maxScale,
  onScaleChange,
  children,
}: {
  ref: Ref<Viewport>;
  isTight: boolean;
  minScale: number;
  maxScale: number;
  onScaleChange: (scale: number) => void;
  children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
  const unlockPageZoomRef = useRef<() => void>(undefined);

  // Effect: Keep the page in sync with the size of the graph
  useEffect(() => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const observer = new ResizeObserver(() => {
      scaleContent(sizer, content, scaleRef.current, isTight);
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--graph-width');
      // In case it unmounts while pinching
      document.documentElement.style.removeProperty('overflow');
      unlockPageZoomRef.current?.();
    };
  }, [isTight]);

  // Effect: Only the screen below the sticky header is visible
  useEffect(() => {
    if (!isTight) {
      return;
    }

    const frame = frameRef.current!;
    const header = $optional(`.${appStyles.stickyTop}`);
    const update = () => {
      const top = header?.offsetHeight ?? 0;
      frame.style.top = `${top}px`;
      frame.style.height = `calc(100svh - ${top}px)`;
    };

    const observer = new ResizeObserver(update);
    if (header) {
      observer.observe(header);
    }

    update();
    return () => {
      observer.disconnect();
    };
  }, [isTight]);

  useImperativeHandle(ref, () => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const scroller = getGraphScroller(wrapperRef.current!, isTight);
    const frame = isTight ? frameRef.current! : scroller;

    // Where the corner of the graph is, relative to what's visible
    const getPosition = () => {
      const view = frame.getBoundingClientRect();
      const box = content.getBoundingClientRect();
      return [box.left - view.left, box.top - view.top] as const;
    };

    const setTransform: Viewport['setTransform'] = async (
      x,
      y,
      scale,
      animationTime = 0,
    ) => {
      const isZoom = scale !== scaleRef.current;
      scaleRef.current = scale;
      scaleContent(sizer, content, scale, isTight);
      onScaleChange(scale);

      // Scrolling to the same spot would interrupt a scroll in progress
      const [currentX, currentY] = getPosition();
      const left = currentX - x;
      const top = currentY - y;
      if (Math.abs(left) >= 1 || Math.abs(top) >= 1) {
        scroller.scrollBy({
          left,
          top,
          behavior: animationTime && !isZoom ? 'smooth' : 'instant',
        });
      }
    };

    return {
      instance: {
        wrapperComponent: frame,
        contentComponent: content,
        get state() {
          const [positionX, positionY] = getPosition();
          return { scale: scaleRef.current, positionX, positionY };
        },
      },
      setTransform,
      async fitToView(options) {
        await setTransform(
          0,
          0,
          Math.min(options?.maxScale ?? 1, getFitScale(frame, content) ?? 1),
        );
      },
    };
  }, [onScaleChange, isTight]);

  usePinch(
    ({ first, last, memo, offset, origin, event }) => {
      // Native scrolling would fight with the zoom
      if (event.cancelable) {
        event.preventDefault();
      }

      const [scale] = offset;
      const [x, y] = origin;
      const content = contentRef.current!;
      const scroller = getGraphScroller(wrapperRef.current!, isTight);

      // Where a pinch started
      type PinchStart = {
        isTouch: boolean;
        // The point of the graph between the fingers
        anchorX: number;
        anchorY: number;
        // The position of the graph in the page
        left: number;
        top: number;
      };

      let start: PinchStart = memo;
      if (first) {
        // Not cancelable if the page was already scrolling
        const isTouch = event.type.startsWith('touch');
        if (isTouch) {
          scroller.style.overflow = 'hidden';
          unlockPageZoomRef.current = lockPageZoom();
        }

        // The point of the graph between the fingers has to stay there
        const box = content.getBoundingClientRect();
        start = {
          isTouch,
          anchorX: (x - box.left) / scaleRef.current,
          anchorY: (y - box.top) / scaleRef.current,
          left: box.left + scroller.scrollLeft,
          top: box.top + scroller.scrollTop,
        };
      }

      // While touching, only the transform changes. The page is resized and scrolled at the end.
      const translateX =
        x - start.anchorX * scale - (start.left - scroller.scrollLeft);
      const translateY =
        y - start.anchorY * scale - (start.top - scroller.scrollTop);
      content.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;

      if (last) {
        if (start.isTouch) {
          scroller.style.removeProperty('overflow');
          unlockPageZoomRef.current?.();
          unlockPageZoomRef.current = undefined;
        }

        // Where the graph is shown right now, out of bounds if needed
        const shown = content.getBoundingClientRect();
        scaleRef.current = scale;
        scaleContent(sizerRef.current!, content, scale, isTight);

        const { left, top } = content.getBoundingClientRect();
        scroller.scrollBy({
          left: left + start.anchorX * scale - x,
          top: top + start.anchorY * scale - y,
          behavior: 'instant',
        });

        // Settle into the bounds instead of snapping
        const settled = content.getBoundingClientRect();
        const dx = shown.left - settled.left;
        const dy = shown.top - settled.top;
        if (
          (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          content.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
              { transform: `scale(${scale})` },
            ],
            { duration: 200, easing: 'ease-out' },
          );
        }

        onScaleChange(scale);
      }

      return start;
    },
    {
      target: wrapperRef,
      from: () => [scaleRef.current, 0],
      scaleBounds: { min: minScale, max: maxScale },
      pointer: { touch: true },
      eventOptions: { passive: false },
    },
  );

  return (
    <div
      ref={wrapperRef}
      className={cn(styles.nativeViewport, { [styles.scrollable]: !isTight })}
      tabIndex={isTight ? undefined : 0}
      onPointerDown={isTight ? undefined : pan}
    >
      <div ref={frameRef} className={styles.nativeFrame} />
      <div ref={sizerRef} className={styles.nativeSizer}>
        <div ref={contentRef} className={styles.nativeContent}>
          {children}
        </div>
      </div>
    </div>
  );
}
