import { CommentType, PullRequestAsyncStatus } from "azure-devops-node-api/interfaces/GitInterfaces";
import { findPullRequestActivity, hasMergeConflict } from "../../../../src/modules/inbox/sources/pullRequestActivity";
import { findWorkItemActivity } from "../../../../src/modules/inbox/sources/workItemActivity";

const me = { id: "ME", displayName: "Me" };
const alex = { id: "alex", displayName: "Alex" };
const userId = "me";

describe("findWorkItemActivity", () => {
  const update = (rev: number, revisedBy: object, fields: Record<string, unknown>) => ({
    rev,
    revisedBy,
    revisedDate: new Date("9999-01-01"),
    fields: {
      "System.ChangedDate": { newValue: `2026-01-0${rev}T12:00:00Z` },
      ...Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, { newValue: value }])),
    },
  });
  const time = (rev: number) => new Date(`2026-01-0${rev}T12:00:00Z`).getTime();
  const isClosed = (state: string) => state === "Done";
  const find = (...updates: object[]) => findWorkItemActivity(updates as any, userId, isClosed);

  test("finds the latest change by somebody else, ignoring own ones", () => {
    expect(
      find(
        update(1, alex, { "System.Title": "x" }),
        update(2, alex, { "System.History": "hi" }),
        update(3, me, { "System.Title": "y" }),
      ),
    ).toEqual({ time: time(2), description: "Comment by Alex" });
  });

  test("ignores irrelevant fields", () => {
    expect(find(update(2, alex, { "Microsoft.VSTS.Common.StackRank": 1, "System.Tags": "a" }))).toBeUndefined();
  });

  test.each(["System.State", "System.Description", "System.IterationPath", "Microsoft.VSTS.Common.Priority"])(
    "considers %s",
    (field) => {
      expect(find(update(2, alex, { [field]: "x" }))?.time).toBe(time(2));
    },
  );

  test("being assigned counts, regardless of who did it", () => {
    expect(find(update(2, me, { "System.AssignedTo": me }))?.description).toBe("Assigned to you by Me");
  });

  test("reopening counts, regardless of who did it, but closing does not", () => {
    const changeState = (oldValue: string, newValue: string) => ({
      ...update(2, me, {}),
      fields: { ...update(2, me, {}).fields, "System.State": { oldValue, newValue } },
    });
    expect(find(changeState("Done", "Active"))?.description).toBe("Reopened by Me");
    expect(find(changeState("Active", "Done"))).toBeUndefined();
  });

  test("skips updates without a usable date", () => {
    expect(find({ rev: 2, revisedBy: alex, revisedDate: "9999-01-01T00:00:00Z", fields: {} })).toBeUndefined();
  });
});

describe("findPullRequestActivity", () => {
  const date = (day: number) => new Date(Date.UTC(2026, 0, day));
  const comment = (author: object, day: number, other: object = {}) => ({
    comments: [{ author, publishedDate: date(day), commentType: CommentType.Text, ...other }],
  });
  const system = (type: string, day: number, actor: object, property: string) => ({
    publishedDate: date(day),
    properties: { CodeReviewThreadType: { $value: type }, [property]: { $value: "1" } },
    identities: { 1: actor },
    comments: [{ author: { id: "service" }, commentType: CommentType.System }],
  });
  const find = (...threads: object[]) => findPullRequestActivity(threads as any, userId);

  test("finds the latest comment by somebody else", () => {
    expect(find(comment(alex, 2), comment(alex, 1), comment(me, 3))).toEqual({
      time: date(2).getTime(),
      description: "Comment by Alex",
    });
  });

  test("ignores deleted comments and threads", () => {
    expect(find(comment(alex, 1, { isDeleted: true }), { ...comment(alex, 1), isDeleted: true })).toBeUndefined();
  });

  test("considers votes and pushes by others, but not own ones", () => {
    expect(find(system("VoteUpdate", 1, alex, "CodeReviewVotedByIdentity"))?.description).toBe("Vote by Alex");
    expect(find(system("RefUpdate", 1, alex, "CodeReviewRefUpdatedByIdentity"))?.description).toBe("Push by Alex");
    expect(find(system("RefUpdate", 1, me, "CodeReviewRefUpdatedByIdentity"))).toBeUndefined();
  });

  test("ignores other system threads", () => {
    expect(find(system("ReviewersUpdate", 1, alex, "CodeReviewReviewersUpdatedByIdentity"))).toBeUndefined();
  });
});

test.each([
  [PullRequestAsyncStatus.Conflicts, true],
  [PullRequestAsyncStatus.Succeeded, false],
  [PullRequestAsyncStatus.Queued, undefined],
  [undefined, undefined],
])("hasMergeConflict of %s is %s", (status, expected) => {
  expect(hasMergeConflict(status)).toBe(expected);
});
