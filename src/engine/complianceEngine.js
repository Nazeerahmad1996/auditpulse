import { getAppContext as getForgeAppContext } from '@forge/api';
import { kvs } from '@forge/kvs';
import { CMMC_DEMO_TEMPLATES } from '../data/cmmcCatalog';
import {
  buildAuditPacketCsv,
  buildMermaidGraph,
  computeSha256Hex,
  extractSubstantiveChangedFields,
  sortChainsDeterministically
} from './compliancePure.mjs';
import {
  addJiraComment,
  addJiraRemoteLink,
  createJiraIssue,
  deleteJiraIssueProperty,
  findOrCreateConfluencePage,
  getCurrentUser,
  getDefaultIssueTypeId,
  getJiraIssue,
  getSiteInfo,
  isForgeAuthError,
  listConfluenceSpaces,
  listJiraProjects,
  searchAuditPulseIssueProperties,
  setJiraIssueProperty
} from '../services/atlassianClient';
import { enrichChainsWithTeamworkGraph } from '../services/teamworkGraphClient';

const STATE_KEY = 'auditpulse:state:v1';
const CHAIN_PROPERTY_KEY = 'auditpulse_chain';
const POST_SEED_GRACE_MS = 5000;

function getChainStateTimestamp(chain) {
  const raw = chain?.stateUpdatedAt || chain?.evidence?.verifiedAt || 0;
  const ms = raw ? Date.parse(raw) : 0;
  return Number.isFinite(ms) ? ms : 0;
}

async function clearAllAuditPulseIssueProperties(existingChains = []) {
  const keys = new Set(
    (existingChains || []).map((c) => c?.workItem?.key).filter(Boolean)
  );
  const discovered = await searchAuditPulseIssueProperties(CHAIN_PROPERTY_KEY, {
    allowAppFallback: true
  }).catch(() => []);
  for (const item of discovered || []) {
    if (item?.key) keys.add(item.key);
  }
  if (keys.size === 0) return;
  await Promise.allSettled(
    Array.from(keys).map((key) => deleteJiraIssueProperty(key, CHAIN_PROPERTY_KEY))
  );
}

function buildIssuePropertyPayload(chain, stateMeta) {
  return {
    version: 1,
    active: true,
    seededAt: stateMeta?.seededAt || null,
    cloudId: stateMeta?.cloudId || null,
    projectKey: stateMeta?.projectKey || null,
    projectName: stateMeta?.projectName || null,
    spaceId: stateMeta?.spaceId || null,
    spaceKey: stateMeta?.spaceKey || null,
    spaceName: stateMeta?.spaceName || null,
    baseUrl: stateMeta?.baseUrl || null,
    updatedAt: new Date().toISOString(),
    chain
  };
}

async function syncChainToJiraProperty(chain, stateMeta, { useApp = false } = {}) {
  if (!chain?.workItem?.key) return false;
  const res = await setJiraIssueProperty(
    chain.workItem.key,
    CHAIN_PROPERTY_KEY,
    buildIssuePropertyPayload(chain, stateMeta),
    { useApp }
  );
  return Boolean(res?.ok);
}

async function syncStateToJiraProperties(state, { useApp = false } = {}) {
  if (!state || !Array.isArray(state.chains) || state.chains.length === 0) return false;
  const results = await Promise.allSettled(
    state.chains.map((chain) => syncChainToJiraProperty(chain, state, { useApp }))
  );
  return results.every((r) => r.status === 'fulfilled' && r.value === true);
}

