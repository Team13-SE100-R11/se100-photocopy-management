/** Gom nhiều lần gọi liên tiếp thành một: chạy khi đã yên waitMs, hoặc chậm nhất maxWaitMs sau lần gọi đầu */
export function debounceWithMax(fn: () => void, waitMs: number, maxWaitMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let deadline: number | undefined;
  const cancel = () => {
    clearTimeout(timer);
    deadline = undefined;
  };
  const schedule = () => {
    deadline ??= Date.now() + maxWaitMs;
    clearTimeout(timer);
    timer = setTimeout(() => {
      deadline = undefined;
      fn();
    }, Math.max(0, Math.min(waitMs, deadline - Date.now())));
  };
  return { schedule, cancel };
}
