import { GitRepositoryPullRequestTreeItem } from "../../repository/treeItems/GitRepositoryPullRequestTreeItem";
import type { InboxPullRequestItem } from "../items/InboxPullRequestItem";
import { getInboxDescription, getInboxTooltip, inboxActiveTag, inboxDoneTag } from "./inboxPresentation";

export class InboxPullRequestTreeItem<
  Data extends InboxPullRequestItem = InboxPullRequestItem,
> extends GitRepositoryPullRequestTreeItem<Data> {
  public override updateFrom(data: Data) {
    return [
      super.updateFrom(data),
      this.updateDescription(getInboxDescription(data.inbox)),
      this.updateTooltip(getInboxTooltip(this.tooltip, data.inbox)),
      this.updateTag(inboxActiveTag, !data.inbox.done),
      this.updateTag(inboxDoneTag, data.inbox.done),
    ].includes(true);
  }
}