async function loadStateFromJiraProperties({ allowAppFallback = false } = {}) {
  const items = await searchAuditPulseIssueProperties(CHAIN_PROPERTY_KEY, { allowAppFallback });
  const activeItems = items.filter(
    (item) => item.property?.active !== false && item.property?.chain?.chainId
  );
  if (activeItems.length === 0) {
    return null;
  }

  // Group by seededAt batch and pick the latest active batch
  let latestSeededAt = '';
  activeItems.forEach((item) => {
    const s = String(item.property?.seededAt || '');
    if (s > latestSeededAt) latestSeededAt = s;
  });

  const batchItems = latestSeededAt
    ? activeItems.filter((item) => String(item.property?.seededAt || '') === latestSeededAt)
    : activeItems;

  const seenChainIds = new Set();
  const chains = [];
  for (const item of batchItems) {
    const storedChain = item.property.chain;
    if (seenChainIds.has(storedChain.chainId)) continue;
    seenChainIds.add(storedChain.chainId);
    chains.push({
      ...storedChain,
      workItem: {
        ...storedChain.workItem,
        issueId: item.id || storedChain.workItem?.issueId,
        key: item.key || storedChain.workItem?.key,
        summary: item.summary || storedChain.workItem?.summary,
        status: item.status || storedChain.workItem?.status,
        assignee: item.assignee || storedChain.workItem?.assignee,
        updated: item.updated || storedChain.workItem?.updated,
        hydrationError: false
      }
    });
  }

  if (chains.length === 0) return null;
  const meta = batchItems[0].property;
  return {
    seededAt: meta.seededAt || null,
    cloudId: meta.cloudId || null,
    projectKey: meta.projectKey || batchItems[0].projectKey || null,
    projectName: meta.projectName || batchItems[0].projectName || null,
    spaceId: meta.spaceId || null,
    spaceKey: meta.spaceKey || null,
    spaceName: meta.spaceName || null,
    baseUrl: meta.baseUrl || null,
    chains,
    fromIssueProperties: true
  };
}

async function loadPersistedState({ allowAppFallback = false } = {}) {
  const kvsState = await kvs.get(STATE_KEY);
  if (kvsState && Array.isArray(kvsState.chains) && kvsState.chains.length > 0) {
    if (!kvsState.issuePropsSynced) {
      const synced = await syncStateToJiraProperties(kvsState).catch(() => false);
      if (synced) {
        await kvs.set(STATE_KEY, { ...kvsState, issuePropsSynced: true }).catch(() => {});
      }
      return kvsState;
    }

    // Reconcile per-issue Jira properties so cross-context Rovo/MCP approvals and concurrent triggers stay in sync
    const propState = await loadStateFromJiraProperties({ allowAppFallback }).catch(() => null);
    if (
      propState &&
      Array.isArray(propState.chains) &&
      propState.chains.length > 0 &&
      (!propState.seededAt || !kvsState.seededAt || propState.seededAt === kvsState.seededAt)
    ) {
      const propById = new Map(propState.chains.map((c) => [c.chainId, c]));
      let mergedAny = false;
      const mergedChains = kvsState.chains.map((kvsChain) => {
        const propChain = propById.get(kvsChain.chainId);
        if (!propChain) return kvsChain;
        const propTs = getChainStateTimestamp(propChain);
        const kvsTs = getChainStateTimestamp(kvsChain);
        if (propTs > kvsTs || (propChain.stateUpdatedAt && !kvsChain.stateUpdatedAt)) {
          mergedAny = true;
          return propChain;
        }
        return kvsChain;
      });

      if (mergedAny) {
        const mergedState = { ...kvsState, chains: mergedChains };
        await kvs.set(STATE_KEY, mergedState).catch(() => {});
        return mergedState;
      }
    }

    return kvsState;
  }
  return loadStateFromJiraProperties({ allowAppFallback });
}

function buildGraphFromState(state, warnings = [], teamworkGraphMeta = null) {
  if (!state || !Array.isArray(state.chains) || state.chains.length === 0) {
    return {
      seeded: false,
      meta: null,
      warnings,
      summary: {
        totalControls: 0,
        totalChains: 0,
        verifiedCount: 0,
        driftCount: 0,
        complianceRate: 0
      },
      chains: []
    };
  }

  const totalChains = state.chains.length;
  const totalControls = new Set(state.chains.map((c) => c.control?.id).filter(Boolean)).size;
  const driftCount = state.chains.filter((c) => c.status === 'drift').length;
  const verifiedCount = totalChains - driftCount;
  const complianceRate = totalChains > 0 ? Math.round((verifiedCount / totalChains) * 100) : 0;

  return {
    seeded: true,
    meta: {
      seededAt: state.seededAt,
      projectKey: state.projectKey,
      projectName: state.projectName,
      spaceId: state.spaceId,
      spaceKey: state.spaceKey,
      spaceName: state.spaceName,
      baseUrl: state.baseUrl,
      teamworkGraph: teamworkGraphMeta || { available: false, indexedCount: 0 }
    },
    warnings,
    summary: {
      totalControls,
      totalChains,
      verifiedCount,
      driftCount,
      complianceRate
    },
    chains: state.chains
  };
}

