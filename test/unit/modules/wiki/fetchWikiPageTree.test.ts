import { VersionControlRecursionType } from "azure-devops-node-api/interfaces/GitInterfaces";
import type { IWikiApi } from "azure-devops-node-api/WikiApi";
import { fetchWikiPageTree } from "../../../../src/modules/wiki/fetchWikiPageTree";

function createWikiApiMock(
  result: unknown,
  { requestUrl }: { requestUrl?: string } = { requestUrl: "https://server/_apis/wiki/pages" },
) {
  const getVersioningData = vi.fn().mockResolvedValue({ requestUrl, apiVersion: "5.0" });
  const get = vi.fn().mockResolvedValue({ result, statusCode: 200, headers: {} });
  const createAcceptHeader = vi.fn((type: string, apiVersion: string) => `${type};api-version=${apiVersion}`);
  const wikiApi = {
    vsoClient: { getVersioningData },
    rest: { get },
    createAcceptHeader,
  } as unknown as IWikiApi;
  return { wikiApi, getVersioningData, get, createAcceptHeader };
}

test("requests the full page hierarchy as JSON and returns it", async () => {
  const root = { path: "/", subPages: [{ path: "/Home" }] };
  const { wikiApi, getVersioningData, get } = createWikiApiMock(root);
  const versionDescriptor = { version: "main" };

  const result = await fetchWikiPageTree(wikiApi, "project-1", "wiki-1", versionDescriptor);

  expect(result).toBe(root);
  expect(getVersioningData).toHaveBeenCalledWith(
    "7.2-preview.1",
    "wiki",
    "25d3fbc7-fe3d-46cb-b5a5-0b6f79caf27b",
    { project: "project-1", wikiIdentifier: "wiki-1" },
    { path: "/", recursionLevel: VersionControlRecursionType.Full, versionDescriptor, includeContent: false },
  );
  expect(get).toHaveBeenCalledWith("https://server/_apis/wiki/pages", {
    acceptHeader: "application/json;api-version=5.0",
  });
});

test("fails when the server answers without a body", async () => {
  const { wikiApi } = createWikiApiMock(null);
  await expect(fetchWikiPageTree(wikiApi, "project-1", "wiki-1", undefined)).rejects.toThrow(/Empty response/);
});

test("fails when no request url is available", async () => {
  const { wikiApi } = createWikiApiMock({}, { requestUrl: undefined });
  await expect(fetchWikiPageTree(wikiApi, "project-1", "wiki-1", undefined)).rejects.toThrow(/No request URL/);
});
