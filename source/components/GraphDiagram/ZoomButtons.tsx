import ScreenNormalIcon from 'octicons-plain-react/ScreenNormal';
import { Button, ButtonGroup } from '../Button.tsx';

// `fitScale` is the scale at which the whole graph fits the view, up to 1
export function ZoomButtons({
  fitScale,
  scale,
  onActualSize,
  onFit,
}: {
  fitScale: number;
  scale: number;
  onActualSize: () => void;
  onFit: () => void;
}) {
  const isScale = (target: number) => Math.abs(scale - target) < 0.001;

  // Nothing to do if the graph is already at 1:1 and fits entirely
  if (fitScale === 1 && isScale(1)) {
    return null;
  }

  return (
    <ButtonGroup square>
      <Button
        selected={isScale(1)}
        title="Zoom to actual size"
        onClick={onActualSize}
      >
        1:1
      </Button>
      <Button selected={isScale(fitScale)} title="Zoom to fit" onClick={onFit}>
        <ScreenNormalIcon />
      </Button>
    </ButtonGroup>
  );
}