export async function getBootstrapContext(context = {}) {
  const user = await getCurrentUser();
  const [projectsOutcome, spacesOutcome, graphState] = await Promise.allSettled([
    listJiraProjects(),
    listConfluenceSpaces(),
    getGraphState(context, user)
  ]);

  if (projectsOutcome.status === 'rejected' && isForgeAuthError(projectsOutcome.reason)) {
    throw projectsOutcome.reason;
  }
  if (spacesOutcome.status === 'rejected' && isForgeAuthError(spacesOutcome.reason)) {
    throw spacesOutcome.reason;
  }

  const projects = projectsOutcome.status === 'fulfilled' ? projectsOutcome.value : [];
  const spaces = spacesOutcome.status === 'fulfilled' ? spacesOutcome.value : [];
  const confluenceAvailable = spacesOutcome.status === 'fulfilled';

  const warnings = [];
  if (projectsOutcome.status === 'rejected') {
    warnings.push(projectsOutcome.reason?.message || 'Unable to list Jira projects.');
  }
  if (spacesOutcome.status === 'rejected') {
    warnings.push(
      'Confluence access unavailable. Install AuditPulse in Confluence on this site to create policy pages.'
    );
  }

  return {
    user,
    projects,
    spaces,
    confluenceAvailable,
    warnings,
    graph: graphState.status === 'fulfilled' ? graphState.value : buildGraphFromState(null)
  };
}

export async function getGraphState(context = {}, cachedUser = null, options = {}) {
  const allowAppFallback = Boolean(options?.allowAppFallback);
  const state = await loadPersistedState({ allowAppFallback });
  if (!state || !Array.isArray(state.chains) || state.chains.length === 0) {
    return buildGraphFromState(null);
  }

  const user =
    cachedUser ||
    (await getCurrentUser().catch(() => ({ accountId: context?.accountId || 'unknown' })));
  const cloudId = context?.cloudId || state.cloudId || null;

  const [hydratedOutcomes, twgResult] = await Promise.all([
    Promise.allSettled(
      state.chains.map(async (chain) => {
        if (!chain.workItem?.key) return chain;
        const liveIssue = await getJiraIssue(chain.workItem.key, { allowAppFallback });
        if (!liveIssue) {
          return {
            ...chain,
            workItem: {
              ...chain.workItem,
              status: chain.workItem.status || 'Unavailable',
              hydrationError: true
            }
          };
        }
        return {
          ...chain,
          workItem: {
            ...chain.workItem,
            summary: liveIssue.summary,
            status: liveIssue.status,
            assignee: liveIssue.assignee,
            updated: liveIssue.updated,
            hydrationError: false
          }
        };
      })
    ),
    enrichChainsWithTeamworkGraph({
      cloudId,
      accountId: user?.accountId,
      chains: state.chains
    }).catch((err) => ({
      available: false,
      indexedIssueKeys: new Set(),
      contributorsByPageId: new Map(),
      warning: err?.message || null
    }))
  ]);

  let indexedCount = 0;
  const hydratedChains = hydratedOutcomes.map((outcome, idx) => {
    const baseChain =
      outcome.status === 'fulfilled'
        ? outcome.value
        : {
            ...state.chains[idx],
            workItem: {
              ...state.chains[idx].workItem,
              hydrationError: true
            }
          };

    const isIndexed = twgResult.indexedIssueKeys.has(baseChain.workItem?.key);
    const contributors =
      twgResult.contributorsByPageId.get(String(baseChain.policy?.pageId || '')) || [];
    if (isIndexed || contributors.length > 0) {
      indexedCount += 1;
    }

    return {
      ...baseChain,
      teamworkGraphIndexed: isIndexed || contributors.length > 0,
      linkSource: isIndexed || contributors.length > 0 ? 'teamwork-graph' : 'jira-remotelink',
      policy: {
        ...baseChain.policy,
        contributors
      }
    };
  });

  return buildGraphFromState(
    {
      ...state,
      chains: hydratedChains
    },
    [],
    {
      available: twgResult.available,
      indexedCount,
      warning: twgResult.warning || null
    }
  );
}

const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-\d+$/;

