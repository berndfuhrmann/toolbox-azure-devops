# Change Log

## [Unreleased]

### Inbox

The new **Inbox** view shows what needs your attention, across all organizations and projects, newest activity first. So far, it contains:

- open work items assigned to you
- active pull requests you created

**Mark as Done** moves an entry to the _Done_ group. It comes back when somebody else does something relevant, e.g. adds a comment, or when there is a new merge conflict. This is stored on your machine only and changes nothing in Azure DevOps. **Move Back** undoes it.

### Wikis

A new "Wikis" view lists the project wikis and code wikis of each project with their page hierarchy. Clicking a page opens its markdown read-only, so VS Code's markdown preview can show it. Wikis can be pinned, and wikis and pages can be opened in the browser. Servers without the wiki API show "Wikis are not supported by this server".

### Dates

Dates are easier to read, e.g. `Nov 25, 2026` instead of `11/25/2026`.

### Work Items

Work items have a generic icon until the icon of their type is loaded.

### Pull Requests

Comments are shown below pull requests. You can like them and change their status. Hovering a comment shows its content with formatting.

Status checks are not shown a second time as "unknown" anymore.

### Errors

A failed request is shown as an error in the tree and loaded again with the next refresh. Before, the items stopped updating.

## [0.1.0] - Sign In with a Microsoft Account

### Microsoft Account

Organizations on Azure DevOps Cloud can now sign in with a Microsoft (Entra ID) account.

- The tenant of an organization is detected automatically; if that fails, a tenant ID can be entered.
- A Microsoft token is only ever sent to `dev.azure.com` and `visualstudio.com`.

### Organization Management

- **Update Credentials** replaces "Update Personal Access Token (PAT)". It asks for a new PAT, or signs in to the Microsoft account again.
- **Change Sign-in Method** switches an organization between Microsoft account and PAT.
- **Add Organization** accepts the full URL of an organization, lets you choose the sign-in method and tests the connection before saving.
- Items that failed because of invalid credentials (HTTP 401) offer **Update Credentials**.

### Fixes

- Removing an organization now also removes its pinned items.
- Stored organizations that cannot be read are kept instead of being deleted.
- **Refresh** now works on pinned agent pools, agents, area paths, queries and teams.
- A pinned agent pool is no longer shown twice in the Agents view.
- Projects are no longer shown twice when the organization list changes.

## [0.0.5] - Fixed Bug When Expanding Work Items

This release fixes a bug where expanding a work item before it finished loading would cause some of its children to not appear. The children now show up correctly even if the work item is expanded during loading.

## [0.0.4] - Initial Release

### What This Extension Does

Toolbox for Azure DevOps is a VSCode extension that provides convenient access to Microsoft Azure DevOps from within Visual Studio Code. It enables developers to interact with Azure DevOps services without leaving their IDE.

### Authorization

Authentication to Azure DevOps Cloud, Azure DevOps Server, and TFS is handled via Personal Access Tokens (PAT). When adding an organization, users enter their server address (defaulting to dev.azure.com), organization name, and PAT.

### Tree Views

The extension provides four tree views, each displaying specific items from your Azure DevOps organization:

**Work Items**

- Work items assigned to you and your teams
- Saved queries, area paths, and work item hierarchy
- Work item details including comments, history, and attachments
- Linked items: commits, pull requests, branches, builds, and related work items

**Repositories**

- Repositories with files, commits, branches, and tags
- Pull requests with reviewers, statuses, comments, and linked work items
- Open items directly in the editor or in the web browser

**Pipelines**

- Pipeline folders, pipelines, and runs
- Run artifacts and timeline records
- Create, rename, and delete folders
- Run, cancel, and re-run pipelines
- Rename and delete pipelines

**Agents**

- Agent pools and individual agents
- Jobs running on agents

### Available Actions

All tree items support:

- **Pin/Unpin**: Keep frequently accessed items visible at the top
- **Open in Web**: View items in the Azure DevOps web portal
- **Refresh**: Manually refresh tree data (also supports configurable auto-refresh)

Work item actions:

- Set state, title, effort (story points), and assignee
- Download attachments
- Copy work item ID

Pipeline actions:

- Create, rename, and delete pipeline folders
- Rename and delete pipelines
- Run, cancel, and re-run pipelines

### Configuration

The extension offers these settings:

- **Auto-refresh interval**: Configure how often data is automatically refreshed
- **Unwrap accounts**: Display account items directly when only one account exists
- **Unwrap projects**: Display project items directly when only one project exists per account

### Technical Details

The extension is built with TypeScript and uses:

- **RxJS** for reactive data streams with caching and pagination
- **Inversify** for dependency injection
- **@sinclair/typebox** for runtime type checking
- **Eclipse Epsilon** for model-driven code generation of Azure DevOps API wrappers
- **azure-devops-node-api** for REST API communication
