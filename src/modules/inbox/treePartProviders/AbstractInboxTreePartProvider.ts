import { catchError, concat, map, Observable, of, switchMap } from "rxjs";
import { convertIterableToMap, mapToMapChangeSet } from "../../../common/collections/observableMap";
import { Constructor } from "../../../common/constructor";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import {
  createOrUpdateTreeItem,
  ItemInformation,
  TreePartProvider,
} from "../../../common/treePartProvider/TreePartProvider";
import { withItemObservable } from "../../../common/treePartProvider/withItemObservable";
import { loadGitRepositoryPullRequestStatusses } from "../../repository/treePartProviders/GitRepositoryPullRequestTreePartProvider";
import { loadWorkItemIcon } from "../../workItem/services/WorkItemTypeIconService";
import type { InboxDoneGroupItem } from "../items/InboxDoneGroupItem";
import type { InboxExceptionItem } from "../items/InboxExceptionItem";
import type { InboxItem } from "../items/InboxItem";
import type { InboxMessageItem } from "../items/InboxMessageItem";
import type { InboxPullRequestItem } from "../items/InboxPullRequestItem";
import type { InboxWorkItemItem } from "../items/InboxWorkItemItem";
import type { InboxDoneGroupTreeItem } from "../treeItems/InboxDoneGroupTreeItem";
import type { InboxExceptionTreeItem } from "../treeItems/InboxExceptionTreeItem";
import type { InboxMessageTreeItem } from "../treeItems/InboxMessageTreeItem";
import type { InboxPullRequestTreeItem } from "../treeItems/InboxPullRequestTreeItem";
import type { InboxWorkItemTreeItem } from "../treeItems/InboxWorkItemTreeItem";

export type InboxViewItem = InboxItem | InboxExceptionItem | InboxDoneGroupItem | InboxMessageItem;

export interface InboxTreeItemConstructors {
  workItem: Constructor<InboxWorkItemTreeItem>;
  gitRepositoryPullRequest: Constructor<InboxPullRequestTreeItem>;
  inboxException: Constructor<InboxExceptionTreeItem>;
  inboxDoneGroup: Constructor<InboxDoneGroupTreeItem>;
  inboxMessage: Constructor<InboxMessageTreeItem>;
}

export abstract class AbstractInboxTreePartProvider<Context> extends TreePartProvider<InboxViewItem, Context> {
  #constructors: InboxTreeItemConstructors;

  constructor(constructors: InboxTreeItemConstructors) {
    super();
    this.#constructors = constructors;
  }

  protected abstract getViewItems(): Observable<InboxViewItem[]>;

  override getItems(_context: Observable<Context>): Observable<ItemInformation<InboxViewItem>> {
    return this.getViewItems().pipe(
      convertIterableToMap(getKey),
      mapToMapChangeSet<string, InboxViewItem>((a, b) => a.type === b.type && a.isEqual(b as never)),
      map((changes) => ({ changes })),
      withItemObservable<InboxViewItem, InboxViewItem>(switchMap((item) => this.#loadDetails(item))),
    );
  }

  #loadDetails(item: InboxViewItem): Observable<InboxViewItem> {
    switch (item.type) {
      case "workItem":
        return this.#withDetails(
          item,
          loadWorkItemIcon<InboxWorkItemItem>((i) => this.appendRefreshObservable(i, "workItemIcons")),
        );
      case "gitRepositoryPullRequest":
        // the status of done entries is not worth a request
        return item.inbox.done || !item.pullRequest.lastMergeCommit?.commitId
          ? of(item)
          : this.#withDetails(
              item,
              loadGitRepositoryPullRequestStatusses<InboxPullRequestItem>((i) =>
                this.appendRefreshObservable(i, "pullRequestStatus"),
              ),
            );
      default:
        return of(item);
    }
  }

  /** Shows the item right away, and also if loading the details fails */
  #withDetails<Item extends InboxItem>(
    item: Item,
    loadDetails: (input: Observable<Item>) => Observable<unknown>,
  ): Observable<InboxViewItem> {
    return concat(
      of(item),
      of(item).pipe(
        loadDetails,
        map((result) => result as Item),
        catchError(() => of(item)),
      ),
    );
  }

  override updateTreeItem(item: InboxViewItem, _key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    const constructor: Constructor<AbstractTreeItem<any>> = this.#constructors[item.type];
    return createOrUpdateTreeItem(oldTreeItem, constructor, item);
  }
}

function getKey(item: InboxViewItem) {
  switch (item.type) {
    case "workItem":
    case "gitRepositoryPullRequest":
      return `${item.account.accountId}/${item.inbox.key}`;
    case "inboxException":
      return `exception/${item.accountId}/${item.sourceLabel}`;
    case "inboxDoneGroup":
      return "done";
    case "inboxMessage":
      return `message/${item.message}`;
  }
}