function resolveGlobalPagePath(context = {}) {
  try {
    const runtimeCtx = getForgeAppContext();
    const appAri = String(runtimeCtx?.appAri || '');
    const envAri = String(runtimeCtx?.environmentAri || '');
    const appId = appAri.split('/').pop();
    const envId = envAri.split('/').pop();
    if (appId && envId) {
      return `/jira/apps/${appId}/${envId}`;
    }
  } catch {
    // Fall back to invocation context if runtime context is unavailable
  }
  const localId = String(context?.localId || '');
  const match = localId.match(/extension\/([^/]+)\/([^/]+)/);
  const appId = match?.[1] || null;
  const envId = context?.environmentId || match?.[2] || null;
  return appId && envId ? `/jira/apps/${appId}/${envId}` : null;
}

export async function getIssueCompliance({ issueKey } = {}, context = {}) {
  const globalPagePath = resolveGlobalPagePath(context);
  const rawKey = context?.extension?.issue?.key || issueKey || '';
  const targetKey = String(rawKey).trim().toUpperCase();

  if (!targetKey || !ISSUE_KEY_PATTERN.test(targetKey)) {
    return {
      seeded: false,
      tracked: false,
      issueKey: null,
      projectKey: null,
      globalPagePath,
      summary: null,
      chains: []
    };
  }

  const state = await loadPersistedState();
  if (!state || !Array.isArray(state.chains) || state.chains.length === 0) {
    return {
      seeded: false,
      tracked: false,
      issueKey: targetKey,
      projectKey: null,
      globalPagePath,
      summary: null,
      chains: []
    };
  }

  const summary = buildGraphFromState(state).summary;
  const matched = state.chains.filter(
    (c) => String(c.workItem?.key || '').toUpperCase() === targetKey
  );

  if (matched.length === 0) {
    return {
      seeded: true,
      tracked: false,
      issueKey: targetKey,
      projectKey: state.projectKey || null,
      globalPagePath,
      summary,
      chains: []
    };
  }

  let liveIssue = null;
  try {
    liveIssue = await getJiraIssue(targetKey);
  } catch (err) {
    if (isForgeAuthError(err)) {
      throw err;
    }
    console.error(`[AuditPulse] getIssueCompliance hydration failed for ${targetKey}:`, err?.message || err);
  }

  const hydratedChains = matched.map((chain) => {
    if (!liveIssue) {
      return {
        ...chain,
        workItem: {
          ...chain.workItem,
          status: chain.workItem.status || 'Unavailable',
          hydrationError: true
        }
      };
    }
    return {
      ...chain,
      workItem: {
        ...chain.workItem,
        summary: liveIssue.summary,
        status: liveIssue.status,
        assignee: liveIssue.assignee,
        updated: liveIssue.updated,
        hydrationError: false
      }
    };
  });

  return {
    seeded: true,
    tracked: true,
    issueKey: targetKey,
    projectKey: state.projectKey || null,
    globalPagePath,
    summary,
    chains: hydratedChains
  };
}

