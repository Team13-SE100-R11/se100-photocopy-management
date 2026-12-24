import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { debounceWithMax } from "./debounce";

describe("debounceWithMax", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("gom các sự kiện gần nhau thành một lần gọi", () => {
    const fn = vi.fn();
    const { schedule } = debounceWithMax(fn, 300, 2_000);
    schedule();
    vi.advanceTimersByTime(200);
    schedule();
    vi.advanceTimersByTime(299);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("sự kiện dồn dập không ngắt vẫn gọi mỗi 2 giây", () => {
    const fn = vi.fn();
    const { schedule } = debounceWithMax(fn, 300, 2_000);
    for (let t = 0; t < 5_000; t += 100) {
      schedule();
      vi.advanceTimersByTime(100);
    }
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("cancel hủy lần gọi đang chờ", () => {
    const fn = vi.fn();
    const { schedule, cancel } = debounceWithMax(fn, 300, 2_000);
    schedule();
    cancel();
    vi.advanceTimersByTime(5_000);
    expect(fn).not.toHaveBeenCalled();
  });
});
