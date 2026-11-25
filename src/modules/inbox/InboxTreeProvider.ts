import { inject, injectable, injectFromHierarchy } from "inversify";
import vscode from "vscode";
import { AbstractTreeProvider } from "../../common/AbstractTreeProvider";
import { sortByBoolean, sortByType, sorter } from "../../common/sorting";
import { AbstractTreeItem } from "../../common/treeItems/AbstractTreeItem";
import { TreePartProvider } from "../../common/treePartProvider/TreePartProvider";
import { InboxTreeProviderResolver } from "../../generated/treeProviderResolvers";
import { types } from "../../generated/types";
import { compareRepositoryTreeItems } from "../repository/compareRepositoryTreeItems";
import { GitRepositoryPullRequestTreeItem } from "../repository/treeItems/GitRepositoryPullRequestTreeItem";
import { GitRepositoryPullRequestReviewersTreeItem } from "../repository/treeItems/GitRepositoryPullRequestReviewersTreeItem";
import { compareWorkItemTreeItems } from "../workItem/compareWorkItemTreeItems";
import { compareInboxEntries, defaultInboxSortOrder } from "./inboxArrangement";
import type { InboxEntry } from "./inboxEntry";
import { InboxDoneGroupTreeItem } from "./treeItems/InboxDoneGroupTreeItem";
import { InboxExceptionTreeItem } from "./treeItems/InboxExceptionTreeItem";

const compareInboxItems = compareInboxEntries(defaultInboxSortOrder);

function getInboxEntry(treeItem: AbstractTreeItem<any>): InboxEntry | undefined {
  return treeItem.data.inbox;
}

// Pinned items are not sorted first, since pinning is not available in the inbox.
const compareInboxTreeItems = sorter<AbstractTreeItem<any>>(
  sortByBoolean((treeItem) => treeItem instanceof InboxDoneGroupTreeItem),
  sortByType([[InboxExceptionTreeItem, undefined]]),
  // messages come after the entries
  sortByBoolean((treeItem) => !(treeItem instanceof InboxExceptionTreeItem) && !getInboxEntry(treeItem)),
  (a, b) => {
    const entryA = getInboxEntry(a);
    const entryB = getInboxEntry(b);
    return entryA && entryB ? compareInboxItems(entryA, entryB) : 0;
  },
);

@injectable()
@injectFromHierarchy({
  extendConstructorArguments: false,
  extendProperties: true,
})
export class InboxTreeProvider extends AbstractTreeProvider {
  #resolver: InboxTreeProviderResolver;

  constructor(
    @inject(types.InboxTreeProviderResolver)
    resolver: InboxTreeProviderResolver,
  ) {
    super();
    this.#resolver = resolver;
  }

  protected override sortTreeItems(
    treeItems: AbstractTreeItem<any>[],
    parent: AbstractTreeItem<any> | undefined,
  ): void {
    if (parent === undefined || parent instanceof InboxDoneGroupTreeItem) {
      treeItems.sort(compareInboxTreeItems);
    } else if (
      parent instanceof GitRepositoryPullRequestTreeItem ||
      parent instanceof GitRepositoryPullRequestReviewersTreeItem
    ) {
      treeItems.sort(compareRepositoryTreeItems);
    } else {
      treeItems.sort(compareWorkItemTreeItems);
    }
  }

  protected override getTreePartProvider(
    element: AbstractTreeItem<any> | undefined,
  ): TreePartProvider<any, any> | undefined {
    return this.#resolver.getTreePartProvider(element);
  }

  override registerTreeView(treeView: vscode.TreeView<AbstractTreeItem<any>>) {
    const disposable = super.registerTreeView(treeView);
    // Hiding the view stops loading. VS Code only asks for items again if it is told to.
    const visibilityDisposable = treeView.onDidChangeVisibility(({ visible }) => {
      if (visible) {
        this.notifyTreeDataChange(undefined);
      }
    });
    return vscode.Disposable.from(disposable, visibilityDisposable);
  }
}