export async function seedDemoScenario({ projectKey, spaceId, force = false } = {}, context = {}) {
  const existing = await kvs.get(STATE_KEY);
  if (existing && Array.isArray(existing.chains) && existing.chains.length > 0 && !force) {
    return getGraphState(context);
  }
  if (force) {
    await clearAllAuditPulseIssueProperties(existing?.chains || []);
  }

  const [user, siteInfo, projects, spaces] = await Promise.all([
    getCurrentUser(),
    getSiteInfo(),
    listJiraProjects(),
    listConfluenceSpaces()
  ]);

  const targetProject = projectKey
    ? projects.find((p) => p.key === projectKey)
    : projects[0];
  if (!targetProject) {
    throw new Error('No accessible Jira project found on this site. Create a Jira project first.');
  }

  const targetSpace = spaceId
    ? spaces.find((s) => String(s.id) === String(spaceId))
    : spaces[0];
  if (!targetSpace) {
    throw new Error(
      'No accessible Confluence space found on this site. Create or enable a Confluence space first.'
    );
  }

  const issueTypeId = await getDefaultIssueTypeId(targetProject.key);
  const nowIso = new Date().toISOString();

  // Deduplicate Confluence policy pages first so two templates sharing SEC-POL-01 never race on creation
  const uniquePolicies = new Map();
  for (const template of CMMC_DEMO_TEMPLATES) {
    if (!uniquePolicies.has(template.policy.code)) {
      uniquePolicies.set(template.policy.code, template.policy);
    }
  }

  const policyPageMap = new Map();
  const policyOutcomes = await Promise.allSettled(
    Array.from(uniquePolicies.entries()).map(async ([code, policy]) => {
      const page = await findOrCreateConfluencePage({
        spaceId: targetSpace.id,
        title: policy.title,
        htmlBody: policy.htmlBody,
        baseUrl: siteInfo.baseUrl
      });
      policyPageMap.set(code, page);
      return page;
    })
  );

  const warnings = [];
  policyOutcomes.forEach((outcome, idx) => {
    if (outcome.status === 'rejected') {
      const code = Array.from(uniquePolicies.keys())[idx];
      warnings.push(`Failed to create policy ${code}: ${outcome.reason?.message || 'Unknown error'}`);
    }
  });

  const templateResults = await Promise.allSettled(
    CMMC_DEMO_TEMPLATES.map(async (template) => {
      const policyPage = policyPageMap.get(template.policy.code);
      if (!policyPage) {
        throw new Error(`Policy page ${template.policy.code} was not created.`);
      }

      const createdIssue = await createJiraIssue({
        projectKey: targetProject.key,
        issueTypeId,
        summary: template.workItem.summary,
        description: `${template.workItem.description}\n\nLinked Policy: ${policyPage.title}${policyPage.url ? ` (${policyPage.url})` : ''}`,
        labels: template.workItem.labels,
        assigneeAccountId: user?.accountId
      });

      if (policyPage.url) {
        await addJiraRemoteLink({
          issueKey: createdIssue.key,
          url: policyPage.url,
          title: policyPage.title,
          globalId: `auditpulse:page:${policyPage.id}`
        });
      }

      const issueUrl = siteInfo.baseUrl
        ? `${siteInfo.baseUrl}/browse/${createdIssue.key}`
        : null;

      const isVerified = template.initialStatus === 'verified';

      return {
        chainId: template.chainId,
        status: template.initialStatus,
        driftReason: template.initialDriftReason,
        linkSource: 'jira-remotelink',
        teamworkGraphIndexed: false,
        control: { ...template.control },
        policy: {
          code: template.policy.code,
          pageId: policyPage.id,
          spaceId: targetSpace.id,
          spaceKey: targetSpace.key,
          title: policyPage.title,
          summary: template.policy.summary,
          url: policyPage.url,
          contributors: []
        },
        workItem: {
          issueId: createdIssue.id,
          key: createdIssue.key,
          summary: template.workItem.summary,
          status: 'To Do',
          assignee: createdIssue.assigned ? user.displayName : 'Unassigned',
          updated: nowIso,
          url: issueUrl
        },
        evidence: {
          gate: template.requiredGate,
          approver: isVerified ? user.displayName : null,
          approverAccountId: isVerified ? user.accountId : null,
          verifiedAt: isVerified ? nowIso : null,
          rationale: isVerified ? 'Verified during initial CMMC baseline check.' : null
        }
      };
    })
  );

  const seededChains = [];
  templateResults.forEach((outcome, idx) => {
    if (outcome.status === 'fulfilled') {
      seededChains.push(outcome.value);
    } else {
      const controlId = CMMC_DEMO_TEMPLATES[idx].control.id;
      warnings.push(`Failed to create work item for ${controlId}: ${outcome.reason?.message || 'Unknown error'}`);
    }
  });

  if (seededChains.length === 0) {
    throw new Error(warnings.join(' | ') || 'Failed to load CMMC 2.0 demo.');
  }

  const nextState = {
    seededAt: nowIso,
    cloudId: context?.cloudId || null,
    projectKey: targetProject.key,
    projectName: targetProject.name,
    spaceId: targetSpace.id,
    spaceKey: targetSpace.key,
    spaceName: targetSpace.name,
    baseUrl: siteInfo.baseUrl,
    chains: seededChains
  };

  const synced = await syncStateToJiraProperties(nextState).catch(() => false);
  await kvs.set(STATE_KEY, {
    ...nextState,
    issuePropsSynced: synced
  });
  const hydrated = await getGraphState(context, user);
  return {
    ...hydrated,
    warnings: [...warnings, ...(hydrated.warnings || [])]
  };
}

