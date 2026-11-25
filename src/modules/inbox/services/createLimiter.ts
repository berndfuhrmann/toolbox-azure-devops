import { Observable } from "rxjs";

export type Limiter = <T>(task: () => Promise<T>) => Observable<T>;

/**
 * Creates a function that runs tasks, but not more than the given number at the same time.
 * Tasks that did not start yet are dropped when unsubscribing.
 */
export function createLimiter(maximum: number): Limiter {
  const queue: (() => void)[] = [];
  let running = 0;

  const startNext = () => {
    while (running < maximum && queue.length > 0) {
      running++;
      queue.shift()!();
    }
  };

  return <T>(task: () => Promise<T>) =>
    new Observable<T>((subscriber) => {
      const start = () => {
        void task()
          .then(
            (value) => {
              subscriber.next(value);
              subscriber.complete();
            },
            (error) => subscriber.error(error),
          )
          .finally(() => {
            running--;
            startNext();
          });
      };
      queue.push(start);
      startNext();
      return () => {
        const index = queue.indexOf(start);
        if (index >= 0) {
          queue.splice(index, 1);
        }
      };
    });
}
