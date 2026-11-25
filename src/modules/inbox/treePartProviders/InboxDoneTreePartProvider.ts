import { inject } from "inversify";
import { map, Observable } from "rxjs";
import { Constructor } from "../../../common/constructor";
import { types } from "../../../generated/types";
import type { InboxDoneGroupItem } from "../items/InboxDoneGroupItem";
import { InboxService } from "../services/InboxService";
import type { InboxDoneGroupTreeItem } from "../treeItems/InboxDoneGroupTreeItem";
import type { InboxExceptionTreeItem } from "../treeItems/InboxExceptionTreeItem";
import type { InboxMessageTreeItem } from "../treeItems/InboxMessageTreeItem";
import type { InboxPullRequestTreeItem } from "../treeItems/InboxPullRequestTreeItem";
import type { InboxWorkItemTreeItem } from "../treeItems/InboxWorkItemTreeItem";
import { AbstractInboxTreePartProvider, type InboxViewItem } from "./AbstractInboxTreePartProvider";

/** The entries of the "Done" group */
export class InboxDoneTreePartProvider extends AbstractInboxTreePartProvider<InboxDoneGroupItem> {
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
    return this.#inboxService.state.pipe(map(({ done }) => done));
  }
}