export async function resolveDrift(
  { chainId, rationale } = {},
  context = {},
  { allowAppFallback = false } = {}
) {
  if (!chainId) {
    throw new Error('chainId is required to resolve drift.');
  }

  const initialState = await loadPersistedState({ allowAppFallback });
  if (!initialState || !Array.isArray(initialState.chains)) {
    throw new Error('No compliance data loaded yet.');
  }

  const initialChain = initialState.chains.find((c) => c.chainId === chainId);
  if (!initialChain) {
    throw new Error(`Compliance chain "${chainId}" not found.`);
  }

  let user;
  try {
    user = await getCurrentUser();
  } catch (err) {
    if (isForgeAuthError(err)) {
      throw err;
    }
    user = {
      accountId: context?.accountId || 'unknown',
      displayName: 'Workspace User'
    };
  }

  const nowIso = new Date().toISOString();
  const customRationale = rationale && String(rationale).trim();
  const approvalNote =
    customRationale ||
    `${initialChain.evidence.gate} recorded for ${initialChain.control.id} (${initialChain.policy.code}).`;
  const jiraNote = customRationale || `${initialChain.evidence.gate} recorded.`;

  const commentResult = await addJiraComment({
    issueKey: initialChain.workItem.key,
    text: `[AuditPulse] ${initialChain.control.id} (${initialChain.policy.code}) verified by ${user.displayName} (${nowIso}). Note: ${jiraNote}`
  });

  const freshKvsState = await kvs.get(STATE_KEY);
  const freshState = await loadPersistedState({ allowAppFallback });
  if (!freshState || !Array.isArray(freshState.chains)) {
    throw new Error('No compliance data loaded yet.');
  }

  const freshIndex = freshState.chains.findIndex((c) => c.chainId === chainId);
  if (freshIndex === -1) {
    throw new Error(`Compliance chain "${chainId}" not found.`);
  }

  const freshChain = freshState.chains[freshIndex];
  const updatedChain = {
    ...freshChain,
    status: 'verified',
    driftReason: null,
    stateUpdatedAt: nowIso,
    evidence: {
      ...freshChain.evidence,
      approver: user.displayName,
      approverAccountId: user.accountId,
      verifiedAt: nowIso,
      rationale: approvalNote,
      jiraCommentRecorded: commentResult.ok
    }
  };

  const nextChains = [...freshState.chains];
  nextChains[freshIndex] = updatedChain;

  const nextState = {
    ...freshState,
    chains: nextChains
  };

  let propSynced = await syncChainToJiraProperty(updatedChain, nextState).catch(() => false);
  if (!propSynced && allowAppFallback) {
    propSynced = await syncChainToJiraProperty(updatedChain, nextState, { useApp: true }).catch(
      () => false
    );
  }
  const hasKvs = Boolean(freshKvsState && Array.isArray(freshKvsState.chains));
  if (hasKvs) {
    await kvs.set(STATE_KEY, nextState);
  } else if (!propSynced) {
    throw new Error('Failed to persist compliance approval to Jira issue properties.');
  }

  return {
    graph: await getGraphState(context, user, { allowAppFallback }),
    resolvedChain: updatedChain,
    jiraCommentWarning: commentResult.ok ? null : commentResult.error
  };
}

export async function simulateDrift({ chainId, reason } = {}, context = {}) {
  if (!chainId) {
    throw new Error('chainId is required to simulate drift.');
  }

  const kvsState = await kvs.get(STATE_KEY);
  const state = await loadPersistedState();
  if (!state || !Array.isArray(state.chains)) {
    throw new Error('No compliance data loaded yet.');
  }

  const index = state.chains.findIndex((c) => c.chainId === chainId);
  if (index === -1) {
    throw new Error(`Compliance chain "${chainId}" not found.`);
  }

  const nowIso = new Date().toISOString();
  const chain = state.chains[index];
  const driftReason =
    (reason && String(reason).trim()) ||
    `Approval revoked. ${chain.evidence.gate} required (${chain.policy.code}, ${chain.control.id}).`;

  const updatedChain = {
    ...chain,
    status: 'drift',
    driftReason,
    stateUpdatedAt: nowIso,
    evidence: {
      ...chain.evidence,
      approver: null,
      approverAccountId: null,
      verifiedAt: null,
      rationale: null
    }
  };

  const nextChains = [...state.chains];
  nextChains[index] = updatedChain;

  const nextState = {
    ...state,
    chains: nextChains
  };

  await syncChainToJiraProperty(updatedChain, nextState).catch(() => {});
  if (kvsState && Array.isArray(kvsState.chains)) {
    await kvs.set(STATE_KEY, nextState);
  }
  return {
    graph: await getGraphState(context),
    driftedChain: updatedChain
  };
}

