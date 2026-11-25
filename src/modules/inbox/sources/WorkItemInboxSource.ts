import type { TeamContext } from "azure-devops-node-api/interfaces/CoreInterfaces";
import {
  WorkItemErrorPolicy,
  WorkItemExpand,
  type WorkItem,
  type WorkItemUpdate,
} from "azure-devops-node-api/interfaces/WorkItemTrackingInterfaces";
import type { IWorkItemTrackingApi } from "azure-devops-node-api/WorkItemTrackingApi";
import { defer, from, Observable, switchMap } from "rxjs";
import { getState, getWorkItemType } from "../../workItemTracking/fields";
import { inboxKeyPrefix, type InboxActivity, type InboxCandidate } from "../inboxEntry";
import { createInboxWorkItemItem } from "../items/InboxWorkItemItem";
import { getApi } from "../services/getApi";
import type { InboxSource, InboxSourceContext, InboxSourceResult } from "./InboxSource";
import { loadActivities } from "./loadActivities";
import { findWorkItemActivity } from "./workItemActivity";

export const inboxWorkItemLimit = 200;
const updatesPageSize = 200;
const closedCategories = ["Completed", "Removed"];

interface WorkItemTypeStates {
  project: string;
  type: string;
  closedStates: Set<string>;
}

/**
 * Open work items assigned to the user
 */
export class WorkItemInboxSource implements InboxSource {
  readonly type = "workItem";
  readonly label = "Work Items";
  #context: InboxSourceContext;
  #activities = new Map<string, { revision: number; activity: InboxActivity }>();
  /** The closed states of all types of work items seen so far */
  #states = new Map<string, WorkItemTypeStates>();

  constructor(context: InboxSourceContext) {
    this.#context = context;
  }

