import { VersionControlRecursionType } from "azure-devops-node-api/interfaces/GitInterfaces";
import { inject } from "inversify";
import { decode, stringify } from "querystring";
import { firstValueFrom } from "rxjs";
import { Event, TreeItem, Uri } from "vscode";
import { TextDocumentContentProviderPart } from "../../common/CombinedTextDocumentContentProvider";
import { isException } from "../../common/Exception";
import { mapX } from "../../common/exceptionOperators";
import { extensionUrlScheme } from "../../config";
import { ApiService } from "../../generated/ApiService";
import { types } from "../../generated/types";
import { AccountContextProvider } from "../core/AccountContextProvider";
import { getWikiPageTitle, WikiPageItem } from "./items/WikiPageItem";
import { WikiPageTreeItem } from "./treeItems/WikiPageTreeItem";

export const wikiPageUriAuthority = "wiki.page";

export type WikiPageUriParameters = {
  accountId: string;
  projectId: string;
  wikiId: string;
  path: string;
  versionDescriptor: WikiPageItem["wikiVersion"];
};

/**
 * Builds the URI of the read-only document showing a wiki page. The path ends in `.md`, so that
 * VS Code treats the document as markdown and offers its markdown preview.
 */
export function createWikiPageUri(parameters: WikiPageUriParameters, title: string): Uri {
  return Uri.from({
    scheme: extensionUrlScheme,
    authority: wikiPageUriAuthority,
    path: "/" + encodeURIComponent(title) + ".md",
    query: stringify({
      accountId: parameters.accountId,
      projectId: parameters.projectId,
      wikiId: parameters.wikiId,
      path: parameters.path,
      versionDescriptor: parameters.versionDescriptor === undefined ? "" : JSON.stringify(parameters.versionDescriptor),
    }),
  });
}

export function parseWikiPageUri(uri: Uri): WikiPageUriParameters | undefined {
  if (uri.scheme !== extensionUrlScheme || uri.authority !== wikiPageUriAuthority) {
    return undefined;
  }
  const { accountId, projectId, wikiId, path, versionDescriptor } = decode(uri.query);
  if (
    typeof accountId !== "string" ||
    accountId === "" ||
    typeof projectId !== "string" ||
    projectId === "" ||
    typeof wikiId !== "string" ||
    wikiId === "" ||
    typeof path !== "string" ||
    typeof versionDescriptor !== "string"
  ) {
    return undefined;
  }
  try {
    return {
      accountId,
      projectId,
      wikiId,
      path,
      versionDescriptor: versionDescriptor !== "" ? JSON.parse(versionDescriptor) : undefined,
    };
  } catch {
    return undefined;
  }
}

export class WikiPageTextDocumentContentProviderPart extends TextDocumentContentProviderPart {
  #accountContextProvider: AccountContextProvider;
  constructor(
    @inject(types.AccountContextProvider)
    accountContextProvider: AccountContextProvider,
  ) {
    super();
    this.#accountContextProvider = accountContextProvider;
  }

  onDidChange?: Event<Uri> | undefined;

  handles(uri: Uri): boolean {
    return parseWikiPageUri(uri) !== undefined;
  }

  async handleItem(treeItem: TreeItem) {
    if (treeItem instanceof WikiPageTreeItem) {
      const data: WikiPageItem = treeItem.data;
      if (data.page.path === undefined) {
        return undefined;
      }
      return [
        createWikiPageUri(
          {
            accountId: data.account.accountId,
            projectId: data.projectId,
            wikiId: data.wikiId,
            path: data.page.path,
            versionDescriptor: data.wikiVersion,
          },
          getWikiPageTitle(data.page),
        ),
      ];
    }
    return undefined;
  }

  async provideTextDocumentContent(uri: Uri): Promise<string> {
    const dummyContent = "";
    const parameters = parseWikiPageUri(uri);
    if (parameters === undefined) {
      return dummyContent;
    }
    const accountContainer = this.#accountContextProvider.getAccountContainer(parameters.accountId);
    if (accountContainer === undefined) {
      return dummyContent;
    }
    const apiService = accountContainer.get<ApiService>(types.ApiService);
    const contentStream = await firstValueFrom(
      apiService
        .wikiApi()
        .pipe(
          mapX((wikiApi) =>
            wikiApi.getPageText(
              parameters.projectId,
              parameters.wikiId,
              parameters.path,
              VersionControlRecursionType.None,
              parameters.versionDescriptor,
              true,
            ),
          ),
        ),
    );
    if (isException(contentStream)) {
      // FIXME: Show error message
      return dummyContent;
    }
    return this.streamToString(contentStream);
  }
}
