import { inject, injectable, injectFromHierarchy, postConstruct } from "inversify";
import { map } from "rxjs";
import vscode from "vscode";
import { AbstractTreeProvider } from "../../common/AbstractTreeProvider";
import { AbstractTreeItem } from "../../common/treeItems/AbstractTreeItem";
import { TreePartProvider } from "../../common/treePartProvider/TreePartProvider";
import { UnwrappingTreePartProvider } from "../../common/treePartProvider/UnwrappingTreePartProvider";
import { types } from "../../generated/types";
import { AccountItem } from "../core/items/AccountItem";
import { AccountTreeItem } from "../core/treeItems/AccountTreeItem";
import { ProjectTreeItem } from "../core/treeItems/ProjectTreeItem";
import { GitRepositoryTreeItem } from "./treeItems/GitRepositoryTreeItem";
import { RepositoryTreeProviderResolver } from "../../generated/treeProviderResolvers";
import { compareRepositoryTreeItems } from "./compareRepositoryTreeItems";

@injectable()
@injectFromHierarchy({
  extendConstructorArguments: false,
  extendProperties: true,
})
export class RepositoryTreeProvider extends AbstractTreeProvider {
  #resolver: RepositoryTreeProviderResolver;

  constructor(
    @inject(types.RepositoryTreeProviderResolver)
    resolver: RepositoryTreeProviderResolver,
  ) {
    super();
    this.#resolver = resolver;
  }

  protected sortTreeItems(treeItems: AbstractTreeItem<any>[], _parent: AbstractTreeItem<any> | undefined): void {
    treeItems.sort(compareRepositoryTreeItems);
  }

  protected override getTreePartProvider(
    element: AbstractTreeItem<any> | undefined,
  ): TreePartProvider<any, any> | undefined {
    return this.#resolver.getTreePartProvider(element);
  }

  @postConstruct()
  private initializeRepositoryTreeProvider() {
    (
      this.#resolver.accountRootUnwrappingTreePartProvider as UnwrappingTreePartProvider<
        any,
        AccountItem,
        undefined,
        TreePartProvider<any, AccountItem>
      >
    ).unwrapObservable
      .pipe(map((x) => x.unwrap))
      .subscribe((unwrap) => {
        vscode.commands.executeCommand("setContext", "toolbox-azure-devops-by-bf.accounts-unwrapped", unwrap);
      });
  }

  /**
   * Find and reveal a repository by its ID
   */
  async findAndRevealRepository(repositoryId: string, accountId: string, projectId: string): Promise<boolean> {
    const accountItem = await this.#findAccountItem(accountId);
    if (!accountItem) {
      return false;
    }

    const projectItem = await this.#findProjectItem(accountItem, projectId);
    if (!projectItem) {
      return false;
    }

    const repositoryItem = await this.#findRepositoryItem(projectItem, repositoryId);
    if (!repositoryItem) {
      return false;
    }

    await this.reveal(repositoryItem, {
      select: true,
      focus: true,
      expand: true,
    });
    return true;
  }

  async #findAccountItem(accountId: string): Promise<AccountTreeItem | undefined> {
    const children = await this.getChildren();
    return children?.find(
      (child): child is AccountTreeItem =>
        child instanceof AccountTreeItem && child.data.account.accountId === accountId,
    );
  }

  async #findProjectItem(accountItem: AccountTreeItem, projectId: string): Promise<ProjectTreeItem | undefined> {
    const children = await this.getChildren(accountItem);
    return children?.find(
      (child): child is ProjectTreeItem => child instanceof ProjectTreeItem && child.data.projectId === projectId,
    );
  }

  async #findRepositoryItem(
    projectItem: ProjectTreeItem,
    repositoryId: string,
  ): Promise<GitRepositoryTreeItem | undefined> {
    const children = await this.getChildren(projectItem);
    return children?.find(
      (child): child is GitRepositoryTreeItem =>
        child instanceof GitRepositoryTreeItem && child.data.gitRepositoryId === repositoryId,
    );
  }
}
