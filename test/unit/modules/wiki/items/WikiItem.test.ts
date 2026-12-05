import { WikiType, WikiV2 } from "azure-devops-node-api/interfaces/WikiInterfaces";
import { GitVersionType } from "azure-devops-node-api/interfaces/GitInterfaces";
import { Account } from "../../../../../src/modules/core/account";
import { ProjectContext } from "../../../../../src/modules/core/items/ProjectItem";
import {
  compareWikiContext,
  createWikiItem,
  getDefaultWikiVersion,
  getWikiItemKey,
  isCodeWiki,
  isWikiItem,
  openInWebGetUrl,
} from "../../../../../src/modules/wiki/items/WikiItem";

const account = { accountId: "account-1" } as Account;
const project: ProjectContext = { account, container: {} as any, projectId: "project-1", refreshObservables: {} };

const projectWiki: WikiV2 = {
  id: "wiki-1",
  name: "Project Wiki",
  type: WikiType.ProjectWiki,
  remoteUrl: "https://dev.azure.com/org/project/_wiki/wikis/wiki-1",
  versions: [{ version: "wikiMaster", versionType: GitVersionType.Branch }],
};

const codeWiki: WikiV2 = {
  id: "wiki-2",
  name: "Docs",
  type: WikiType.CodeWiki,
  repositoryId: "repo-1",
  mappedPath: "/docs",
  versions: [
    { version: "main", versionType: GitVersionType.Branch },
    { version: "release", versionType: GitVersionType.Branch },
  ],
};

describe("createWikiItem", () => {
  test("copies the project context and takes the first version as the browsed version", () => {
    const item = createWikiItem(project, codeWiki, {});
    expect(item.type).toBe("wiki");
    expect(item.projectId).toBe("project-1");
    expect(item.wikiId).toBe("wiki-2");
    expect(item.wikiVersion).toEqual({ version: "main", versionType: GitVersionType.Branch });
    expect(isWikiItem(item)).toBe(true);
  });

  test("items with the same wiki are equal, items with changed wiki data are not", () => {
    const a = createWikiItem(project, projectWiki, {});
    const b = createWikiItem(project, { ...projectWiki }, {});
    const c = createWikiItem(project, { ...projectWiki, name: "Renamed" }, {});
    expect(a.isEqual(b)).toBe(true);
    expect(a.isEqual(c)).toBe(false);
  });
});

describe("compareWikiContext", () => {
  test("differs when the wiki id or the version differs", () => {
    const a = createWikiItem(project, codeWiki, {});
    expect(compareWikiContext(a, { ...a })).toBe(true);
    expect(compareWikiContext(a, { ...a, wikiId: "other" })).toBe(false);
    expect(compareWikiContext(a, { ...a, wikiVersion: { version: "release" } })).toBe(false);
  });
});

test("getWikiItemKey combines account and wiki", () => {
  expect(getWikiItemKey(createWikiItem(project, projectWiki, {}))).toBe("account-1/wiki-1");
});

test("openInWebGetUrl returns the remote url of the wiki", () => {
  expect(openInWebGetUrl(createWikiItem(project, projectWiki, {}))).toBe(projectWiki.remoteUrl);
  expect(openInWebGetUrl(createWikiItem(project, codeWiki, {}))).toBeUndefined();
});

test("isCodeWiki distinguishes wiki types", () => {
  expect(isCodeWiki(projectWiki)).toBe(false);
  expect(isCodeWiki(codeWiki)).toBe(true);
});

test("getDefaultWikiVersion is undefined without versions", () => {
  expect(getDefaultWikiVersion({ id: "x" })).toBeUndefined();
});