  load(): Observable<InboxSourceResult> {
    return defer(() => from(this.#loadWorkItems())).pipe(
      switchMap(({ api, userId, workItems, truncated }) => {
        const outdated = workItems.filter(
          (workItem) => this.#activities.get(this.#key(workItem))?.revision !== workItem.rev,
        );
        return loadActivities(
          // without the user ID, own changes and those of others cannot be told apart
          userId === undefined ? [] : outdated,
          this.#context.limiter,
          (workItem) => this.#loadActivity(api, userId!, workItem),
          (workItem, activity) => this.#activities.set(this.#key(workItem), { revision: workItem.rev!, activity }),
          () => ({ candidates: workItems.map((workItem) => this.#createCandidate(workItem)), truncated }),
        );
      }),
    );
  }

  async #loadWorkItems() {
    const api = await getApi(this.#context.apiService.workItemTrackingApi());
    const [userId, result] = await Promise.all([
      this.#context.userId().catch(() => undefined),
      this.#loadOpenWorkItems(api),
    ]);
    return { api, userId, ...result };
  }

  /**
   * WIQL cannot filter by state category. So if there are closed work items in the result, the closed states of their
   * types are determined and excluded by another query. Once the states are known, a single query is enough.
   */
  async #loadOpenWorkItems(api: IWorkItemTrackingApi) {
    for (;;) {
      const queryResult = await api.queryByWiql(
        { query: this.#buildQuery() },
        // without a team context, the whole organization is searched
        undefined as unknown as TeamContext,
        undefined,
        inboxWorkItemLimit + 1,
      );
      if (!queryResult?.workItems) {
        throw new Error("Could not load work items");
      }
      const ids = queryResult.workItems.map((reference) => reference.id!);
      const workItems = await this.#loadDetails(api, ids.slice(0, inboxWorkItemLimit));
      const statesLearned = await this.#learnStates(api, workItems);
      const openWorkItems = workItems.filter((workItem) => !this.#isClosed(workItem));
      if (openWorkItems.length === workItems.length || !statesLearned) {
        return { workItems: openWorkItems, truncated: ids.length > inboxWorkItemLimit };
      }
    }
  }

  #buildQuery() {
    const exclusions = [...this.#states.values()]
      .filter(({ closedStates }) => closedStates.size > 0)
      .map(
        ({ project, type, closedStates }) =>
          `AND NOT ([System.TeamProject] = ${quote(project)} AND [System.WorkItemType] = ${quote(type)} ` +
          `AND [System.State] IN (${[...closedStates].map(quote).join(", ")}))`,
      );
    return [
      "SELECT [System.Id] FROM WorkItems WHERE [System.AssignedTo] = @me",
      ...exclusions,
      "ORDER BY [System.ChangedDate] DESC",
    ].join(" ");
  }

  async #loadDetails(api: IWorkItemTrackingApi, ids: number[]): Promise<WorkItem[]> {
    if (ids.length === 0) {
      return [];
    }
    const workItems = await api.getWorkItems(ids, undefined, undefined, WorkItemExpand.All, WorkItemErrorPolicy.Omit);
    if (!workItems) {
      throw new Error("Could not load work items");
    }
    // omitted work items are null
    return workItems.filter((workItem) => Boolean(workItem));
  }

  /**
   * @returns true if there are states that were not known before
   */
  async #learnStates(api: IWorkItemTrackingApi, workItems: readonly WorkItem[]) {
    const unknown = new Map<string, { project: string; type: string }>();
    for (const workItem of workItems) {
      const key = getStatesKey(workItem);
      if (!this.#states.has(key)) {
        unknown.set(key, { project: getProjectName(workItem), type: getWorkItemType(workItem) });
      }
    }
    let learned = false;
    await Promise.all(
      [...unknown].map(async ([key, { project, type }]) => {
        try {
          const states = await api.getWorkItemTypeStates(project, type);
          const closedStates = states
            .filter((state) => closedCategories.includes(state.category ?? ""))
            .map((state) => state.name!);
          this.#states.set(key, { project, type, closedStates: new Set(closedStates) });
          learned = true;
        } catch (error) {
          // better show closed work items than hide open ones
          console.warn(`Could not load states of ${type} in ${project}`, error);
        }
      }),
    );
    return learned;
  }

  async #loadActivity(api: IWorkItemTrackingApi, userId: string, workItem: WorkItem): Promise<InboxActivity> {
    const updates: WorkItemUpdate[] = [];
    for (;;) {
      const page = await api.getUpdates(workItem.id!, updatesPageSize, updates.length);
      if (!page) {
        throw new Error("Could not load the history of a work item");
      }
      updates.push(...page);
      if (page.length < updatesPageSize) {
        break;
      }
    }
    const closedStates = this.#states.get(getStatesKey(workItem))?.closedStates;
    return (
      findWorkItemActivity(updates, userId, (state) => closedStates?.has(state) ?? false) ?? {
        time: getTime(workItem, "System.CreatedDate"),
        description: "Created",
      }
    );
  }

  #createCandidate(workItem: WorkItem): InboxCandidate {
    const key = this.#key(workItem);
    return {
      key,
      reasons: ["Assigned to you"],
      projectName: getProjectName(workItem),
      provisionalTime: getTime(workItem, "System.ChangedDate"),
      activity: this.#activities.get(key)?.activity,
      createItem: (inbox, refreshObservables) =>
        createInboxWorkItemItem(
          {
            account: this.#context.account,
            container: this.#context.container,
            projectId: getProjectId(workItem),
            refreshObservables,
          },
          workItem,
          inbox,
        ),
    };
  }

  #isClosed(workItem: WorkItem) {
    return this.#states.get(getStatesKey(workItem))?.closedStates.has(getState(workItem)) ?? false;
  }

  #key(workItem: WorkItem) {
    return `${inboxKeyPrefix(this.type)}${workItem.id}`;
  }
}

function quote(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

function getStatesKey(workItem: WorkItem) {
  return `${getProjectName(workItem)}/${getWorkItemType(workItem)}`;
}

function getProjectName(workItem: WorkItem): string {
  return workItem.fields?.["System.TeamProject"] ?? "";
}

/** The ID of the project is only part of the URL. Fall back to the name, which is accepted by the API as well. */
function getProjectId(workItem: WorkItem) {
  const match = /\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/_apis\//i.exec(workItem.url ?? "");
  return match?.[1] ?? getProjectName(workItem);
}

function getTime(workItem: WorkItem, field: string) {
  const value = workItem.fields?.[field];
  return value === undefined ? 0 : new Date(value).getTime();
}