export async function handleIssueUpdatedTrigger(event) {
  if (event?.selfGenerated) {
    return { handled: false, reason: 'self-generated' };
  }

  const issueKey = event?.issue?.key;
  if (!issueKey) {
    return { handled: false, reason: 'missing-issue-key' };
  }

  const changedFields = extractSubstantiveChangedFields(event?.changelog?.items);

  if (changedFields.length === 0) {
    return { handled: false, reason: 'no-substantive-field-change' };
  }

  const state = await kvs.get(STATE_KEY);
  if (!state || !Array.isArray(state.chains)) {
    return { handled: false, reason: 'no-state' };
  }

  const seededMs = state.seededAt ? Date.parse(state.seededAt) : NaN;
  if (Number.isFinite(seededMs) && Date.now() - seededMs < POST_SEED_GRACE_MS) {
    return { handled: false, reason: 'post-seed-grace-window' };
  }

  const index = state.chains.findIndex((c) => c.workItem?.key === issueKey);
  if (index === -1) {
    return { handled: false, reason: 'untracked-issue' };
  }

  const chain = state.chains[index];
  if (chain.status === 'drift') {
    return { handled: false, reason: 'already-in-drift' };
  }

  const nowIso = new Date().toISOString();
  const uniqueFields = Array.from(new Set(changedFields)).join(', ');
  const driftReason = `${issueKey} changed (${uniqueFields}) without a new ${chain.evidence.gate} for ${chain.policy.code} / ${chain.control.id}.`;

  const nextChains = [...state.chains];
  nextChains[index] = {
    ...chain,
    status: 'drift',
    driftReason,
    stateUpdatedAt: nowIso,
    workItem: {
      ...chain.workItem,
      summary: event?.issue?.fields?.summary || chain.workItem.summary,
      status: event?.issue?.fields?.status?.name || chain.workItem.status,
      updated: nowIso
    },
    evidence: {
      ...chain.evidence,
      approver: null,
      approverAccountId: null,
      verifiedAt: null,
      rationale: null
    }
  };

  const nextState = {
    ...state,
    chains: nextChains
  };
  await kvs.set(STATE_KEY, nextState);
  await syncChainToJiraProperty(nextChains[index], nextState, { useApp: true }).catch(() => {});

  return { handled: true, issueKey, chainId: chain.chainId, changedFields: uniqueFields };
}

function buildChainSummaryRecord(chain) {
  return {
    chainId: chain.chainId,
    status: chain.status === 'drift' ? 'DRIFT' : 'VERIFIED',
    controlId: chain.control.id,
    controlTitle: chain.control.title,
    framework: chain.control.framework,
    policyCode: chain.policy.code,
    policyTitle: chain.policy.title,
    policyUrl: chain.policy.url || null,
    issueKey: chain.workItem.key,
    issueSummary: chain.workItem.summary,
    issueStatus: chain.workItem.status || 'Open',
    issueUrl: chain.workItem.url || null,
    requiredGate: chain.evidence.gate,
    approver: chain.evidence.approver || null,
    verifiedAt: chain.evidence.verifiedAt || null,
    rationale: chain.evidence.rationale || null,
    driftReason: chain.driftReason || null,
    linkSource: chain.linkSource || 'jira-remotelink'
  };
}



export async function checkComplianceDrift({ issueKey } = {}, context = {}, options = {}) {
  const graph = await getGraphState(context, null, options);
  if (!graph.seeded) {
    return {
      seeded: false,
      message: 'No compliance data loaded yet. Open AuditPulse in Jira and click Load CMMC 2.0 demo.',
      summary: graph.summary,
      chains: []
    };
  }

  const normalizedKey = issueKey ? String(issueKey).trim().toUpperCase() : null;
  const matched = normalizedKey
    ? graph.chains.filter((c) => String(c.workItem?.key || '').toUpperCase() === normalizedKey)
    : graph.chains;

  if (normalizedKey && matched.length === 0) {
    return {
      seeded: true,
      issueKey: normalizedKey,
      found: false,
      message: `No tracked compliance chain found for ${normalizedKey}.`,
      trackedIssues: graph.chains.map((c) => c.workItem.key)
    };
  }

  const records = matched.map(buildChainSummaryRecord);
  const driftItems = records.filter((r) => r.status === 'DRIFT');

  return {
    seeded: true,
    found: true,
    summary: graph.summary,
    hasDrift: driftItems.length > 0,
    driftCount: driftItems.length,
    chains: records
  };
}

