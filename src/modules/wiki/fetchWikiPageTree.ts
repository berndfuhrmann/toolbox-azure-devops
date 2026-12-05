import type { ClientApiBase } from "azure-devops-node-api/ClientApiBases";
import { GitVersionDescriptor, VersionControlRecursionType } from "azure-devops-node-api/interfaces/GitInterfaces";
import type { WikiPage } from "azure-devops-node-api/interfaces/WikiInterfaces";
import type { IWikiApi } from "azure-devops-node-api/WikiApi";

/** Resource location of `{project}/_apis/wiki/wikis/{wikiIdentifier}/pages`, as used by `WikiApi.getPageText`. */
const wikiPagesLocationId = "25d3fbc7-fe3d-46cb-b5a5-0b6f79caf27b";
const wikiPagesApiVersion = "7.2-preview.1";

/**
 * Loads the page hierarchy of a wiki in one request.
 *
 * `azure-devops-node-api` only offers `getPageText` (text/plain, page content) and `getPagesBatch`
 * (newer API, flat list without ordering) for wiki pages. The pages resource also answers with JSON
 * metadata including `subPages` when asked with `Accept: application/json`, so this function sends
 * that request through the client's own `vsoClient` (API version negotiation) and `rest` client.
 */
export async function fetchWikiPageTree(
  wikiApi: IWikiApi,
  project: string,
  wikiIdentifier: string,
  versionDescriptor: GitVersionDescriptor | undefined,
): Promise<WikiPage> {
  const client = wikiApi as unknown as ClientApiBase;
  const versioningData = await client.vsoClient.getVersioningData(
    wikiPagesApiVersion,
    "wiki",
    wikiPagesLocationId,
    { project, wikiIdentifier },
    {
      path: "/",
      recursionLevel: VersionControlRecursionType.Full,
      versionDescriptor,
      includeContent: false,
    },
  );
  if (versioningData.requestUrl === undefined) {
    throw new Error(`No request URL for the pages of wiki ${wikiIdentifier}`);
  }
  const response = await client.rest.get<WikiPage>(versioningData.requestUrl, {
    acceptHeader: client.createAcceptHeader("application/json", versioningData.apiVersion),
  });
  if (response.result === null || response.result === undefined) {
    throw new Error(`Empty response when loading the pages of wiki ${wikiIdentifier}`);
  }
  return response.result;
}
