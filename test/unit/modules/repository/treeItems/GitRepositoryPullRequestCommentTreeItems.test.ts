import { CommentThreadStatus } from "azure-devops-node-api/interfaces/GitInterfaces";
import { MarkdownString, TreeItemCollapsibleState } from "vscode";
import { formatDateTime } from "../../../../../src/common/date/dateFormat";
import { getStatus } from "../../../../../src/common/fileDecorator/StatusFileDecorationProvider";
import {
  createGitRepositoryPullRequestCommentItem,
  openInWebGetUrl as openCommentInWebGetUrl,
} from "../../../../../src/modules/repository/items/GitRepositoryPullRequestCommentItem";
import {
  getPullRequestWebUrl,
  openInWebGetUrl,
} from "../../../../../src/modules/repository/items/GitRepositoryPullRequestCommentThreadItem";
import { GitRepositoryPullRequestCommentThreadTreeItem } from "../../../../../src/modules/repository/treeItems/GitRepositoryPullRequestCommentThreadTreeItem";
import { GitRepositoryPullRequestCommentTreeItem } from "../../../../../src/modules/repository/treeItems/GitRepositoryPullRequestCommentTreeItem";
import { getCommentMarkdown } from "../../../../../src/modules/repository/services/pullRequestComments";
import { createCommentThreadItem, createPullRequestItem } from "../createCommentThreadItem";

const publishedDate = new Date("2026-11-25T14:05:00Z");
const firstComment = { id: 1, content: "Looks **good**", author: { displayName: "Alex" }, publishedDate };

function tooltipValue(treeItem: { tooltip?: unknown }) {
  expect(treeItem.tooltip).toBeInstanceOf(MarkdownString);
  return (treeItem.tooltip as MarkdownString).value;
}
const usersLiked = [
  { id: "me", displayName: "Me" },
  { id: "other", displayName: "Sam" },
];

describe("GitRepositoryPullRequestCommentThreadTreeItem", () => {
  test("shows a minimal thread", () => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(createCommentThreadItem({ comments: [firstComment] }));
    expect(treeItem.label).toBe(`Alex - ${formatDateTime(publishedDate)}`);
    expect(treeItem.description).toBeUndefined();
    expect(tooltipValue(treeItem)).toBe(`**Alex** · ${formatDateTime(publishedDate)}\n\nLooks **good**`);
    expect(treeItem.collapsibleState).toBe(TreeItemCollapsibleState.None);
    expect(treeItem.hasTag("gitRepository.pullRequest.likeableComment")).toBe(true);
    expect(treeItem.hasTag("inWeb")).toBe(false);
  });

  test("marks an empty comment in the tooltip", () => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(createCommentThreadItem({ comments: [{ ...firstComment, content: " " }] }));
    expect(tooltipValue(treeItem)).toBe(`**Alex** · ${formatDateTime(publishedDate)}\n\n_(empty)_`);
  });

  test("shows the whole discussion in the tooltip", () => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(
      createCommentThreadItem({
        status: CommentThreadStatus.Active,
        threadContext: { filePath: "/src/main.ts", leftFileStart: { line: 3 } },
        comments: [
          { id: 1, content: "secret", isDeleted: true },
          { ...firstComment, id: 2 },
          { id: 3, content: "Agreed", author: { displayName: "Sam" }, publishedDate, usersLiked },
        ],
      }),
    );
    const date = formatDateTime(publishedDate);
    expect(tooltipValue(treeItem)).toBe(
      [
        "*Active · /src/main.ts:3*",
        "**(deleted)**\n\n_(deleted)_",
        `**Alex** · ${date}\n\nLooks **good**`,
        `**Sam** · ${date}\n\nAgreed\n\nLiked by Me, Sam`,
      ].join("\n\n---\n\n"),
    );
  });

  test("shows the details below the comment", () => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(
      createCommentThreadItem({
        status: CommentThreadStatus.WontFix,
        threadContext: { filePath: "/src/main.ts", rightFileStart: { line: 12 } },
        comments: [{ ...firstComment, usersLiked }, { id: 2 }],
      }),
    );
    expect(treeItem.description).toBe("main.ts:12 · 1 reply · 👍 2");
    expect(tooltipValue(treeItem)).toBe(
      `*Won't Fix · /src/main.ts:12*\n\n---\n\n**Alex** · ${formatDateTime(publishedDate)}\n\nLooks **good**\n\nLiked by Me, Sam\n\n---\n\n**Unknown**\n\n_(empty)_`,
    );
    expect(treeItem.collapsibleState).toBe(TreeItemCollapsibleState.Collapsed);
    expect(treeItem.hasTag("gitRepository.pullRequest.likedComment")).toBe(true);
  });

  test("updates tags and collapsible state", () => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(createCommentThreadItem({ comments: [{ ...firstComment, usersLiked }, { id: 2 }, { id: 3 }] }));
    expect(treeItem.description).toBe("2 replies · 👍 2");
    expect(treeItem.updateFrom(createCommentThreadItem({ comments: [firstComment] }))).toBe(true);
    expect(treeItem.collapsibleState).toBe(TreeItemCollapsibleState.None);
    expect(treeItem.hasTag("gitRepository.pullRequest.likedComment")).toBe(false);
    expect(treeItem.hasTag("gitRepository.pullRequest.likeableComment")).toBe(true);
  });

  test.each([
    [undefined, ""],
    [CommentThreadStatus.Active, ""],
    [CommentThreadStatus.Pending, "⏳"],
    [CommentThreadStatus.Fixed, "✅"],
    [CommentThreadStatus.Closed, "✅"],
    [CommentThreadStatus.WontFix, "🚫"],
    [CommentThreadStatus.ByDesign, "🚫"],
  ])("badge of status %s: %s", (status, badge) => {
    const treeItem = new GitRepositoryPullRequestCommentThreadTreeItem();
    treeItem.updateFrom(createCommentThreadItem({ status, comments: [firstComment] }));
    expect(treeItem[getStatus]()).toBe(badge);
  });
});

