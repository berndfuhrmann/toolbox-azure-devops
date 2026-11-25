import {
  CommentType,
  PullRequestAsyncStatus,
  type GitPullRequestCommentThread,
} from "azure-devops-node-api/interfaces/GitInterfaces";
import type { IdentityRef } from "azure-devops-node-api/interfaces/common/VSSInterfaces";
import type { InboxActivity } from "../inboxEntry";

/** Types of system threads that are relevant, if somebody else caused them */
const relevantThreadTypes: Record<string, string> = {
  VoteUpdate: "Vote",
  ResetAllVotes: "Votes reset",
  ResetMultipleVotes: "Votes reset",
  RefUpdate: "Push",
};

/**
 * Finds the latest comment, vote or push by others.
 * Resolving or reactivating threads is not considered, since the server does not tell who did it.
 */
export function findPullRequestActivity(
  threads: readonly GitPullRequestCommentThread[],
  userId: string,
): InboxActivity | undefined {
  let latest: InboxActivity | undefined;
  const add = (what: string, author: IdentityRef | undefined, date: Date | undefined) => {
    const time = date === undefined ? NaN : new Date(date).getTime();
    if (Number.isNaN(time) || author?.id?.toLowerCase() === userId.toLowerCase() || (latest && time < latest.time)) {
      return;
    }
    latest = { time, description: author?.displayName ? `${what} by ${author.displayName}` : what };
  };
  for (const thread of threads) {
    if (thread.isDeleted) {
      continue;
    }
    const threadType = getProperty(thread, "CodeReviewThreadType");
    if (threadType !== undefined) {
      const what = relevantThreadTypes[threadType];
      if (what) {
        add(what, getActor(thread), thread.publishedDate);
      }
      continue;
    }
    for (const comment of thread.comments ?? []) {
      if (!comment.isDeleted && comment.commentType !== CommentType.System) {
        add("Comment", comment.author, comment.publishedDate);
      }
    }
  }
  return latest;
}

/**
 * @returns undefined, if the server does not know (yet)
 */
export function hasMergeConflict(mergeStatus: PullRequestAsyncStatus | undefined): boolean | undefined {
  switch (mergeStatus) {
    case PullRequestAsyncStatus.Conflicts:
      return true;
    case PullRequestAsyncStatus.Succeeded:
      return false;
    default:
      return undefined;
  }
}

function getProperty(thread: GitPullRequestCommentThread, name: string): string | undefined {
  const value = thread.properties?.[name]?.$value;
  return value === undefined ? undefined : String(value);
}

/**
 * System threads can be authored by a service. Who caused them is then referenced by a property,
 * e.g. CodeReviewVotedByIdentity.
 */
function getActor(thread: GitPullRequestCommentThread): IdentityRef | undefined {
  const names = Object.keys(thread.properties ?? {}).filter((name) => /^CodeReview.*Identity$/.test(name));
  names.sort((a, b) => Number(b.includes("Initiator")) - Number(a.includes("Initiator")));
  for (const name of names) {
    const identity = thread.identities?.[getProperty(thread, name) ?? ""];
    if (identity) {
      return identity;
    }
  }
  return thread.comments?.[0]?.author;
}
