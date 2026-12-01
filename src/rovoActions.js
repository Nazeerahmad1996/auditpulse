import {
  checkComplianceDrift as engineCheckDrift,
  getControlEvidence as engineGetEvidence,
  resolveDriftByTarget
} from './engine/complianceEngine';

function normalizeActionContext(payload, context) {
  const cloudId =
    payload?.context?.cloudId ||
    context?.cloudId ||
    context?.installation?.contexts?.[0]?.cloudId ||
    (typeof context?.installContext === 'string'
      ? context.installContext.split('/').pop()
      : undefined);

  const accountId = context?.principal?.accountId || context?.accountId || undefined;

  return {
    ...(context || {}),
    cloudId,
    accountId
  };
}

export async function checkComplianceDrift(payload = {}, context = {}) {
  const normalizedContext = normalizeActionContext(payload, context);
  const issueKey = payload?.issueKey || payload?.issue_key || null;
  return engineCheckDrift({ issueKey }, normalizedContext, { allowAppFallback: true });
}

export async function getControlEvidence(payload = {}, context = {}) {
  const normalizedContext = normalizeActionContext(payload, context);
  const controlId = payload?.controlId || payload?.control_id || null;
  return engineGetEvidence({ controlId }, normalizedContext, { allowAppFallback: true });
}

export async function approveComplianceGate(payload = {}, context = {}) {
  const normalizedContext = normalizeActionContext(payload, context);
  const issueKey = payload?.issueKey || payload?.issue_key || null;
  const controlId = payload?.controlId || payload?.control_id || null;
  const rationale = payload?.rationale || null;
  return resolveDriftByTarget({ issueKey, controlId, rationale }, normalizedContext);
}
