import { WikiPage } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { inject } from "inversify";
import { map, Observable, of, switchMap } from "rxjs";
import { Constructor } from "../../../common/constructor";
import { Exception } from "../../../common/Exception";
import { mapX } from "../../../common/exceptionOperators";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import { fromArrayWithItemInformation } from "../../../common/treePartProvider/fromArray";
import {
  createOrUpdateTreeItem,
  ItemInformation,
  TreePartProvider,
} from "../../../common/treePartProvider/TreePartProvider";
import { updateExceptionTreeItem } from "../../../common/treePartProvider/updateExceptionTreeItem";
import { WikiService } from "../../../generated/services";
import { types } from "../../../generated/types";
import type { WikiItem } from "../items/WikiItem";
import { createWikiPageItem, getWikiPageItemKey, isWikiPageItem, WikiPageItem } from "../items/WikiPageItem";
import type { WikiPageTreeItem } from "../treeItems/WikiPageTreeItem";
import { mapUnsupportedServerException } from "./WikiTreePartProvider";

/**
 * Provides the pages below a wiki or below a page.
 *
 * The whole page hierarchy of a wiki is loaded with one request when the wiki is expanded.
 * Pages carry their sub pages, so the children of a page are derived from the page item
 * without another request. Refreshing a page reloads the hierarchy of its wiki.
 */
export class WikiPageTreePartProvider extends TreePartProvider<WikiPageItem | Exception, WikiItem | WikiPageItem> {
  getItems(context: Observable<WikiItem | WikiPageItem>): Observable<ItemInformation<WikiPageItem | Exception>> {
    return context.pipe(
      switchMap((context) => {
        if (isWikiPageItem(context)) {
          return of({
            items: createChildItems(context, context.page, context.refreshObservables),
            refreshObservables: context.refreshObservables,
          });
        }
        const { refreshObservables, refreshObservable } = this.createRefreshObservables("wikiPages");
        return context.container
          .get<WikiService>(types.WikiService)
          .pageTree(context.projectId, context.wikiId, context.wikiVersion, refreshObservable)
          .pipe(
            map(mapUnsupportedServerException),
            mapX((rootPage) => createChildItems(context, rootPage, refreshObservables)),
            map((items) => ({ items, refreshObservables })),
          );
      }),
      // outside of switchMap, so that the items of the previous context are removed or updated, not added a second time
      fromArrayWithItemInformation((item: WikiPageItem) => getWikiPageItemKey(item)),
    );
  }

  #wikiPageTreeItemConstructor: Constructor<WikiPageTreeItem>;
  constructor(
    @inject(types.WikiPageTreeItem)
    WikiPageTreeItemConstructor: Constructor<WikiPageTreeItem>,
  ) {
    super();
    this.#wikiPageTreeItemConstructor = WikiPageTreeItemConstructor;
  }

  override updateTreeItem(item: WikiPageItem | Exception, key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    return (
      updateExceptionTreeItem(item, oldTreeItem) ?? this.updateTreeItemImpl(item as WikiPageItem, key, oldTreeItem)
    );
  }

  updateTreeItemImpl(item: WikiPageItem, _key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    return createOrUpdateTreeItem(oldTreeItem, this.#wikiPageTreeItemConstructor, item);
  }
}

function createChildItems(
  parent: WikiItem | WikiPageItem,
  page: WikiPage,
  refreshObservables: WikiPageItem["refreshObservables"],
): WikiPageItem[] {
  return (page.subPages ?? []).map((subPage) => createWikiPageItem(parent, subPage, refreshObservables));
}
