import type { TreeItemLabel } from "vscode";
import { ExceptionTreeItem } from "../../../common/treeItems/ExceptionTreeItem";
import type { InboxExceptionItem } from "../items/InboxExceptionItem";

export class InboxExceptionTreeItem<
  Data extends InboxExceptionItem = InboxExceptionItem,
> extends ExceptionTreeItem<Data> {
  override updateFrom(data: Data) {
    return [super.updateFrom(data), this.updateDescription(data.sourceLabel)].includes(true);
  }

  protected override updateLabel(label: string | TreeItemLabel | undefined) {
    const text = typeof label === "object" ? label.label : label;
    return super.updateLabel(`${this.data.organization}: ${text}`);
  }
}
