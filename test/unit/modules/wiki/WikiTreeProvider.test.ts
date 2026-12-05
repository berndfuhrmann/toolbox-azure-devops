import { WikiType, WikiV2 } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { Account } from "../../../../src/modules/core/account";
import { ProjectContext } from "../../../../src/modules/core/items/ProjectItem";
import { createWikiItem } from "../../../../src/modules/wiki/items/WikiItem";
import { createWikiPageItem } from "../../../../src/modules/wiki/items/WikiPageItem";
import { WikiPageTreeItem } from "../../../../src/modules/wiki/treeItems/WikiPageTreeItem";
import { WikiTreeItem } from "../../../../src/modules/wiki/treeItems/WikiTreeItem";
import { WikiTreeProvider } from "../../../../src/modules/wiki/WikiTreeProvider";

const project: ProjectContext = {
  account: { accountId: "account-1" } as Account,
  container: {} as any,
  projectId: "project-1",
  refreshObservables: {},
};

function sort(treeItems: any[]) {
  const provider = new WikiTreeProvider({} as any) as any;
  provider.sortTreeItems(treeItems, undefined);
  return treeItems;
}

function wikiTreeItem(wiki: WikiV2, pinned = false) {
  const treeItem = new WikiTreeItem();
  treeItem.updateFrom({ ...createWikiItem(project, wiki, {}), ...(pinned ? { pinned: true } : {}) } as any);
  return treeItem;
}

test("sorts wikis: pinned first, then the project wiki, then code wikis by name", () => {
  const projectWiki = wikiTreeItem({ id: "p", name: "Zebra Project Wiki", type: WikiType.ProjectWiki });
  const codeA = wikiTreeItem({ id: "a", name: "Api Docs", type: WikiType.CodeWiki });
  const codeB = wikiTreeItem({ id: "b", name: "Build Docs", type: WikiType.CodeWiki });
  const pinnedCode = wikiTreeItem({ id: "c", name: "Pinned Code Wiki", type: WikiType.CodeWiki }, true);
  expect(sort([codeB, projectWiki, pinnedCode, codeA])).toEqual([pinnedCode, projectWiki, codeA, codeB]);
});

test("sorts pages by their order in Azure DevOps, not by name", () => {
  const wiki = createWikiItem(project, { id: "p", name: "Wiki", type: WikiType.ProjectWiki }, {});
  const [second, first, unordered] = [{ path: "/Alpha", order: 1 }, { path: "/Zulu", order: 0 }, { path: "/Mike" }].map(
    (page) => {
      const treeItem = new WikiPageTreeItem();
      treeItem.updateFrom(createWikiPageItem(wiki, page, {}));
      return treeItem;
    },
  );
  expect(sort([unordered, second, first])).toEqual([first, second, unordered]);
});
