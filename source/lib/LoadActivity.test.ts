import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoadActivity from './LoadActivity.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LoadActivity#startFor', () => {
  it('stays active for the given duration', () => {
    const activity = new LoadActivity();
    const onChange = vi.fn<() => void>();
    activity.subscribe(onChange);

    activity.startFor('Loading', 500);
    expect(activity.active).toBe(1);
    expect(activity.title).toBe('Loading');

    vi.advanceTimersByTime(499);
    expect(activity.active).toBe(1);

    vi.advanceTimersByTime(1);
    expect(activity.active).toBe(0);
    expect(activity.title).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('keeps quick activities visible', async () => {
    const activity = new LoadActivity();
    let finish = () => {};
    const request = activity.run(
      'Fetching',
      async () =>
        new Promise<void>(resolve => {
          finish = resolve;
        }),
    );

    activity.startFor('Loading', 500);
    finish();
    await request;
    expect(activity.active).toBe(1);

    vi.advanceTimersByTime(500);
    expect(activity.active).toBe(0);
  });

  it('rejects negative durations', () => {
    expect(() => {
      new LoadActivity().startFor('Loading', -1);
    }).toThrow(RangeError);
  });
});

describe('LoadActivity#run', () => {
  it('finishes after the callback resolves', async () => {
    const activity = new LoadActivity();
    const result = activity.run('Working', async () => {
      expect(activity.active).toBe(1);
      return 'done';
    });

    await expect(result).resolves.toBe('done');
    expect(activity.active).toBe(0);
  });

  it('finishes after the callback throws', async () => {
    const activity = new LoadActivity();
    await expect(
      activity.run('Working', () => {
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    expect(activity.active).toBe(0);
  });
});
