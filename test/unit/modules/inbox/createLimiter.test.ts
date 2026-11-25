import { createLimiter } from "../../../../src/modules/inbox/services/createLimiter";

describe("createLimiter", () => {
  test("runs a limited number of tasks, and drops tasks that did not start when unsubscribing", async () => {
    const limiter = createLimiter(1);
    let finishFirst!: () => void;
    const first = vi.fn(() => new Promise<void>((resolve) => (finishFirst = resolve)));
    const second = vi.fn(async () => undefined);
    const third = vi.fn(async () => undefined);
    limiter(first).subscribe();
    const subscription = limiter(second).subscribe();
    limiter(third).subscribe();
    expect(first).toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    subscription.unsubscribe();
    finishFirst();
    await vi.waitFor(() => expect(third).toHaveBeenCalled());
    expect(second).not.toHaveBeenCalled();
  });

  test("continues after a failure", async () => {
    const limiter = createLimiter(1);
    const error = vi.fn();
    const next = vi.fn();
    limiter(async () => Promise.reject(new Error("failed"))).subscribe({ error });
    limiter(async () => 1).subscribe(next);
    await vi.waitFor(() => expect(next).toHaveBeenCalledWith(1));
    expect(error).toHaveBeenCalled();
  });
});