export async function getControlEvidence({ controlId } = {}, context = {}, options = {}) {
  const graph = await getGraphState(context, null, options);
  if (!graph.seeded) {
    return {
      seeded: false,
      message: 'No compliance data loaded yet. Open AuditPulse in Jira and click Load CMMC 2.0 demo.',
      controls: []
    };
  }

  const normalizedId = controlId ? String(controlId).trim().toUpperCase() : null;
  const matched = normalizedId
    ? graph.chains.filter((c) => String(c.control?.id || '').toUpperCase() === normalizedId)
    : graph.chains;

  if (normalizedId && matched.length === 0) {
    return {
      seeded: true,
      controlId: normalizedId,
      found: false,
      message: `No tracked control found for ${normalizedId}.`,
      availableControls: Array.from(new Set(graph.chains.map((c) => c.control.id)))
    };
  }

  return {
    seeded: true,
    found: true,
    summary: graph.summary,
    controls: matched.map(buildChainSummaryRecord),
    mermaid: buildMermaidGraph(matched)
  };
}

export async function resolveDriftByTarget({ issueKey, controlId, rationale } = {}, context = {}) {
  const state = await loadPersistedState({ allowAppFallback: true });
  if (!state || !Array.isArray(state.chains) || state.chains.length === 0) {
    return {
      ok: false,
      message: 'No compliance data loaded yet.'
    };
  }

  const normalizedKey = issueKey ? String(issueKey).trim().toUpperCase() : null;
  const normalizedControl = controlId ? String(controlId).trim().toUpperCase() : null;

  if (!normalizedKey && !normalizedControl) {
    return {
      ok: false,
      message: 'Provide an issueKey or controlId to approve.'
    };
  }

  if (normalizedKey && !/^[A-Z][A-Z0-9_]+-\d+$/.test(normalizedKey)) {
    return {
      ok: false,
      message: `Invalid Jira issue key format: ${normalizedKey}`
    };
  }

  let target = null;
  if (normalizedKey) {
    target = state.chains.find((chain) => {
      const keyMatch = String(chain.workItem?.key || '').toUpperCase() === normalizedKey;
      if (!keyMatch) return false;
      if (normalizedControl) {
        return String(chain.control?.id || '').toUpperCase() === normalizedControl;
      }
      return true;
    });
  } else if (normalizedControl) {
    target =
      state.chains.find(
        (chain) =>
          String(chain.control?.id || '').toUpperCase() === normalizedControl &&
          chain.status === 'drift'
      ) ||
      state.chains.find(
        (chain) => String(chain.control?.id || '').toUpperCase() === normalizedControl
      );
  }

  if (!target) {
    return {
      ok: false,
      message: 'Specify a valid tracked issueKey or controlId to approve.',
      availableTargets: state.chains.map((c) => ({
        controlId: c.control.id,
        issueKey: c.workItem.key,
        status: c.status
      }))
    };
  }

  const res = await resolveDrift(
    { chainId: target.chainId, rationale },
    context,
    { allowAppFallback: true }
  );
  return {
    ok: true,
    resolved: buildChainSummaryRecord(res.resolvedChain),
    summary: res.graph.summary,
    jiraCommentWarning: res.jiraCommentWarning
  };
}

export async function resetDemoState() {
  const existing = await kvs.get(STATE_KEY);
  await clearAllAuditPulseIssueProperties(existing?.chains || []);
  await kvs.delete(STATE_KEY);
  return buildGraphFromState(null);
}

export async function exportAuditPacketCsv(context = {}) {
  const graph = await getGraphState(context);
  const sortedChains = sortChainsDeterministically(graph.chains);
  const csv = buildAuditPacketCsv(sortedChains);
  const sha256 = computeSha256Hex(csv);
  const generatedAt = new Date().toISOString();

  return {
    filename: `auditpulse-cmmc-packet-${generatedAt.slice(0, 10)}.csv`,
    generatedAt,
    sha256,
    summary: graph.summary,
    chains: sortedChains,
    csv
  };
}
