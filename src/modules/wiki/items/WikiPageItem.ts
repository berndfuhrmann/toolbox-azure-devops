import { WikiPage } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { isDeepStrictEqual } from "node:util";
import { Subject } from "rxjs";
import { compareWikiContext, WikiContext } from "./WikiItem";

export function isWikiPageItem(item: { type: string }): item is WikiPageItem {
  return item.type === "wikiPage";
}

export function compareWikiPageItem(a: WikiPageItem, b: WikiPageItem) {
  if (!compareWikiContext(a, b)) {
    return false;
  }
  return isDeepStrictEqual(a.page, b.page);
}

export function getWikiPageItemKey(item: WikiPageItem): string {
  return item.account.accountId + "/" + item.wikiId + ":" + (item.page.path ?? "");
}

export function openInWebGetUrl(item: WikiPageItem) {
  return item.page.remoteUrl;
}

/**
 * The title of a page is the last segment of its path, e.g. "Installation" for "/Getting Started/Installation".
 * Azure DevOps encodes some characters in page paths; "-" stands for a space.
 */
export function getWikiPageTitle(page: WikiPage): string {
  const path = page.path ?? "";
  const lastSegment = path
    .split("/")
    .filter((segment) => segment.length > 0)
    .at(-1);
  if (lastSegment === undefined) {
    return "Home";
  }
  return lastSegment.replaceAll("-", " ");
}

export function hasSubPages(page: WikiPage): boolean {
  return (page.subPages?.length ?? 0) > 0;
}

export interface WikiPageItem extends WikiContext {
  readonly type: "wikiPage";
  page: WikiPage;
  isEqual(other: WikiPageItem): boolean;
}

export function createWikiPageItem(
  parent: WikiContext,
  page: WikiPage,
  refreshObservables: Record<string, Subject<number>>,
): WikiPageItem {
  return {
    type: "wikiPage",
    account: parent.account,
    container: parent.container,
    projectId: parent.projectId,
    wikiId: parent.wikiId,
    wikiVersion: parent.wikiVersion,
    refreshObservables,
    page,
    isEqual(other) {
      return compareWikiPageItem(this, other);
    },
  };
}
