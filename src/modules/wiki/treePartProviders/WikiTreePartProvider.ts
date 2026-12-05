import { inject } from "inversify";
import { map, Observable, switchMap } from "rxjs";
import { Constructor } from "../../../common/constructor";
import { createException, Exception, isException } from "../../../common/Exception";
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
import type { ProjectContext } from "../../core/items/ProjectItem";
import { createWikiItem, getWikiItemKey, WikiItem } from "../items/WikiItem";
import type { WikiTreeItem } from "../treeItems/WikiTreeItem";

export const wikisNotSupportedMessage = "Wikis are not supported by this server";

/**
 * `azure-devops-node-api` negotiates API versions per resource. A server without the wiki area
 * (e.g. TFS 2017) has no location for it, which the client reports with this error.
 */
export function isApiLocationMissing(error: Error): boolean {
  return error.message.startsWith("Failed to find api location");
}

/** Replaces the technical "api location" error by a message a user can act on. */
export function mapUnsupportedServerException<T>(result: T | Exception): T | Exception {
  if (isException(result) && isApiLocationMissing(result.error)) {
    return createException(new Error(wikisNotSupportedMessage));
  }
  return result;
}

export class WikiTreePartProvider extends TreePartProvider<WikiItem | Exception, ProjectContext> {
  getItems(context: Observable<ProjectContext>): Observable<ItemInformation<WikiItem | Exception>> {
    return context.pipe(
      switchMap((context) => {
        const { refreshObservables, refreshObservable } = this.createRefreshObservables("wiki");
        return context.container
          .get<WikiService>(types.WikiService)
          .wikis(context.projectId, refreshObservable)
          .pipe(
            map(mapUnsupportedServerException),
            mapX((wikis) => wikis.map((wiki) => createWikiItem(context, wiki, refreshObservables))),
            map((items) => ({ items, refreshObservables })),
          );
      }),
      // outside of switchMap, so that the items of the previous context are removed or updated, not added a second time
      fromArrayWithItemInformation((item: WikiItem) => getWikiItemKey(item)),
    );
  }

  #wikiTreeItemConstructor: Constructor<WikiTreeItem>;
  constructor(
    @inject(types.PinnableWikiTreeItem)
    WikiTreeItemConstructor: Constructor<WikiTreeItem>,
  ) {
    super();
    this.#wikiTreeItemConstructor = WikiTreeItemConstructor;
  }

  override updateTreeItem(item: WikiItem | Exception, key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    return updateExceptionTreeItem(item, oldTreeItem) ?? this.updateTreeItemImpl(item as WikiItem, key, oldTreeItem);
  }

  updateTreeItemImpl(item: WikiItem, _key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    return createOrUpdateTreeItem(oldTreeItem, this.#wikiTreeItemConstructor, item);
  }
}
