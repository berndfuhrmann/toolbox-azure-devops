import { inject } from "inversify";
import { map, Observable } from "rxjs";
import { Constructor } from "../../../common/constructor";
import { types } from "../../../generated/types";
import { createInboxDoneGroupItem } from "../items/InboxDoneGroupItem";
import { createInboxMessageItem } from "../items/InboxMessageItem";
import { InboxService, type InboxState } from "../services/InboxService";
import type { InboxDoneGroupTreeItem } from "../treeItems/InboxDoneGroupTreeItem";
import type { InboxExceptionTreeItem } from "../treeItems/InboxExceptionTreeItem";
import type { InboxMessageTreeItem } from "../treeItems/InboxMessageTreeItem";
import type { InboxPullRequestTreeItem } from "../treeItems/InboxPullRequestTreeItem";
import type { InboxWorkItemTreeItem } from "../treeItems/InboxWorkItemTreeItem";
import { AbstractInboxTreePartProvider, type InboxViewItem } from "./AbstractInboxTreePartProvider";

export class InboxTreePartProvider extends AbstractInboxTreePartProvider<undefined> {
  #inboxService: InboxService;

  constructor(
    @inject(types.InboxService) inboxService: InboxService,
    @inject(types.InboxWorkItemTreeItem) workItem: Constructor<InboxWorkItemTreeItem>,
    @inject(types.InboxPullRequestTreeItem) gitRepositoryPullRequest: Constructor<InboxPullRequestTreeItem>,
    @inject(types.InboxExceptionTreeItem) inboxException: Constructor<InboxExceptionTreeItem>,
    @inject(types.InboxDoneGroupTreeItem) inboxDoneGroup: Constructor<InboxDoneGroupTreeItem>,
    @inject(types.InboxMessageTreeItem) inboxMessage: Constructor<InboxMessageTreeItem>,
  ) {
    super({ workItem, gitRepositoryPullRequest, inboxException, inboxDoneGroup, inboxMessage });
    this.#inboxService = inboxService;
  }

  protected override getViewItems(): Observable<InboxViewItem[]> {
    return this.#inboxService.state.pipe(map(createRootItems));
  }
}

function createRootItems(state: InboxState): InboxViewItem[] {
  const { exceptions, active, done, truncations, loading, hasAccounts } = state;
  const items: InboxViewItem[] = [...exceptions, ...active, ...truncations.map(createInboxMessageItem)];
  if (items.length === 0 && hasAccounts && !loading) {
    items.push(createInboxMessageItem("Nothing needs your attention"));
  }
  if (done.length > 0) {
    items.push(createInboxDoneGroupItem(done.length));
  }
  return items;
}
