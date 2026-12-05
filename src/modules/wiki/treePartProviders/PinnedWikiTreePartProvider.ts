import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { Container, inject, injectable, injectFromHierarchy } from "inversify";
import { Constructor } from "../../../common/constructor";
import { combineLatestX, mapX } from "../../../common/exceptionOperators";
import { createMissingItem, MissingItem, missingSymbol } from "../../../common/items/MissingItem";
import { createPinnedItem, PinnedItem } from "../../../common/items/PinnedItem";
import { PinInfo } from "../../../common/items/PinnedTreeItemMixin";
import { autoRefresh } from "../../../common/operators";
import { SettingsService } from "../../../common/SettingsService";
import { AbstractTreeItem } from "../../../common/treeItems/AbstractTreeItem";
import { PinnedItemTreePartProvider } from "../../../common/treePartProvider/PinnedTreePartProvider";
import { createOrUpdateTreeItem } from "../../../common/treePartProvider/TreePartProvider";
import { WikiService } from "../../../generated/services";
import { types } from "../../../generated/types";
import { createWikiItem, WikiItem } from "../items/WikiItem";
import type { WikiTreeItem } from "../treeItems/WikiTreeItem";

type PinnedWikiData = {
  wikiId: string;
  projectId: string;
};

const pinnedWikiSchema = Type.Object({
  wikiId: Type.String(),
  projectId: Type.String(),
});

@injectable()
@injectFromHierarchy({
  extendConstructorArguments: false,
  extendProperties: true,
})
export class PinnedWikiTreePartProvider extends PinnedItemTreePartProvider<WikiItem & PinnedItem> {
  #wikiTreeItemConstructor: Constructor<WikiTreeItem<WikiItem & PinnedItem>>;
  #settingsService: SettingsService;

  constructor(
    @inject(types.PinnableWikiTreeItem)
    WikiTreeItemConstructor: Constructor<WikiTreeItem<WikiItem & PinnedItem>>,
    @inject(types.SettingsService) SettingsService: SettingsService,
  ) {
    super("wiki");
    this.#wikiTreeItemConstructor = WikiTreeItemConstructor;
    this.#settingsService = SettingsService;
  }

  updateTreeItemImpl(item: WikiItem & PinnedItem, _key: string, oldTreeItem: AbstractTreeItem<any> | undefined) {
    return createOrUpdateTreeItem(oldTreeItem, this.#wikiTreeItemConstructor, item);
  }

  public retrievePinned(container: Container, pinInfo: PinInfo) {
    const { accountContainer, account } = this.getAccountContext(container, pinInfo);
    const refreshObservable = this.createRefreshObservable();
    const wikiService = accountContainer.get<WikiService>(types.WikiService);
    const parsed = this.#parseAndVerify(pinInfo.object);

    return combineLatestX([wikiService.wikis(parsed.projectId, refreshObservable), account]).pipe(
      autoRefresh(refreshObservable, this.#settingsService.autoRefreshInterval()),
      mapX(([wikis, account]) => {
        const wiki = wikis.find((candidate) => candidate.id === parsed.wikiId);
        if (!wiki) {
          return createMissingItem(pinInfo.name, "wiki", pinInfo);
        }
        return createPinnedItem(
          createWikiItem(
            { account, container: accountContainer, projectId: parsed.projectId, refreshObservables: {} },
            wiki,
            { wiki: refreshObservable },
          ),
        );
      }),
    );
  }

  #parseAndVerify(input: string) {
    const parsed = JSON.parse(input);
    return Value.Parse(pinnedWikiSchema, parsed);
  }

  #serialize(data: PinnedWikiData): string {
    return JSON.stringify(data);
  }

  public getPinInfo = (data: WikiItem | MissingItem) =>
    missingSymbol in data
      ? data.pinInfo
      : {
          accountId: data.account.accountId,
          name: data.wiki.name ?? "Unknown Wiki",
          object: this.#serialize({
            wikiId: data.wikiId,
            projectId: data.projectId,
          }),
          type: this.type,
        };
}
