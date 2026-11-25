import { WorkItemTreeItem } from "../../workItem/treeItems/WorkItemTreeItem";
import type { InboxWorkItemItem } from "../items/InboxWorkItemItem";
import { getInboxDescription, getInboxTooltip, inboxActiveTag, inboxDoneTag } from "./inboxPresentation";

export class InboxWorkItemTreeItem<Data extends InboxWorkItemItem = InboxWorkItemItem> extends WorkItemTreeItem<Data> {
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
