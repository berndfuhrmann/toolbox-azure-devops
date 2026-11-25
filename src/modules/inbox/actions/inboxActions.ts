import { Container } from "inversify";
import { TreeItem } from "vscode";
import { types } from "../../../generated/types";
import type { InboxEntry } from "../inboxEntry";
import { InboxService } from "../services/InboxService";
import { InboxPullRequestTreeItem } from "../treeItems/InboxPullRequestTreeItem";
import { InboxWorkItemTreeItem } from "../treeItems/InboxWorkItemTreeItem";

function getInboxEntry(treeItem: TreeItem | undefined): InboxEntry | undefined {
  if (treeItem instanceof InboxWorkItemTreeItem || treeItem instanceof InboxPullRequestTreeItem) {
    return treeItem.data.inbox;
  }
  return undefined;
}

export function inboxMarkAsDoneAction(container: Container) {
  return async (treeItem: TreeItem | undefined) => {
    const entry = getInboxEntry(treeItem);
    if (entry) {
      await container.get<InboxService>(types.InboxService).markAsDone(entry);
    }
  };
}

export function inboxMoveBackAction(container: Container) {
  return async (treeItem: TreeItem | undefined) => {
    const entry = getInboxEntry(treeItem);
    if (entry) {
      await container.get<InboxService>(types.InboxService).moveBack(entry);
    }
  };
}

export function inboxRefreshAction(container: Container) {
  return () => container.get<InboxService>(types.InboxService).refresh();
}
