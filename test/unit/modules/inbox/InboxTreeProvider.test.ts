import { MemoryStorageService } from "../../helper/MemoryStorageService";

vi.mock("../../../../src/common/storage/VSCodeStorageService", () => ({
  VSCodeStorageService: MemoryStorageService,
}));

import { NEVER, of } from "rxjs";
import { createException } from "../../../../src/common/Exception";
import { AbstractTreeItem } from "../../../../src/common/treeItems/AbstractTreeItem";
import { registerTreeProviderResolver } from "../../../../src/generated/register";
import { types } from "../../../../src/generated/types";
import { AccountContextProvider } from "../../../../src/modules/core/AccountContextProvider";
import {
  inboxMarkAsDoneAction,
  inboxMoveBackAction,
  inboxRefreshAction,
} from "../../../../src/modules/inbox/actions/inboxActions";
import { InboxTreeProvider } from "../../../../src/modules/inbox/InboxTreeProvider";
import { InboxDoneGroupTreeItem } from "../../../../src/modules/inbox/treeItems/InboxDoneGroupTreeItem";
import { createTestContainer } from "../../helper/testContainer";

const me = { id: "me", displayName: "Me" };
const alex = { id: "alex", displayName: "Alex" };
const projectId = "11111111-1111-1111-1111-111111111111";

function createWorkItem(id: number, state: string, changedDate: string) {
  return {
    id,
    rev: 1,
    url: `https://dev.azure.com/org/${projectId}/_apis/wit/workItems/${id}`,
    fields: {
      "System.TeamProject": "It's",
      "System.WorkItemType": "Bug",
      "System.Title": `Work item ${id}`,
      "System.State": state,
      "System.CreatedDate": changedDate,
      "System.ChangedDate": changedDate,
    },
  };
}

async function setup() {
  const container = createTestContainer();
  registerTreeProviderResolver(container);
  const storageService = container.get<MemoryStorageService>(types.StorageService);
  await storageService.addAccount({
    accountId: "account",
    url: "https://dev.azure.com/",
    organization: "org",
    authentication: { type: "personalAccessToken" },
  });

  let workItems = [
    createWorkItem(1, "Active", "2026-01-01T00:00:00Z"),
    createWorkItem(2, "Done", "2026-01-05T00:00:00Z"),
  ];
  let threads: object[] = [];
  const workItemTrackingApi = {
    queryByWiql: vi.fn(async ({ query }: { query: string }) => ({
      workItems: workItems.filter(({ fields }) => !query.includes("NOT") || fields["System.State"] !== "Done"),
    })),
    getWorkItems: vi.fn(async (ids: number[]) => workItems.filter(({ id }) => ids.includes(id))),
    getWorkItemTypeStates: vi.fn(async () => [
      { name: "Active", category: "InProgress" },
      { name: "Done", category: "Completed" },
    ]),
    getUpdates: vi.fn(async () => []),
  };
  const gitApi = {
    getPullRequestsByProject: vi.fn(
      async (): Promise<object[]> => [
        {
          pullRequestId: 7,
          title: "My pull request",
          creationDate: new Date("2026-01-03T00:00:00Z"),
          repository: { id: "repository", project: { id: projectId, name: "Contoso" } },
        },
      ],
    ),
    getThreads: vi.fn(async () => threads),
  };
  const locationsApi = { getConnectionData: vi.fn(async () => ({ authenticatedUser: me })) };
  const accountContainer = container
    .get<AccountContextProvider>(types.AccountContextProvider)
    .getAccountContainer("account");
  accountContainer.rebindSync(types.ApiService).toConstantValue({
    workItemTrackingApi: () => of(workItemTrackingApi),
    gitApi: () => of(gitApi),
    locationsApi: () => of(locationsApi),
  });
  accountContainer.rebindSync(types.WorkItemTypeIconService).toConstantValue({ workItemIconByType: () => NEVER });

  const provider = container.get<InboxTreeProvider>(types.InboxTreeProvider);
  const labels = async (parent?: AbstractTreeItem<any>) =>
    ((await provider.getChildren(parent)) ?? []).map(({ label }) => String(label));
  const find = async (text: string, parent?: AbstractTreeItem<any>) =>
    (await provider.getChildren(parent))!.find(({ label }) => String(label).includes(text))!;
  return {
    container,
    storageService,
    provider,
    labels,
    find,
    workItemTrackingApi,
    gitApi,
    setWorkItems: (value: typeof workItems) => (workItems = value),
    setThreads: (value: object[]) => (threads = value),
  };
}

const workItemLabel = "1: Work item 1 [Bug] Active";

