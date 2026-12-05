import { inject, injectable, injectFromHierarchy, postConstruct } from "inversify";
import { map } from "rxjs";
import vscode from "vscode";
import { AbstractTreeProvider } from "../../common/AbstractTreeProvider";
import { sortByBoolean, sortByNumber, sortByString, sortByType, sorter } from "../../common/sorting";
import { AbstractTreeItem } from "../../common/treeItems/AbstractTreeItem";
import { ExceptionTreeItem } from "../../common/treeItems/ExceptionTreeItem";
import { MissingTreeItem } from "../../common/treeItems/MissingTreeItem";
import { TreePartProvider } from "../../common/treePartProvider/TreePartProvider";
import { UnwrappingTreePartProvider } from "../../common/treePartProvider/UnwrappingTreePartProvider";
import { WikiTreeProviderResolver } from "../../generated/treeProviderResolvers";
import { types } from "../../generated/types";
import { AccountItem } from "../core/items/AccountItem";
import { ProjectTreeItem } from "../core/treeItems/ProjectTreeItem";
import { isCodeWiki } from "./items/WikiItem";
import { WikiPageTreeItem } from "./treeItems/WikiPageTreeItem";
import { WikiTreeItem } from "./treeItems/WikiTreeItem";

@injectable()
@injectFromHierarchy({
  extendConstructorArguments: false,
  extendProperties: true,
})
export class WikiTreeProvider extends AbstractTreeProvider {
  #resolver: WikiTreeProviderResolver;

  #sorter = sorter(
    sortByBoolean((a: any) => !("pinnedInstance" in a.data)),
    sortByType([
      [ExceptionTreeItem, undefined],
      [MissingTreeItem, undefined],
      [
        WikiTreeItem,
        sorter(
          sortByBoolean((a: any) => !a.data.pinned),
          // the project wiki before wikis published from repositories
          sortByBoolean((a: WikiTreeItem) => isCodeWiki(a.data.wiki)),
          sortByString((a: WikiTreeItem) => a.data.wiki.name ?? ""),
        ),
      ],
      // pages keep the order defined in Azure DevOps
      [WikiPageTreeItem, sortByNumber((a: WikiPageTreeItem) => a.data.page.order ?? Number.MAX_SAFE_INTEGER)],
      [ProjectTreeItem, sortByString((a: ProjectTreeItem) => a.data.project.name!)],
    ]),
  ).bind(this);

  protected sortTreeItems(treeItems: AbstractTreeItem<any>[], _parent: AbstractTreeItem<any> | undefined): void {
    treeItems.sort(this.#sorter);
  }

  constructor(
    @inject(types.WikiTreeProviderResolver)
    resolver: WikiTreeProviderResolver,
  ) {
    super();
    this.#resolver = resolver;
  }

  public override getTreePartProvider(
    element: AbstractTreeItem<any> | undefined,
  ): TreePartProvider<any, any> | undefined {
    return this.#resolver.getTreePartProvider(element);
  }

  @postConstruct()
  private initializeWikiTreeProvider() {
    (
      this.#resolver.accountRootUnwrappingTreePartProvider as UnwrappingTreePartProvider<
        any,
        AccountItem,
        undefined,
        TreePartProvider<any, AccountItem>
      >
    ).unwrapObservable
      .pipe(map((x: { unwrap: boolean }) => x.unwrap))
      .subscribe((unwrap: boolean) => {
        vscode.commands.executeCommand("setContext", "toolbox-azure-devops-by-bf.accounts-unwrapped", unwrap);
      });
  }
}
