import { sortByBoolean, sortByDate, sortByNumber, sortByString, sortByType, sorter } from "../../common/sorting";
import { ExceptionTreeItem } from "../../common/treeItems/ExceptionTreeItem";
import { MissingTreeItem } from "../../common/treeItems/MissingTreeItem";
import { ProjectTreeItem } from "../core/treeItems/ProjectTreeItem";
import { GitRepositoryBranchTreeItem } from "./treeItems/GitRepositoryBranchTreeItem";
import { GitRepositoryBranchesTreeItem } from "./treeItems/GitRepositoryBranchesTreeItem";
import { GitRepositoryCommitTreeItem } from "./treeItems/GitRepositoryCommitTreeItem";
import { GitRepositoryCommitsTreeItem } from "./treeItems/GitRepositoryCommitsTreeItem";
import { GitRepositoryItemTreeItem } from "./treeItems/GitRepositoryItemTreeItem";
import { GitRepositoryItemsTreeItem } from "./treeItems/GitRepositoryItemsTreeItem";
import { GitRepositoryPullRequestCommentThreadTreeItem } from "./treeItems/GitRepositoryPullRequestCommentThreadTreeItem";
import { GitRepositoryPullRequestCommentTreeItem } from "./treeItems/GitRepositoryPullRequestCommentTreeItem";
import { GitRepositoryPullRequestReviewerTreeItem } from "./treeItems/GitRepositoryPullRequestReviewerTreeItem";
import { GitRepositoryPullRequestReviewersTreeItem } from "./treeItems/GitRepositoryPullRequestReviewersTreeItem";
import { GitRepositoryPullRequestStatusTreeItem } from "./treeItems/GitRepositoryPullRequestStatusTreeItem";
import { GitRepositoryPullRequestTreeItem } from "./treeItems/GitRepositoryPullRequestTreeItem";
import { GitRepositoryTagsTreeItem } from "./treeItems/GitRepositoryTagsTreeItem";
import { GitRepositoryTreeItem } from "./treeItems/GitRepositoryTreeItem";
import { getCommentTime, isResolved } from "./services/pullRequestComments";
import { WorkItemTreeItem } from "../workItem/treeItems/WorkItemTreeItem";

export const compareRepositoryTreeItems = sorter(
  sortByBoolean((a: any) => !("pinnedInstance" in a.data)),
  sortByType([
    [ExceptionTreeItem, undefined],
    [MissingTreeItem, undefined],
    [
      GitRepositoryItemTreeItem,
      sorter(
        sortByBoolean((a: GitRepositoryItemTreeItem) => Boolean(!a.data.item.isFolder)),
        sortByString((a: GitRepositoryItemTreeItem) => String(a.data.item.path)),
      ),
    ],
    [
      GitRepositoryPullRequestReviewerTreeItem,
      sortByString((a: GitRepositoryPullRequestReviewerTreeItem) => a.data.identityRef.displayName!),
    ],
    [
      GitRepositoryPullRequestStatusTreeItem,
      sortByDate((a: GitRepositoryPullRequestStatusTreeItem) => a.data.status.creationDate!),
    ],
    [GitRepositoryPullRequestReviewersTreeItem, undefined],
    [WorkItemTreeItem, undefined],
    [
      GitRepositoryPullRequestCommentThreadTreeItem,
      sorter(
        sortByBoolean((a: GitRepositoryPullRequestCommentThreadTreeItem) => isResolved(a.data.commentThread)),
        // latest comment first
        sortByNumber(
          (a: GitRepositoryPullRequestCommentThreadTreeItem) =>
            -Math.max(...[a.data.firstComment, ...a.data.replies].map(getCommentTime)),
        ),
      ),
    ],
    [
      GitRepositoryPullRequestCommentTreeItem,
      sortByNumber((a: GitRepositoryPullRequestCommentTreeItem) => getCommentTime(a.data.comment)),
    ],
    [GitRepositoryCommitTreeItem, sortByString((a: GitRepositoryCommitTreeItem) => a.data.commit.comment!)],
    [GitRepositoryBranchTreeItem, sortByString((a: GitRepositoryBranchTreeItem) => a.data.branch.name!)],
    [
      GitRepositoryPullRequestTreeItem,
      sorter(
        sortByBoolean((a: any) => !a.data.pinned),
        sortByNumber((a: GitRepositoryPullRequestTreeItem) => -a.data.pullRequestId),
      ),
    ],
    [
      GitRepositoryTreeItem,
      sorter(
        sortByBoolean((a: any) => !a.data.pinned),
        sortByString((a: GitRepositoryTreeItem) => a.data.gitRepository.name!),
      ),
    ],
    [GitRepositoryItemsTreeItem, undefined],
    [GitRepositoryCommitsTreeItem, undefined],
    [GitRepositoryBranchesTreeItem, undefined],
    [GitRepositoryTagsTreeItem, undefined],
    [ProjectTreeItem, sortByString((a: ProjectTreeItem) => a.data.project.name!)],
  ]),
);
