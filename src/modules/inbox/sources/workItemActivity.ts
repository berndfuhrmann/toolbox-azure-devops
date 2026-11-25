import type { WorkItemUpdate } from "azure-devops-node-api/interfaces/WorkItemTrackingInterfaces";
import type { InboxActivity } from "../inboxEntry";

const assignedToField = "System.AssignedTo";
const stateField = "System.State";
const changedDateField = "System.ChangedDate";
const commentField = "System.History";

/** Fields whose changes are relevant, if somebody else changed them */
const relevantFields: Record<string, string> = {
  [stateField]: "State changed",
  [assignedToField]: "Assignee changed",
  "System.Title": "Title changed",
  "System.Description": "Description changed",
  "Microsoft.VSTS.Common.AcceptanceCriteria": "Acceptance criteria changed",
  "Microsoft.VSTS.TCM.ReproSteps": "Repro steps changed",
  "Microsoft.VSTS.Common.Priority": "Priority changed",
  "System.IterationPath": "Iteration changed",
};

/**
 * Finds the latest relevant activity in the history of a work item: changes by others, and - regardless of who did
 * it - assigning it to the user and reopening it.
 * @param isClosedState tells if a state is of category Completed or Removed
 */
export function findWorkItemActivity(
  updates: readonly WorkItemUpdate[],
  userId: string,
  isClosedState: (state: string) => boolean,
): InboxActivity | undefined {
  let latest: InboxActivity | undefined;
  for (const update of updates) {
    const changedDate = update.fields?.[changedDateField]?.newValue ?? update.revisedDate;
    const time = changedDate === undefined ? NaN : new Date(changedDate).getTime();
    // the revised date of the latest revision is in the year 9999
    if (Number.isNaN(time) || new Date(time).getUTCFullYear() === 9999) {
      continue;
    }
    const what = describeUpdate(update, userId, isClosedState);
    if (what !== undefined && (!latest || time >= latest.time)) {
      const name = update.revisedBy?.displayName;
      latest = { time, description: name ? `${what} by ${name}` : what };
    }
  }
  return latest;
}

function describeUpdate(update: WorkItemUpdate, userId: string, isClosedState: (state: string) => boolean) {
  const fields = update.fields ?? {};
  if (isSameId(fields[assignedToField]?.newValue?.id, userId)) {
    return "Assigned to you";
  }
  const state = fields[stateField];
  if (state?.oldValue && isClosedState(state.oldValue) && !isClosedState(state.newValue)) {
    return "Reopened";
  }
  if (isSameId(update.revisedBy?.id, userId)) {
    return undefined;
  }
  if (update.rev === 1) {
    return "Created";
  }
  if (fields[commentField]?.newValue) {
    return "Comment";
  }
  const field = Object.keys(relevantFields).find((name) => name in fields);
  return field && relevantFields[field];
}

function isSameId(a: string | undefined, b: string) {
  return a?.toLowerCase() === b.toLowerCase();
}
