import { WikiType, WikiV2 } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { firstValueFrom, of } from "rxjs";
import { createException, isException } from "../../../../../src/common/Exception";
import { types } from "../../../../../src/generated/types";
import { Account } from "../../../../../src/modules/core/account";
import { ProjectContext } from "../../../../../src/modules/core/items/ProjectItem";
import { WikiItem } from "../../../../../src/modules/wiki/items/WikiItem";
import { WikiTreeItem } from "../../../../../src/modules/wiki/treeItems/WikiTreeItem";
import {
  isApiLocationMissing,
  mapUnsupportedServerException,
  WikiTreePartProvider,
  wikisNotSupportedMessage,
} from "../../../../../src/modules/wiki/treePartProviders/WikiTreePartProvider";

const account = { accountId: "account-1" } as Account;

const wikis: WikiV2[] = [
  { id: "wiki-1", name: "Project Wiki", type: WikiType.ProjectWiki, versions: [{ version: "wikiMaster" }] },
  { id: "wiki-2", name: "Docs", type: WikiType.CodeWiki, repositoryId: "repo", versions: [{ version: "main" }] },
];

function createProvider(wikisResult: unknown) {
  const wikisMock = vi.fn((_project: string, _refreshTrigger: unknown) => of(wikisResult));
  const container = { get: vi.fn((type: symbol) => (type === types.WikiService ? { wikis: wikisMock } : undefined)) };
  const project: ProjectContext = {
    account,
    container: container as any,
    projectId: "project-1",
    refreshObservables: {},
  };
  const provider = new WikiTreePartProvider(WikiTreeItem);
  return { provider, project, wikisMock };
}

test("emits one item per wiki of the project", async () => {
  const { provider, project, wikisMock } = createProvider(wikis);

  const information = await firstValueFrom(provider.getItems(of(project)));

  expect(wikisMock.mock.calls[0]![0]).toBe("project-1");
  expect([...information.changes.added.keys()]).toEqual(["account-1/wiki-1", "account-1/wiki-2"]);
  const docs = information.changes.added.get("account-1/wiki-2") as WikiItem;
  expect(docs.wikiVersion).toEqual({ version: "main" });
  expect(information.refreshObservables).toHaveProperty("wiki");
});

test("shows a server without the wiki API as unsupported", async () => {
  const { provider, project } = createProvider(
    createException(new Error("Failed to find api location for area: wiki id: x")),
  );

  const information = await firstValueFrom(provider.getItems(of(project)));

  const exception = information.changes.added.get("exception");
  expect(isException(exception)).toBe(true);
  expect((exception as any).error.message).toBe(wikisNotSupportedMessage);
});

test("creates wiki tree items with type specific presentation", () => {
  const { provider, project } = createProvider(wikis);
  const information = provider.getItems(of(project));
  return firstValueFrom(information).then((information) => {
    const projectWiki = provider.updateTreeItem(information.changes.added.get("account-1/wiki-1")!, "a", undefined);
    const codeWiki = provider.updateTreeItem(information.changes.added.get("account-1/wiki-2")!, "b", undefined);
    expect(projectWiki.treeItem).toBeInstanceOf(WikiTreeItem);
    expect(projectWiki.treeItem.label).toBe("Project Wiki");
    expect(projectWiki.treeItem.description).toBeUndefined();
    expect(projectWiki.treeItem.hasTag("inWeb")).toBe(true);
    expect(codeWiki.treeItem.label).toBe("Docs");
    expect(codeWiki.treeItem.description).toBe("main");
  });
});

describe("mapUnsupportedServerException", () => {
  test("keeps results and other errors", () => {
    expect(mapUnsupportedServerException(wikis)).toBe(wikis);
    const other = createException(new Error("401"));
    expect(mapUnsupportedServerException(other)).toBe(other);
  });

  test("detects the client error for a missing resource area", () => {
    expect(isApiLocationMissing(new Error("Failed to find api location for area: wiki id: 1"))).toBe(true);
    expect(isApiLocationMissing(new Error("Not found"))).toBe(false);
  });
});
