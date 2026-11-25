import type { WorkItem } from "azure-devops-node-api/interfaces/WorkItemTrackingInterfaces";
import { isDeepStrictEqual } from "node:util";
import type { ProjectContext } from "../../core/items/ProjectItem";
import { compareWorkItemItem, createWorkItemItem, type WorkItemItem } from "../../workItem/items/WorkItemItem";
import type { InboxEntry } from "../inboxEntry";

export { openInWebGetUrl } from "../../workItem/items/WorkItemItem";

export interface InboxWorkItemItem extends WorkItemItem {
  inbox: InboxEntry;
}

export function createInboxWorkItemItem(
  parent: ProjectContext,
  workItem: WorkItem,
  inbox: InboxEntry,
): InboxWorkItemItem {
  return {
    ...createWorkItemItem(parent, workItem.id!, workItem, undefined, parent.refreshObservables),
    inbox,
    isEqual(other: InboxWorkItemItem) {
      return compareWorkItemItem(this, other) && isDeepStrictEqual(this.inbox, other.inbox);
    },
  };
}
