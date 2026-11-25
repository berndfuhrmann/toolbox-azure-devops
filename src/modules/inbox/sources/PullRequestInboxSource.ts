import type { IGitApi } from "azure-devops-node-api/GitApi";
import { PullRequestStatus, type GitPullRequest } from "azure-devops-node-api/interfaces/GitInterfaces";
import { defer, from, Observable, switchMap } from "rxjs";
import { inboxKeyPrefix, type InboxActivity, type InboxCandidate } from "../inboxEntry";
import { observeConflicts } from "../inboxMarkers";
import { createInboxPullRequestItem } from "../items/InboxPullRequestItem";
import { getApi } from "../services/getApi";
import type { InboxSource, InboxSourceContext, InboxSourceResult } from "./InboxSource";
import { loadActivities } from "./loadActivities";
import { findPullRequestActivity, hasMergeConflict } from "./pullRequestActivity";

export const inboxPullRequestLimit = 100;

/**
 * Active pull requests created by the user
 */
export class PullRequestInboxSource implements InboxSource {
  readonly type = "pullRequest";
  readonly label = "Pull Requests";
  #context: InboxSourceContext;
  #activities = new Map<string, InboxActivity>();

  constructor(context: InboxSourceContext) {
    this.#context = context;
  }

  load(): Observable<InboxSourceResult> {
    return defer(() => from(this.#loadPullRequests())).pipe(
      switchMap(({ gitApi, userId, pullRequests, truncated }) => {
        this.#observeConflicts(pullRequests);
        return loadActivities(
          pullRequests,
          this.#context.limiter,
          (pullRequest) => this.#loadActivity(gitApi, userId, pullRequest),
          (pullRequest, activity) => this.#activities.set(this.#key(pullRequest), activity),
          () => ({ candidates: pullRequests.map((pullRequest) => this.#createCandidate(pullRequest)), truncated }),
        );
      }),
    );
  }

  async #loadPullRequests() {
    const gitApi = await getApi(this.#context.apiService.gitApi());
    const userId = await this.#context.userId();
    const pullRequests: GitPullRequest[] | null = await gitApi.getPullRequestsByProject(
      // without a project, the whole organization is searched
      undefined as unknown as string,
      { creatorId: userId, status: PullRequestStatus.Active },
      undefined,
      undefined,
      inboxPullRequestLimit + 1,
    );
    if (!pullRequests) {
      throw new Error("Could not load pull requests");
    }
    return {
      gitApi,
      userId,
      pullRequests: pullRequests.slice(0, inboxPullRequestLimit),
      truncated: pullRequests.length > inboxPullRequestLimit,
    };
  }

  #observeConflicts(pullRequests: readonly GitPullRequest[]) {
    const conflicts = new Map<string, boolean>();
    for (const pullRequest of pullRequests) {
      const conflict = hasMergeConflict(pullRequest.mergeStatus);
      if (conflict !== undefined) {
        conflicts.set(this.#key(pullRequest), conflict);
      }
    }
    this.#context.updateMarkers((markers) => observeConflicts(markers, conflicts, Date.now()));
  }

  async #loadActivity(gitApi: IGitApi, userId: string, pullRequest: GitPullRequest): Promise<InboxActivity> {
    const threads = await gitApi.getThreads(
      pullRequest.repository!.id!,
      pullRequest.pullRequestId!,
      pullRequest.repository!.project!.id!,
    );
    if (!threads) {
      throw new Error("Could not load comment threads");
    }
    return findPullRequestActivity(threads, userId) ?? { time: getCreationTime(pullRequest), description: "Created" };
  }

  #createCandidate(pullRequest: GitPullRequest): InboxCandidate {
    const key = this.#key(pullRequest);
    return {
      key,
      reasons: ["Created by you"],
      projectName: pullRequest.repository!.project!.name ?? "",
      provisionalTime: getCreationTime(pullRequest),
      activity: this.#activities.get(key),
      createItem: (inbox, refreshObservables) =>
        createInboxPullRequestItem(this.#context, pullRequest, inbox, refreshObservables),
    };
  }

  #key(pullRequest: GitPullRequest) {
    return `${inboxKeyPrefix(this.type)}${pullRequest.pullRequestId}`;
  }
}

function getCreationTime(pullRequest: GitPullRequest) {
  return pullRequest.creationDate ? new Date(pullRequest.creationDate).getTime() : 0;
}
