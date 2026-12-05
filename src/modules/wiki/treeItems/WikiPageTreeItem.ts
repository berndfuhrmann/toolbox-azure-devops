import { MarkdownString, TreeItemCollapsibleState } from "vscode";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import { extensionName } from "../../../config";
import { getWikiPageTitle, hasSubPages, WikiPageItem } from "../items/WikiPageItem";

export class WikiPageTreeItem<Data extends WikiPageItem = WikiPageItem> extends AbstractTreeItem<Data> {
  public constructor() {
    super();
    this.setIcon("wiki-page");
    this.addContextTag("wiki.page");
    this.addContextTag("inWeb");
  }

  public override updateFrom(data: Data) {
    const tooltip = new MarkdownString();
    tooltip.appendText(data.page.path ?? "");
    return [
      super.updateFrom(data),
      this.updateLabel(getWikiPageTitle(data.page)),
      this.updateCollapsibleState(
        hasSubPages(data.page) ? TreeItemCollapsibleState.Collapsed : TreeItemCollapsibleState.None,
      ),
      this.updateTooltip(tooltip),
      this.updateCommand({
        command: extensionName + ".openTextFile",
        title: "Open page",
        arguments: [this],
      }),
    ].includes(true);
  }
}
