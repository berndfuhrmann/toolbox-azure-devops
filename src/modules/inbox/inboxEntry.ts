import type { Subject } from "rxjs";
import type { InboxItem } from "./items/InboxItem";

export interface InboxActivity {
  /** server timestamp (milliseconds since epoch) */
  time: number;
  description: string;
}

/**
 * An object from Azure DevOps that belongs in the inbox, regardless of whether it is done.
 */
export interface InboxCandidate {
  /** Unique within an account. Starts with the type of the source, see {@link inboxKeyPrefix}. */
  key: string;
  /** Why it is in the inbox */
  reasons: string[];
  projectName: string;
  /** Used until the relevant activity is known (milliseconds since epoch) */
  provisionalTime: number;
  /** The latest relevant activity, or undefined if it is not known (yet) */
  activity: InboxActivity | undefined;
  createItem(inbox: InboxEntry, refreshObservables: Record<string, Subject<number>>): InboxItem;
}

/**
 * The state of a candidate as shown to the user.
 */
export interface InboxEntry {
  accountId: string;
  key: string;
  reasons: string[];
  done: boolean;
  /** When the entry was marked as done. Only set for done entries. */
  doneAt: number | undefined;
  /** When something happened that reactivated an entry that had been marked as done. */
  backSince: number | undefined;
  activity: InboxActivity | undefined;
  /** What marking this entry as done will remember: the latest activity known to the user */
  seen: number;
  hasConflict: boolean;
  sortTime: number;
  location: string;
  age: string;
}

export function inboxKeyPrefix(sourceType: string) {
  return `${sourceType}/`;
}

export function formatAge(time: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return days < 365 ? `${days}d` : `${Math.floor(days / 365)}y`;
}
