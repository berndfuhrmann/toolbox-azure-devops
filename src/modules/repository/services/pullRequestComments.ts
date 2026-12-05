import {
  Comment,
  CommentThreadStatus,
  CommentType,
  GitPullRequestCommentThread,
} from "azure-devops-node-api/interfaces/GitInterfaces";
import { MarkdownString } from "vscode";
import { formatDateTime } from "../../../common/date/dateFormat";

export const commentThreadStatuses: readonly { status: CommentThreadStatus; label: string }[] = [
  { status: CommentThreadStatus.Active, label: "Active" },
  { status: CommentThreadStatus.Pending, label: "Pending" },
  { status: CommentThreadStatus.Fixed, label: "Fixed" },
  { status: CommentThreadStatus.WontFix, label: "Won't Fix" },
  { status: CommentThreadStatus.Closed, label: "Closed" },
  { status: CommentThreadStatus.ByDesign, label: "By Design" },
];

const resolvedStatuses: readonly (CommentThreadStatus | undefined)[] = [
  CommentThreadStatus.Fixed,
  CommentThreadStatus.WontFix,
  CommentThreadStatus.Closed,
  CommentThreadStatus.ByDesign,
];

export function isResolved(thread: GitPullRequestCommentThread) {
  return resolvedStatuses.includes(thread.status);
}

/**
 * @returns the first comment and its replies, or undefined if the thread should not be displayed, because it was
 * created by the system or deleted
 */
export function getThreadComments(
  thread: GitPullRequestCommentThread,
): { firstComment: Comment; replies: Comment[] } | undefined {
  if (thread.isDeleted || thread.properties?.CodeReviewThreadType !== undefined) {
    return undefined;
  }
  const [firstComment, ...others] = [...(thread.comments ?? [])].sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  if (!firstComment || firstComment.commentType === CommentType.System) {
    return undefined;
  }
  const replies = others.filter((comment) => !comment.isDeleted && comment.commentType !== CommentType.System);
  if (firstComment.isDeleted && replies.length === 0) {
    return undefined;
  }
  return { firstComment, replies };
}

export function getCommentTime(comment: Comment) {
  return comment.publishedDate ? new Date(comment.publishedDate).getTime() : 0;
}

export function getCommentLabel(comment: Comment) {
  const author = comment.isDeleted ? "(deleted)" : (comment.author?.displayName ?? "Unknown");
  return comment.publishedDate ? `${author} - ${formatDateTime(comment.publishedDate)}` : author;
}

export function getLikesDescription(comment: Comment) {
  const count = comment.usersLiked?.length ?? 0;
  return !comment.isDeleted && count > 0 ? `👍 ${count}` : undefined;
}

export function getLikesTooltip(comment: Comment) {
  if (comment.isDeleted || !comment.usersLiked?.length) {
    return undefined;
  }
  return `Liked by ${comment.usersLiked.map((user) => user.displayName ?? "Unknown").join(", ")}`;
}

/** Context tags that decide which of the commands for liking a comment is shown */
export function getLikeTags(comment: Comment, userId: string) {
  const liked = comment.usersLiked?.some((user) => user.id?.toLowerCase() === userId.toLowerCase()) ?? false;
  return {
    "gitRepository.pullRequest.likeableComment": !comment.isDeleted && !liked,
    "gitRepository.pullRequest.likedComment": !comment.isDeleted && liked,
  };
}

/** Mentions are stored as `@<id>`; the identity is not part of the comment, so only the fact of a mention can be shown */
const mentionPattern = /@<[0-9a-f-]+>/gi;
/** Images are attachments that require authentication, so the tooltip renderer cannot load them */
const imagePattern = /!\[([^\]]*)\]\([^)]*\)/g;

export function getCommentMarkdown(comment: Comment) {
  if (comment.isDeleted || !comment.content?.trim()) {
    return undefined;
  }
  return comment.content
    .replace(
      imagePattern,
      (_match, alternativeText: string) => `_[image${alternativeText ? `: ${alternativeText}` : ""}]_`,
    )
    .replace(mentionPattern, "**@mention**");
}

/**
 * @param footer plain text lines shown below the comment, e.g. the thread status or the likes
 * @returns the tooltip, or undefined if there is nothing to show
 */
export function getCommentTooltip(comment: Comment, footer: readonly (string | undefined)[]) {
  const content = getCommentMarkdown(comment);
  const footerLines = footer.filter((line): line is string => Boolean(line));
  if (!content && footerLines.length === 0) {
    return undefined;
  }
  const tooltip = new MarkdownString();
  if (content) {
    tooltip.appendMarkdown(content);
  }
  if (content && footerLines.length > 0) {
    tooltip.appendMarkdown("\n\n---\n\n");
  }
  footerLines.forEach((line, index) => {
    if (index > 0) {
      // hard line break, so the lines do not merge into one paragraph
      tooltip.appendMarkdown("  \n");
    }
    tooltip.appendText(line);
  });
  return tooltip;
}

/** Appends `**author** · date`, so it is visible who said what */
function appendCommentHeader(tooltip: MarkdownString, comment: Comment) {
  tooltip.appendMarkdown("**");
  tooltip.appendText(comment.isDeleted ? "(deleted)" : (comment.author?.displayName ?? "Unknown"));
  tooltip.appendMarkdown("**");
  if (comment.publishedDate) {
    tooltip.appendText(` · ${formatDateTime(comment.publishedDate)}`);
  }
}

/**
 * @param location where the thread is anchored, e.g. `/src/main.ts:12`
 * @returns the whole discussion: status and location first, then each comment with its author and date
 */
export function getDiscussionTooltip(
  thread: GitPullRequestCommentThread,
  comments: readonly Comment[],
  location: string | undefined,
) {
  const tooltip = new MarkdownString();
  const header = joinParts(" · ", [
    commentThreadStatuses.find(({ status }) => status === thread.status)?.label,
    location,
  ]);
  if (header) {
    tooltip.appendMarkdown("*");
    tooltip.appendText(header);
    tooltip.appendMarkdown("*");
  }
  comments.forEach((comment, index) => {
    if (index > 0 || header) {
      tooltip.appendMarkdown("\n\n---\n\n");
    }
    appendCommentHeader(tooltip, comment);
    tooltip.appendMarkdown("\n\n");
    tooltip.appendMarkdown(getCommentMarkdown(comment) ?? (comment.isDeleted ? "_(deleted)_" : "_(empty)_"));
    const likes = getLikesTooltip(comment);
    if (likes) {
      tooltip.appendMarkdown("\n\n");
      tooltip.appendText(likes);
    }
  });
  return tooltip;
}

export function joinParts(separator: string, parts: readonly (string | undefined)[]) {
  return parts.filter(Boolean).join(separator) || undefined;
}
