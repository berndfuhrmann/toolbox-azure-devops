import { TreeItemCollapsibleState } from "vscode";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import type { InboxDoneGroupItem } from "../items/InboxDoneGroupItem";

export class InboxDoneGroupTreeItem<
  Data extends InboxDoneGroupItem = InboxDoneGroupItem,
> extends AbstractTreeItem<Data> {
  constructor() {
    super();
    this.collapsibleState = TreeItemCollapsibleState.Collapsed;
    this.label = "Done";
    this.setIcon("done");
  }

  override updateFrom(data: Data) {
    return [super.updateFrom(data), this.updateDescription(`${data.count}`)].includes(true);
  }
}
