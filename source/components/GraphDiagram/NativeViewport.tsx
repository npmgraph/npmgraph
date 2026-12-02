import { usePinch } from '@use-gesture/react';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import * as styles from './GraphDiagram.module.scss';
import { getFitScale, type Viewport } from './viewport-util.ts';

// The sizer gives the scroll area the scaled size of the content, which is only scaled visually
function scaleContent(sizer: HTMLElement, content: HTMLElement, scale: number) {
  sizer.style.width = `${content.offsetWidth * scale}px`;
  sizer.style.height = `${content.offsetHeight * scale}px`;
  content.style.transform = `scale(${scale})`;
}

/**
Scrolls natively, only the pinch gesture is handled here.
The ref implements the parts of the `react-zoom-pan-pinch` controls that the viewport helpers use.
*/
export default function NativeViewport({
  ref,
  minScale,
  maxScale,
  onScaleChange,
  children,
}: {
  ref: Ref<Viewport>;
  minScale: number;
  maxScale: number;
  onScaleChange: (scale: number) => void;
  children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);

  // Effect: Keep the scroll area in sync with the size of the graph
  useEffect(() => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const observer = new ResizeObserver(() => {
      scaleContent(sizer, content, scaleRef.current);
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
    };
  }, []);

  useImperativeHandle(ref, () => {
    const wrapper = wrapperRef.current!;
    const sizer = sizerRef.current!;
    const content = contentRef.current!;

    // Where the corner of the graph is, relative to the viewport
    const getPosition = () => {
      const view = wrapper.getBoundingClientRect();
      const box = content.getBoundingClientRect();
      return [box.left - view.left, box.top - view.top] as const;
    };

    const setTransform: Viewport['setTransform'] = async (
      x,
      y,
      scale,
      animationTime = 0,
    ) => {
      scaleRef.current = scale;
      scaleContent(sizer, content, scale);
      onScaleChange(scale);

      // Scrolling to the same spot would interrupt a scroll in progress
      const [currentX, currentY] = getPosition();
      const left = currentX - x;
      const top = currentY - y;
      if (Math.abs(left) >= 1 || Math.abs(top) >= 1) {
        wrapper.scrollBy({
          left,
          top,
          behavior: animationTime ? 'smooth' : 'instant',
        });
      }
    };

    return {
      instance: {
        wrapperComponent: wrapper,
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
          Math.min(options?.maxScale ?? 1, getFitScale(wrapper, content) ?? 1),
        );
      },
    };
  }, [onScaleChange]);

  usePinch(
    ({ memo, offset, origin, last, event }) => {
      // Native scrolling would fight with the zoom
      if (event.cancelable) {
        event.preventDefault();
      }

      const [scale] = offset;
      const [x, y] = origin;
      const content = contentRef.current!;
      const box = content.getBoundingClientRect();

      // The point of the graph between the fingers, which has to stay there
      const anchor: [number, number] = memo ?? [
        (x - box.left) / scaleRef.current,
        (y - box.top) / scaleRef.current,
      ];

      scaleRef.current = scale;
      scaleContent(sizerRef.current!, content, scale);

      const { left, top } = content.getBoundingClientRect();
      wrapperRef.current!.scrollBy({
        left: left + anchor[0] * scale - x,
        top: top + anchor[1] * scale - y,
        behavior: 'instant',
      });

      if (last) {
        onScaleChange(scale);
      }

      return anchor;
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
    <div ref={wrapperRef} className={styles.nativeViewport}>
      <div ref={sizerRef} className={styles.nativeSizer}>
        <div ref={contentRef} className={styles.nativeContent}>
          {children}
        </div>
      </div>
    </div>
  );
}
