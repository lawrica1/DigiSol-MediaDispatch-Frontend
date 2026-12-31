import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, toast, toastDuration, toastStore } from '../toast';

const texts = () => toastStore.get().map((x) => x.text);
afterEach(() => toastStore.get().forEach((x) => dismissToast(x.id)));

describe('toasts', () => {
  it('keeps the latest three and tells subscribers', () => {
    const seen = vi.fn();
    const stop = toastStore.subscribe(seen);
    for (const x of ['a', 'b', 'c', 'd']) toast(x);
    expect(texts()).toEqual(['b', 'c', 'd']);
    expect(seen).toHaveBeenCalledTimes(4);
    stop();
    toast('e');
    expect(seen).toHaveBeenCalledTimes(4);
  });
  it('shows a repeated message once, as a new one', () => {
    toast('Saved.');
    const first = toastStore.get()[0]!.id;
    toast('Saved.');
    expect(texts()).toEqual(['Saved.']);
    expect(toastStore.get()[0]!.id).not.toBe(first);
  });
  it('removes only the dismissed message', () => {
    toast('a');
    toast('b', 'info');
    dismissToast(toastStore.get()[0]!.id);
    expect(toastStore.get()).toMatchObject([{ text: 'b', tone: 'info' }]);
  });
  it('stays longer for longer texts, within limits', () => {
    expect(toastDuration('Saved.')).toBe(5_000);
    expect(toastDuration('x'.repeat(100))).toBe(9_000);
    expect(toastDuration('x'.repeat(1000))).toBe(12_000);
  });
  it('renders nothing on the server', () => {
    toast('a');
    expect(toastStore.getServer()).toEqual([]);
  });
});
