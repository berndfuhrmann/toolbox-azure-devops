import { WikiPage } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { Account } from "../../../../../src/modules/core/account";
import { WikiContext } from "../../../../../src/modules/wiki/items/WikiItem";
import {
  createWikiPageItem,
  getWikiPageItemKey,
  getWikiPageTitle,
  hasSubPages,
  isWikiPageItem,
  openInWebGetUrl,
} from "../../../../../src/modules/wiki/items/WikiPageItem";

const account = { accountId: "account-1" } as Account;
const wikiContext: WikiContext = {
  account,
  container: {} as any,
  projectId: "project-1",
  wikiId: "wiki-1",
  wikiVersion: { version: "wikiMaster" },
  refreshObservables: {},
};

const page: WikiPage = {
  id: 5,
  path: "/Getting-Started/Installation",
  order: 2,
  remoteUrl: "https://dev.azure.com/org/project/_wiki/wikis/wiki-1/5/Installation",
  subPages: [{ id: 6, path: "/Getting-Started/Installation/Windows" }],
};

describe("createWikiPageItem", () => {
  test("copies the wiki context", () => {
    const item = createWikiPageItem(wikiContext, page, {});
    expect(item.type).toBe("wikiPage");
    expect(isWikiPageItem(item)).toBe(true);
    expect(item.wikiId).toBe("wiki-1");
    expect(item.wikiVersion).toEqual({ version: "wikiMaster" });
    expect(item.page).toBe(page);
  });

  test("compares pages deeply, including sub pages", () => {
    const a = createWikiPageItem(wikiContext, page, {});
    const b = createWikiPageItem(wikiContext, structuredClone(page), {});
    const c = createWikiPageItem(wikiContext, { ...page, subPages: [] }, {});
    expect(a.isEqual(b)).toBe(true);
    expect(a.isEqual(c)).toBe(false);
  });
});

test("getWikiPageItemKey combines account, wiki and path", () => {
  expect(getWikiPageItemKey(createWikiPageItem(wikiContext, page, {}))).toBe(
    "account-1/wiki-1:/Getting-Started/Installation",
  );
});

test("openInWebGetUrl returns the remote url of the page", () => {
  expect(openInWebGetUrl(createWikiPageItem(wikiContext, page, {}))).toBe(page.remoteUrl);
});

describe("getWikiPageTitle", () => {
  test("uses the last path segment and shows dashes as spaces", () => {
    expect(getWikiPageTitle({ path: "/Getting-Started/Installation" })).toBe("Installation");
    expect(getWikiPageTitle({ path: "/Getting-Started" })).toBe("Getting Started");
  });

  test("names the root page Home", () => {
    expect(getWikiPageTitle({ path: "/" })).toBe("Home");
    expect(getWikiPageTitle({})).toBe("Home");
  });
});

test("hasSubPages", () => {
  expect(hasSubPages(page)).toBe(true);
  expect(hasSubPages({ path: "/x", subPages: [] })).toBe(false);
  expect(hasSubPages({ path: "/x" })).toBe(false);
});
