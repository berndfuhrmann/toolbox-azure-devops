import { auditTime, catchError, concat, defer, EMPTY, from, map, mergeMap, Observable, of, tap } from "rxjs";
import type { InboxActivity } from "../inboxEntry";
import type { Limiter } from "../services/createLimiter";

const updateIntervalInMs = 200;

/**
 * Emits a result immediately, and again while activities are being loaded. Activities that fail to load are skipped.
 */
export function loadActivities<T, Result>(
  objects: readonly T[],
  limiter: Limiter,
  loadActivity: (object: T) => Promise<InboxActivity>,
  storeActivity: (object: T, activity: InboxActivity) => void,
  createResult: () => Result,
): Observable<Result> {
  return concat(
    defer(() => of(createResult())),
    from(objects).pipe(
      mergeMap((object) =>
        limiter(() => loadActivity(object)).pipe(
          tap((activity) => storeActivity(object, activity)),
          catchError((error) => {
            console.warn("Could not load inbox activity", error);
            return EMPTY;
          }),
        ),
      ),
      auditTime(updateIntervalInMs),
      map(() => createResult()),
    ),
  );
}
