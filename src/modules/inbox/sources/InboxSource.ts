import type { Container } from "inversify";
import type { Observable } from "rxjs";
import type { ApiService } from "../../../generated/ApiService";
import type { Account } from "../../core/account";
import type { InboxCandidate } from "../inboxEntry";
import type { InboxMarkers } from "../inboxMarkers";
import type { Limiter } from "../services/createLimiter";

export interface InboxSourceContext {
  account: Account;
  container: Container;
  apiService: Pick<ApiService, "gitApi" | "workItemTrackingApi">;
  /** limits the number of parallel requests for details of candidates */
  limiter: Limiter;
  /** the ID of the signed-in user. Rejected if it cannot be determined. */
  userId: () => Promise<string>;
  updateMarkers: (change: (markers: InboxMarkers) => InboxMarkers) => void;
}

export interface InboxSourceResult {
  candidates: InboxCandidate[];
  /** true if there are more candidates than shown */
  truncated: boolean;
}

/**
 * Provides a kind of inbox entries of a single account.
 */
export interface InboxSource {
  readonly type: string;
  readonly label: string;
  /**
   * Loads all candidates once. Every emitted result contains the full list of candidates,
   * only their activity may still be missing or outdated.
   */
  load(): Observable<InboxSourceResult>;
}