test("GitRepositoryPullRequestCommentTreeItem", () => {
  const treeItem = new GitRepositoryPullRequestCommentTreeItem();
  const thread = createCommentThreadItem({ comments: [firstComment] });
  const item = createGitRepositoryPullRequestCommentItem(thread, { ...firstComment, usersLiked });
  treeItem.updateFrom(item);
  expect(treeItem.label).toBe(`Alex - ${formatDateTime(publishedDate)}`);
  expect(treeItem.description).toBe("👍 2");
  expect(tooltipValue(treeItem)).toBe("Looks **good**\n\n---\n\nLiked by Me, Sam");
  expect(treeItem.updateFrom(item)).toBe(false);
  expect(treeItem.updateFrom(createGitRepositoryPullRequestCommentItem(thread, firstComment))).toBe(true);
});

describe("getCommentMarkdown", () => {
  test("hides deleted and empty comments", () => {
    expect(getCommentMarkdown({ content: "secret", isDeleted: true })).toBeUndefined();
    expect(getCommentMarkdown({ content: "" })).toBeUndefined();
    expect(getCommentMarkdown({})).toBeUndefined();
  });

  test("keeps Markdown formatting", () => {
    const content = "# Title\n\n- item\n\n```ts\nconst x = 1;\n```";
    expect(getCommentMarkdown({ content })).toBe(content);
  });

  test("replaces images, which cannot be loaded without authentication", () => {
    const url = "https://dev.azure.com/org/_apis/git/repositories/r/pullRequests/7/attachments/shot.png";
    expect(getCommentMarkdown({ content: `See ![shot.png](${url}) and ![](${url})` })).toBe(
      "See _[image: shot.png]_ and _[image]_",
    );
  });

  test("replaces mentions, whose identity is not part of the comment", () => {
    expect(getCommentMarkdown({ content: "Hi @<E5B2D3A9-1B2C-4D5E-8F90-ABCDEF123456>, see @<abc>" })).toBe(
      "Hi **@mention**, see **@mention**",
    );
  });
});

describe("web URLs", () => {
  test("link to the thread, even if the web URL of the repository is unknown", () => {
    const thread = createCommentThreadItem({ comments: [firstComment] });
    const expected = "https://dev.azure.com/org/project-1/_git/repository-1/pullrequest/7?discussionId=5";
    expect(openInWebGetUrl(thread)).toBe(expected);
    expect(openCommentInWebGetUrl(createGitRepositoryPullRequestCommentItem(thread, firstComment))).toBe(expected);
  });

  test("use the web URL of the repository", () => {
    expect(getPullRequestWebUrl(createPullRequestItem(undefined, "https://server/repository"))).toBe(
      "https://server/repository/pullrequest/7",
    );
  });
});
