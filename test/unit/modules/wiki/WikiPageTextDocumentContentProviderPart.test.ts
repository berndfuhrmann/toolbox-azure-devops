import { of } from "rxjs";
import { Readable } from "node:stream";
import { Uri } from "vscode";
import { extensionUrlScheme } from "../../../../src/config";
import { types } from "../../../../src/generated/types";
import { Account } from "../../../../src/modules/core/account";
import { AccountContextProvider } from "../../../../src/modules/core/AccountContextProvider";
import { createWikiPageItem } from "../../../../src/modules/wiki/items/WikiPageItem";
import { WikiPageTreeItem } from "../../../../src/modules/wiki/treeItems/WikiPageTreeItem";
import {
  createWikiPageUri,
  parseWikiPageUri,
  WikiPageTextDocumentContentProviderPart,
  WikiPageUriParameters,
} from "../../../../src/modules/wiki/WikiPageTextDocumentContentProviderPart";

const parameters: WikiPageUriParameters = {
  accountId: "account-1",
  projectId: "project-1",
  wikiId: "wiki-1",
  path: "/Getting-Started/Installation",
  versionDescriptor: { version: "wikiMaster" },
};

describe("wiki page uri", () => {
  test("round trips all parameters and ends in .md", () => {
    const uri = createWikiPageUri(parameters, "Installation");
    expect(uri.scheme).toBe(extensionUrlScheme);
    expect(uri.path.endsWith(".md")).toBe(true);
    expect(parseWikiPageUri(uri)).toEqual(parameters);
  });

  test("round trips without a version", () => {
    const uri = createWikiPageUri({ ...parameters, versionDescriptor: undefined }, "Home");
    expect(parseWikiPageUri(uri)).toEqual({ ...parameters, versionDescriptor: undefined });
  });

  test("rejects uris of other providers", () => {
    expect(parseWikiPageUri(Uri.parse(extensionUrlScheme + "://pipelines.buildlog/x?accountId=a"))).toBeUndefined();
    expect(parseWikiPageUri(Uri.parse("file:///tmp/x.md"))).toBeUndefined();
  });

  test("rejects incomplete uris", () => {
    const uri = Uri.from({ scheme: extensionUrlScheme, authority: "wiki.page", path: "/x.md", query: "accountId=a" });
    expect(parseWikiPageUri(uri)).toBeUndefined();
  });
});

describe("WikiPageTextDocumentContentProviderPart", () => {
  const getPageText = vi.fn();
  const accountContainer = {
    get: vi.fn((type: symbol) => (type === types.ApiService ? { wikiApi: () => of({ getPageText }) } : undefined)),
  };
  const accountContextProvider = {
    getAccountContainer: vi.fn((accountId: string) => (accountId === "account-1" ? accountContainer : undefined)),
  } as unknown as AccountContextProvider;
  const provider = new WikiPageTextDocumentContentProviderPart(accountContextProvider);

  beforeEach(() => {
    getPageText.mockReset();
  });

  test("builds the uri of a page tree item", async () => {
    const treeItem = new WikiPageTreeItem();
    treeItem.data = createWikiPageItem(
      {
        account: { accountId: "account-1" } as Account,
        container: {} as any,
        projectId: "project-1",
        wikiId: "wiki-1",
        wikiVersion: { version: "wikiMaster" },
        refreshObservables: {},
      },
      { path: "/Getting-Started/Installation" },
      {},
    );

    const uris = await provider.handleItem(treeItem);

    expect(uris).toHaveLength(1);
    expect(provider.handles(uris![0]!)).toBe(true);
    expect(parseWikiPageUri(uris![0]!)).toEqual(parameters);
    expect(uris![0]!.path).toBe("/Installation.md");
  });

  test("ignores other tree items", async () => {
    expect(await provider.handleItem({ label: "x" } as any)).toBeUndefined();
  });

  test("loads the page content as text", async () => {
    getPageText.mockResolvedValue(Readable.from(["# Installation\n", "Steps"]));

    const content = await provider.provideTextDocumentContent(createWikiPageUri(parameters, "Installation"));

    expect(content).toBe("# Installation\nSteps");
    expect(getPageText).toHaveBeenCalledWith(
      "project-1",
      "wiki-1",
      "/Getting-Started/Installation",
      0,
      { version: "wikiMaster" },
      true,
    );
  });

  test("returns an empty document for unknown accounts", async () => {
    const uri = createWikiPageUri({ ...parameters, accountId: "unknown" }, "Installation");
    expect(await provider.provideTextDocumentContent(uri)).toBe("");
    expect(getPageText).not.toHaveBeenCalled();
  });
});
