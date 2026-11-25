import type { GitPullRequest } from "azure-devops-node-api/interfaces/GitInterfaces";
import { isDeepStrictEqual } from "node:util";
import type { Subject } from "rxjs";
import { buildAccountUrl } from "../../core/account";
import type { AccountContext } from "../../core/items/AccountItem";
import {
  compareGitRepositoryPullRequestItem,
  createGitRepositoryPullRequestItem,
  openInWebGetUrl as openPullRequestInWebGetUrl,
  type GitRepositoryPullRequestItem,
} from "../../repository/items/GitRepositoryPullRequestItem";
import type { InboxEntry } from "../inboxEntry";

export interface InboxPullRequestItem extends GitRepositoryPullRequestItem {
  inbox: InboxEntry;
}

export function openInWebGetUrl(data: InboxPullRequestItem) {
  const url = openPullRequestInWebGetUrl(data);
  if (url) {
    return url;
  }
  // lists of pull requests do not necessarily contain the web URL of the repository
  const path = [data.projectId, "_git", data.gitRepositoryId, "pullrequest", `${data.pullRequestId}`];
  return [buildAccountUrl(data.account), ...path.map(encodeURIComponent)].join("/");
}

export function createInboxPullRequestItem(
  parent: Pick<AccountContext, "account" | "container">,
  pullRequest: GitPullRequest,
  inbox: InboxEntry,
  refreshObservables: Record<string, Subject<number>>,
): InboxPullRequestItem {
  const repository = {
    account: parent.account,
    container: parent.container,
    projectId: pullRequest.repository!.project!.id!,
    gitRepositoryId: pullRequest.repository!.id!,
    refreshObservables,
  };
  return {
    ...createGitRepositoryPullRequestItem(repository, pullRequest, refreshObservables),
    inbox,
    isEqual(other: InboxPullRequestItem) {
      return compareGitRepositoryPullRequestItem(this, other) && isDeepStrictEqual(this.inbox, other.inbox);
    },
  };
}