describe("InboxTreeProvider", () => {
  test("shows open work items and pull requests, newest first", async () => {
    const { labels, find, workItemTrackingApi, gitApi } = await setup();
    await vi.waitFor(async () => expect(await labels()).toEqual(["My pull request", workItemLabel]));

    const query = workItemTrackingApi.queryByWiql.mock.lastCall![0].query;
    expect(query).toContain("[System.TeamProject] = 'It''s'");
    expect(query).toContain("[System.State] IN ('Done')");
    expect(gitApi.getPullRequestsByProject).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ creatorId: "me" }),
      undefined,
      undefined,
      101,
    );
    expect((await find("Work item")).data.projectId).toBe(projectId);
    expect((await find("My pull")).description).toMatch(/^Contoso · /);
    expect((await find("My pull")).hasTag("pinnable")).toBe(false);
  });

  test("marks as done, and moves back", async () => {
    const { container, labels, find, provider, storageService } = await setup();
    await vi.waitFor(async () => expect(await labels()).toHaveLength(2));
    await inboxMarkAsDoneAction(container)(await find("My pull"));
    await vi.waitFor(async () => expect(await labels()).toEqual([workItemLabel, "Done"]));
    const doneGroup = (await provider.getChildren())!.at(-1)!;
    expect(doneGroup).toBeInstanceOf(InboxDoneGroupTreeItem);
    expect(doneGroup.description).toBe("1");
    expect(await labels(doneGroup)).toEqual(["My pull request"]);
    expect(storageService.getAccountData("account", "inbox")).toMatchObject({
      markers: { "pullRequest/7": { state: "done", origin: "manual" } },
    });

    await inboxMoveBackAction(container)(await find("My pull", doneGroup));
    await vi.waitFor(async () => expect(await labels()).toEqual(["My pull request", workItemLabel]));
  });

  test("brings entries back after activity by others", async () => {
    const { container, labels, find, setThreads, gitApi } = await setup();
    await vi.waitFor(async () => expect((await find("My pull"))?.data.inbox.activity).toBeDefined());
    await inboxMarkAsDoneAction(container)(await find("My pull"));
    await vi.waitFor(async () => expect(await labels()).toEqual([workItemLabel, "Done"]));

    const comment = (author: object, publishedDate: Date) => ({ comments: [{ author, publishedDate }] });
    setThreads([comment(me, new Date("2026-02-01"))]);
    inboxRefreshAction(container)();
    await vi.waitFor(() => expect(gitApi.getThreads).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await labels()).toEqual([workItemLabel, "Done"]);

    setThreads([comment(alex, new Date("2026-02-02"))]);
    inboxRefreshAction(container)();
    await vi.waitFor(async () => expect(await labels()).toEqual(["My pull request", workItemLabel]));
    expect((await find("My pull")).data.inbox.backSince).toBe(new Date("2026-02-02").getTime());
  });

  test("keeps markers on failure, and removes them if an entry is gone", async () => {
    const { container, labels, find, gitApi, storageService } = await setup();
    await vi.waitFor(async () => expect(await labels()).toHaveLength(2));
    await inboxMarkAsDoneAction(container)(await find("My pull"));
    gitApi.getPullRequestsByProject.mockRejectedValueOnce(new Error("offline"));
    inboxRefreshAction(container)();
    await vi.waitFor(async () => expect(await labels()).toEqual(["org: Error: offline", workItemLabel]));
    expect(storageService.getAccountData("account", "inbox")).toMatchObject({
      markers: { "pullRequest/7": { state: "done" } },
    });

    gitApi.getPullRequestsByProject.mockResolvedValue([]);
    inboxRefreshAction(container)();
    await vi.waitFor(async () => expect(await labels()).toEqual([workItemLabel]));
    expect(storageService.getAccountData("account", "inbox")).toMatchObject({ markers: {} });
  });

  test("tells if there is nothing to do", async () => {
    const { labels, setWorkItems, gitApi } = await setup();
    setWorkItems([]);
    gitApi.getPullRequestsByProject.mockResolvedValue([]);
    await vi.waitFor(async () => expect(await labels()).toEqual(["Nothing needs your attention"]));
  });

  test("shows closed work items if their states cannot be loaded, and work items if pull requests fail", async () => {
    const { labels, workItemTrackingApi, container } = await setup();
    workItemTrackingApi.getWorkItemTypeStates.mockRejectedValue(new Error("no access"));
    container
      .get<AccountContextProvider>(types.AccountContextProvider)
      .getAccountContainer("account")
      .rebindSync(types.ApiService)
      .toConstantValue({
        workItemTrackingApi: () => of(workItemTrackingApi),
        gitApi: () => of(createException(new Error("broken"))),
        locationsApi: () => of(createException(new Error("broken"))),
      });
    await vi.waitFor(async () =>
      expect(await labels()).toEqual(["org: Error: broken", "2: Work item 2 [Bug] Done", workItemLabel]),
    );
  });

  test("shows nothing without accounts", async () => {
    const { labels, storageService } = await setup();
    await storageService.deleteAccount("account");
    expect(await labels()).toEqual([]);
  });

  test("commands ignore other items", async () => {
    const { container, storageService } = await setup();
    await inboxMarkAsDoneAction(container)(undefined);
    await inboxMoveBackAction(container)(undefined);
    expect(storageService.getAccountData("account", "inbox")).toBeUndefined();
  });
});
