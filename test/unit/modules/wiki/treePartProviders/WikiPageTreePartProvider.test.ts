import { WikiPage } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { firstValueFrom, of } from "rxjs";
import { createException, isException } from "../../../../../src/common/Exception";
import { types } from "../../../../../src/generated/types";
import { Account } from "../../../../../src/modules/core/account";
import { createWikiItem, WikiItem } from "../../../../../src/modules/wiki/items/WikiItem";
import { createWikiPageItem, WikiPageItem } from "../../../../../src/modules/wiki/items/WikiPageItem";
import { WikiPageTreeItem } from "../../../../../src/modules/wiki/treeItems/WikiPageTreeItem";
import { WikiPageTreePartProvider } from "../../../../../src/modules/wiki/treePartProviders/WikiPageTreePartProvider";
import { wikisNotSupportedMessage } from "../../../../../src/modules/wiki/treePartProviders/WikiTreePartProvider";

const account = { accountId: "account-1" } as Account;

const rootPage: WikiPage = {
  path: "/",
  subPages: [
    { id: 1, path: "/Home", order: 0 },
    {
      id: 2,
      path: "/Guide",
      order: 1,
      subPages: [
        { id: 3, path: "/Guide/Install", order: 0 },
        { id: 4, path: "/Guide/Configure", order: 1 },
      ],
    },
  ],
};

function createProvider(pageTreeResult: unknown) {
  const pageTree = vi.fn((_project: string, _wikiId: string, _version: unknown, _refreshTrigger: unknown) =>
    of(pageTreeResult),
  );
  const container = { get: vi.fn((type: symbol) => (type === types.WikiService ? { pageTree } : undefined)) };
  const provider = new WikiPageTreePartProvider(WikiPageTreeItem);
  const wikiItem: WikiItem = createWikiItem(
    { account, container: container as any, projectId: "project-1", refreshObservables: {} },
    { id: "wiki-1", name: "Wiki", versions: [{ version: "wikiMaster" }] },
    {},
  );
  return { provider, wikiItem, pageTree };
}

function addedKeys(changes: { added: Map<string, unknown> }) {
  return [...changes.added.keys()];
}

test("loads the page hierarchy of a wiki once and emits its top-level pages", async () => {
  const { provider, wikiItem, pageTree } = createProvider(rootPage);

  const information = await firstValueFrom(provider.getItems(of(wikiItem)));

  expect(pageTree).toHaveBeenCalledTimes(1);
  expect(pageTree.mock.calls[0]!.slice(0, 3)).toEqual(["project-1", "wiki-1", { version: "wikiMaster" }]);
  expect(addedKeys(information.changes)).toEqual(["account-1/wiki-1:/Home", "account-1/wiki-1:/Guide"]);
  const guide = information.changes.added.get("account-1/wiki-1:/Guide") as WikiPageItem;
  expect(guide.page.subPages).toHaveLength(2);
  expect(information.refreshObservables).toHaveProperty("wikiPages");
});

test("derives the children of a page from the page itself without a request", async () => {
  const { provider, wikiItem, pageTree } = createProvider(rootPage);
  const refreshObservables = { wikiPages: {} as any };
  const guideItem = createWikiPageItem(wikiItem, rootPage.subPages![1]!, refreshObservables);

  const information = await firstValueFrom(provider.getItems(of(guideItem)));

  expect(pageTree).not.toHaveBeenCalled();
  expect(addedKeys(information.changes)).toEqual([
    "account-1/wiki-1:/Guide/Install",
    "account-1/wiki-1:/Guide/Configure",
  ]);
  // refreshing a page refreshes the hierarchy of its wiki
  expect(information.refreshObservables).toBe(refreshObservables);
});

test("emits nothing for a page without sub pages", async () => {
  const { provider, wikiItem } = createProvider(rootPage);
  const homeItem = createWikiPageItem(wikiItem, rootPage.subPages![0]!, {});

  const information = await firstValueFrom(provider.getItems(of(homeItem)));

  expect(information.changes.added.size).toBe(0);
});

test("passes exceptions through and translates a missing wiki API", async () => {
  const { provider, wikiItem } = createProvider(
    createException(new Error("Failed to find api location for area: wiki")),
  );

  const information = await firstValueFrom(provider.getItems(of(wikiItem)));

  const exception = information.changes.added.get("exception");
  expect(isException(exception)).toBe(true);
  expect((exception as any).error.message).toBe(wikisNotSupportedMessage);
});

test("creates and updates page tree items", () => {
  const { provider, wikiItem } = createProvider(rootPage);
  const item = createWikiPageItem(wikiItem, rootPage.subPages![1]!, {});

  const created = provider.updateTreeItem(item, "key", undefined);
  expect(created.updated).toBe(true);
  expect(created.treeItem).toBeInstanceOf(WikiPageTreeItem);
  expect(created.treeItem.label).toBe("Guide");
  expect(created.treeItem.hasTag("inWeb")).toBe(true);

  const unchanged = provider.updateTreeItem(item, "key", created.treeItem);
  expect(unchanged.treeItem).toBe(created.treeItem);
  expect(unchanged.updated).toBe(false);
});
