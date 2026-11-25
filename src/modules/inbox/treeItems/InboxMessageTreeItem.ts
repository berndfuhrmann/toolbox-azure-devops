import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import type { InboxMessageItem } from "../items/InboxMessageItem";

export class InboxMessageTreeItem<Data extends InboxMessageItem = InboxMessageItem> extends AbstractTreeItem<Data> {
  override updateFrom(data: Data) {
    return [super.updateFrom(data), this.updateLabel(data.message)].includes(true);
  }
}
