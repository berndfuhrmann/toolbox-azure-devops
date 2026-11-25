import { inject, injectable, injectFromHierarchy, postConstruct } from "inversify";
import { map } from "rxjs";
import vscode from "vscode";
import { AbstractTreeProvider } from "../../common/AbstractTreeProvider";
import { AbstractTreeItem } from "../../common/treeItems/AbstractTreeItem";
import { TreePartProvider } from "../../common/treePartProvider/TreePartProvider";
import { UnwrappingTreePartProvider } from "../../common/treePartProvider/UnwrappingTreePartProvider";
import { types } from "../../generated/types";
import { AccountItem } from "../core/items/AccountItem";
import { WorkItemTreeProviderResolver } from "../../generated/treeProviderResolvers";
import { compareWorkItemTreeItems } from "./compareWorkItemTreeItems";

@injectable()
@injectFromHierarchy({
  extendConstructorArguments: false,
  extendProperties: true,
})
export class WorkItemTreeProvider extends AbstractTreeProvider {
  #resolver: WorkItemTreeProviderResolver;

  protected sortTreeItems(treeItems: AbstractTreeItem<any>[], _parent: AbstractTreeItem<any> | undefined): void {
    treeItems.sort(compareWorkItemTreeItems);
  }

  constructor(
    @inject(types.WorkItemTreeProviderResolver)
    resolver: WorkItemTreeProviderResolver,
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
  private initializeWorkItemTreeProvider() {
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
