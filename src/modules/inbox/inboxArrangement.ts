import type { InboxEntry } from "./inboxEntry";

/** Orders for active entries. Will become a setting once there is more than one. */
export const inboxSortOrders = {
  newestActivity: (a: InboxEntry, b: InboxEntry) => b.sortTime - a.sortTime,
} satisfies Record<string, (a: InboxEntry, b: InboxEntry) => number>;

export type InboxSortOrder = keyof typeof inboxSortOrders;

export const defaultInboxSortOrder: InboxSortOrder = "newestActivity";

export function compareInboxEntries(sortOrder: InboxSortOrder) {
  return (a: InboxEntry, b: InboxEntry) => {
    if (a.done && b.done) {
      return (b.doneAt ?? 0) - (a.doneAt ?? 0);
    }
    return inboxSortOrders[sortOrder](a, b);
  };
}

export interface InboxGroup<Item> {
  active: Item[];
  done: Item[];
}

/**
 * Groups entries for display. So far, there is a single group for all organizations and projects ("flat").
 * Grouping by organization or project would return one group for each, each with its own done entries.
 */
export function groupInboxItems<Item extends { inbox: InboxEntry }>(items: readonly Item[]): InboxGroup<Item> {
  return {
    active: items.filter((item) => !item.inbox.done),
    done: items.filter((item) => item.inbox.done),
  };
}
