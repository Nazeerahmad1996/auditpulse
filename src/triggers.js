import { handleIssueUpdatedTrigger } from './engine/complianceEngine';

export async function onIssueUpdated(event, context) {
  return handleIssueUpdatedTrigger(event, context);
}
