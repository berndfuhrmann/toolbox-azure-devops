import { MarkdownString, TreeItemCollapsibleState } from "vscode";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import { isCodeWiki, WikiItem } from "../items/WikiItem";

export class WikiTreeItem<Data extends WikiItem = WikiItem> extends AbstractTreeItem<Data> {
  public constructor() {
    super();
    this.collapsibleState = TreeItemCollapsibleState.Collapsed;
    this.addContextTag("wiki.wiki");
    this.addContextTag("inWeb");
  }

  public override updateFrom(data: Data) {
    const codeWiki = isCodeWiki(data.wiki);
    const tooltip = new MarkdownString();
    tooltip.appendMarkdown(`**${codeWiki ? "Code wiki" : "Project wiki"}**`);
    if (codeWiki) {
      if (data.wiki.repositoryId) {
        tooltip.appendMarkdown("  \nRepository: ");
        tooltip.appendText(data.wiki.repositoryId);
      }
      if (data.wiki.mappedPath) {
        tooltip.appendMarkdown("  \nFolder: ");
        tooltip.appendText(data.wiki.mappedPath);
      }
      if (data.wikiVersion?.version) {
        tooltip.appendMarkdown("  \nBranch: ");
        tooltip.appendText(data.wikiVersion.version);
      }
    }
    return [
      super.updateFrom(data),
      this.updateLabel(data.wiki.name ?? "Unknown"),
      this.updateDescription(codeWiki ? (data.wikiVersion?.version ?? "code wiki") : undefined),
      this.updateIcon(codeWiki ? "wiki-code" : "wiki"),
      this.updateTooltip(tooltip),
    ].includes(true);
  }
}
