import { GitVersionDescriptor } from "azure-devops-node-api/interfaces/GitInterfaces";
import { WikiType, WikiV2 } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { isDeepStrictEqual } from "node:util";
import { Subject } from "rxjs";
import { compareProjectContext, ProjectContext } from "../../core/items/ProjectItem";

export function isWikiItem(item: { type: string }): item is WikiItem {
  return item.type === "wiki";
}

export function compareWikiContext(a: WikiContext, b: WikiContext) {
  if (!compareProjectContext(a, b)) {
    return false;
  }
  return a.wikiId === b.wikiId && isDeepStrictEqual(a.wikiVersion, b.wikiVersion);
}

export function compareWikiItem(a: WikiItem, b: WikiItem) {
  if (!compareWikiContext(a, b)) {
    return false;
  }
  return isDeepStrictEqual(a.wiki, b.wiki);
}

export function getWikiItemKey(item: WikiContext): string {
  return item.account.accountId + "/" + item.wikiId;
}

export function openInWebGetUrl(item: WikiItem) {
  return item.wiki.remoteUrl;
}

export function isCodeWiki(wiki: WikiV2) {
  return wiki.type === WikiType.CodeWiki;
}

/**
 * The version (branch) of the wiki that is browsed. Code wikis can be published from several branches;
 * the first one is used. Project wikis have a single version.
 */
export function getDefaultWikiVersion(wiki: WikiV2): GitVersionDescriptor | undefined {
  return wiki.versions?.[0];
}

export interface WikiContext extends ProjectContext {
  wikiId: string;
  wikiVersion: GitVersionDescriptor | undefined;
}

export interface WikiItem extends WikiContext {
  readonly type: "wiki";
  wiki: WikiV2;
  isEqual(other: WikiItem): boolean;
}

export function createWikiItem(
  parent: ProjectContext,
  wiki: WikiV2,
  refreshObservables: Record<string, Subject<number>>,
): WikiItem {
  return {
    type: "wiki",
    account: parent.account,
    container: parent.container,
    projectId: parent.projectId,
    wikiId: wiki.id!,
    wikiVersion: getDefaultWikiVersion(wiki),
    refreshObservables,
    wiki,
    isEqual(other) {
      return compareWikiItem(this, other);
    },
  };
}
