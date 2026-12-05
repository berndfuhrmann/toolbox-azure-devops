# Wikis — Increment 1 (read-only browsing)

Status: implemented 2026-12-05 (unit tests pass); not yet tried against a live server. Treat as a prototype; adjust presentation as needed.

## Scope

- Project wikis and code wikis, read-only.
- Dedicated "Wikis" view (the stubbed `WikiTreeProvider` and commented-out view in `model.flexmi`).
- Tree: pinned wikis → account → project → wiki → page hierarchy.
- Click a page: open its markdown in a read-only virtual document (`.md`, so VS Code's markdown preview works).
- "Open in browser" on wikis and pages.
- Works against Azure DevOps Services and on-premise servers that have the Wiki API (TFS 2018+).

Deferred: editing, page create/rename/delete, search, branch picker for code wikis, markdown preview on
click, rendering of Azure DevOps specific markdown (TOC macro, `#123` links, attachments).

## Decisions

| Topic              | Decision                                                                                                                                                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API version        | Rely on `azure-devops-node-api`'s per-resource negotiation. Use only the oldest Wiki endpoints: list wikis, pages (JSON, full recursion), page text. A "Failed to find api location" error is shown as "Wikis are not supported by this server".                                                           |
| Page tree loading  | One request per wiki with `recursionLevel=Full`, `includeContent=false`. Children of a page are derived from the parent's `subPages` without further requests. Refreshing the wiki node reloads the tree.                                                                                                  |
| Page tree endpoint | The node library only exposes `getPageText` (text/plain) and `getPagesBatch` (newer API, flat, no order). The page tree is fetched by `fetchWikiPageTree`, which uses the library's `vsoClient`/`rest` with `Accept: application/json` on the same `pages` resource. Wired into `WikiService` via codegen. |
| Code wiki version  | Use the wiki's first `versions` entry; no branch picker.                                                                                                                                                                                                                                                   |
| Ordering           | Pinned first. The project wiki before code wikis, then by name. Pages in server order (`order`), which is the user-defined order in Azure DevOps.                                                                                                                                                          |
| Wiki node          | Label: wiki name. Description for code wikis: repository id/branch. Icon `wiki` (project) or `wiki-code` (code). Refreshable, pinnable, open in browser (`remoteUrl`).                                                                                                                                     |
| Page node          | Label: last path segment. Collapsible when `subPages` is non-empty. Icon `wiki-page`. Refreshable, open in browser (`remoteUrl`), not pinnable. Command: `openTextFile`.                                                                                                                                   |
| Virtual document   | New `WikiPageTextDocumentContentProviderPart` (authority `wiki.page`). URI path `/<title>.md`; query: accountId, projectId, wikiId, path, versionDescriptor (JSON). Content: raw markdown from `getPageText(..., includeContent=true)`.                                                                    |

## Code generation changes

- `meta-model.emf`: `ServiceMethod` gets optional `implementationImport` and `implementationImportName`. When set, the
  `implementation` expression is used verbatim (the api client is available as `wikiApi` etc.) and an import is emitted.
- `model.flexmi`:
  - `Wiki` service: `wikis(project)` → `getAllWikis(project)`; `pageTree(project, wikiIdentifier, versionDescriptor)` → `fetchWikiPageTree(wikiApi, ...)`.
  - Tree part providers: `WikiTreePartProvider` (pinnable), `WikiPageTreePartProvider`, `PinnedWikiTreePartProvider`,
    `WikiRootCombiningTreePartProvider`, `WikiRootDeduplicatingTreePartProvider` (`dedupePinnedWikis`).
  - Tree items: `WikiTreeItem` (inWeb, refreshable, pinnable), `WikiPageTreeItem` (inWeb, refreshable).
  - `WikiTreeProvider` rules and the `Wiki` view (uncommented).
- `treeProviderResolvers.egl`: import for `dedupePinnedWikis`.

## Gaps in `azure-devops-node-api` (Wiki client)

The node client is generated from the REST specs and skips operations whose shape its generator does not model. For the
Wiki area this removes more than usual; the REST API itself has all of them.

| REST operation                      | In node client?                                | Why missing                                       |
| ----------------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| Pages - Get (JSON metadata, tree)   | No, only `getPageText` / `getPageZip` variants | Content-negotiated endpoint; JSON variant skipped |
| Pages - Create Or Update            | No                                             | Needs `If-Match` request header, returns ETag     |
| Pages - Delete                      | No                                             | Returns ETag                                      |
| Attachments - Create                | No (`getAttachmentContent` exists)             | Needs base64 body and returns ETag                |
| Pages Batch, Page Stats, Wikis CRUD | Yes                                            |                                                   |

Workaround used here: `fetchWikiPageTree` calls the client's own `vsoClient.getVersioningData` (URL + API version
negotiation) and `rest.get` with an explicit `Accept: application/json`, and is wired into `WikiService` through the
`implementationImport` attribute of `ServiceMethod`. The editing increment will need the same approach for create, update
and delete, including reading and sending the ETag.

## Module layout (`src/modules/wiki`)

```
WikiTreeProvider.ts                         sorting (pinned, wikis by name, pages by order)
fetchWikiPageTree.ts                        JSON page tree via vsoClient + rest
dedupePinnedWikis.ts
WikiPageTextDocumentContentProviderPart.ts  registered in src/container.ts
items/WikiItem.ts                           WikiContext, createWikiItem, openInWebGetUrl, getWikiItemKey
items/WikiPageItem.ts                       createWikiPageItem, openInWebGetUrl, pageTitle
treeItems/WikiTreeItem.ts
treeItems/WikiPageTreeItem.ts
treePartProviders/WikiTreePartProvider.ts
treePartProviders/WikiPageTreePartProvider.ts
treePartProviders/PinnedWikiTreePartProvider.ts
```

Icons added to `scripts/prepare-icons.mjs`: `wiki-code` (tabler `book-2`), `wiki-page` (tabler `file-text`).

## Tests (`test/unit/modules/wiki`)

- `items/WikiItem.test.ts`, `items/WikiPageItem.test.ts`: creation, equality, keys, web URLs, titles.
- `fetchWikiPageTree.test.ts`: builds the request from `vsoClient`, sends JSON accept header, errors on empty result.
- `treePartProviders/WikiPageTreePartProvider.test.ts`: children derived from a page item without API calls, in server order.
- `treePartProviders/WikiTreePartProvider.test.ts`: unsupported-server error mapping.
- `dedupePinnedWikis.test.ts`.
- `WikiPageTextDocumentContentProviderPart.test.ts`: URI round trip, ignores foreign URIs.

## Docs

- `CHANGELOG.md` Unreleased: "Wikis" section.
- `docs/ai/FEATURES.md`: Wiki section.
- `docs/unfinished/plans/wiki.md` stays as the long-term wish list.
