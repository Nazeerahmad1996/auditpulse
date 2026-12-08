import { buildBranchingGraph } from './graphLayout';

const IS_LOCAL_PREVIEW =
  typeof window !== 'undefined' &&
  (process.env.REACT_APP_LOCAL_PREVIEW === 'true' || window.parent === window);

let bridgePromise = null;
function loadForgeBridge() {
  if (!bridgePromise) {
    bridgePromise = import('@forge/bridge');
  }
  return bridgePromise;
}

let localState = null;

function buildLocalSeedState() {
  const nowIso = new Date().toISOString();
  return {
    seededAt: nowIso,
    projectKey: 'SEC',
    projectName: 'Security Operations',
    spaceId: '10001',
    spaceKey: 'SECPOL',
    spaceName: 'Security Policies',
    baseUrl: '',
    chains: [
      {
        chainId: 'chain-ac-3-1-1-rbac',
        status: 'drift',
        driftReason: 'Updated without Security Lead Sign-Off (SEC-POL-01, AC.L2-3.1.1).',
        linkSource: 'teamwork-graph',
        teamworkGraphIndexed: true,
        control: {
          id: 'AC.L2-3.1.1',
          framework: 'CMMC 2.0 L2',
          family: 'Access Control',
          title: 'Authorized Access Control',
          requirement:
            'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
        },
        policy: {
          code: 'SEC-POL-01',
          pageId: '40101',
          spaceId: '10001',
          spaceKey: 'SECPOL',
          title: 'SEC-POL-01: Access Control and Privilege Review Policy',
          summary: 'Requires Security Lead sign-off before changing role or token authorization boundaries.',
          url: '#preview/policy/SEC-POL-01',
          contributors: ['Security Lead', 'Compliance Lead']
        },
        workItem: {
          issueId: '10142',
          key: 'SEC-142',
          summary: 'Enforce RBAC checks on admin token endpoint',
          status: 'In Progress',
          assignee: 'Security Lead',
          updated: nowIso,
          url: '#preview/issue/SEC-142'
        },
        evidence: {
          gate: 'Security Lead Sign-Off',
          approver: null,
          verifiedAt: null,
          rationale: null
        }
      },
      {
        chainId: 'chain-ac-3-1-1-scopes',
        status: 'verified',
        driftReason: null,
        linkSource: 'teamwork-graph',
        teamworkGraphIndexed: true,
        control: {
          id: 'AC.L2-3.1.1',
          framework: 'CMMC 2.0 L2',
          family: 'Access Control',
          title: 'Authorized Access Control',
          requirement:
            'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
        },
        policy: {
          code: 'SEC-POL-01',
          pageId: '40101',
          spaceId: '10001',
          spaceKey: 'SECPOL',
          title: 'SEC-POL-01: Access Control and Privilege Review Policy',
          summary: 'Requires Security Lead sign-off before changing role or token authorization boundaries.',
          url: '#preview/policy/SEC-POL-01',
          contributors: ['Security Lead', 'Compliance Lead']
        },
        workItem: {
          issueId: '10143',
          key: 'SEC-143',
          summary: 'Restrict service account API token scopes',
          status: 'Done',
          assignee: 'Security Lead',
          updated: nowIso,
          url: '#preview/issue/SEC-143'
        },
        evidence: {
          gate: 'Security Lead Sign-Off',
          approver: 'Security Lead',
          verifiedAt: nowIso,
          rationale: 'Verified during initial CMMC baseline check.'
        }
      },
      {
        chainId: 'chain-ac-3-1-1-mfa',
        status: 'verified',
        driftReason: null,
        linkSource: 'teamwork-graph',
        teamworkGraphIndexed: true,
        control: {
          id: 'AC.L2-3.1.1',
          framework: 'CMMC 2.0 L2',
          family: 'Access Control',
          title: 'Authorized Access Control',
          requirement:
            'Limit system access to authorized users, processes acting on behalf of authorized users, and devices.'
        },
        policy: {
          code: 'SEC-POL-04',
          pageId: '40104',
          spaceId: '10001',
          spaceKey: 'SECPOL',
          title: 'SEC-POL-04: Privileged Access and MFA Standard',
          summary: 'Requires phishing-resistant MFA for all production deployment and administrative accounts.',
          url: '#preview/policy/SEC-POL-04',
          contributors: ['Identity Security']
        },
        workItem: {
          issueId: '10144',
          key: 'SEC-144',
          summary: 'Enforce hardware MFA on production deploy roles',
          status: 'Done',
          assignee: 'Identity Security',
          updated: nowIso,
          url: '#preview/issue/SEC-144'
        },
        evidence: {
          gate: 'Identity Security Sign-Off',
          approver: 'Identity Security',
          verifiedAt: nowIso,
          rationale: 'Verified during initial CMMC baseline check.'
        }
      },
      {
        chainId: 'chain-cm-3-4-2',
        status: 'verified',
        driftReason: null,
        linkSource: 'jira-remotelink',
        teamworkGraphIndexed: false,
        control: {
          id: 'CM.L2-3.4.2',
          framework: 'CMMC 2.0 L2',
          family: 'Configuration Management',
          title: 'Security Configuration Enforcement',
          requirement:
            'Establish and enforce security configuration settings for information technology products employed in organizational systems.'
        },
        policy: {
          code: 'SEC-POL-02',
          pageId: '40102',
          spaceId: '10001',
          spaceKey: 'SECPOL',
          title: 'SEC-POL-02: Production Configuration Baseline Policy',
          summary: 'Defines approved TLS, cipher, and gateway hardening baselines for production releases.',
          url: '#preview/policy/SEC-POL-02',
          contributors: []
        },
        workItem: {
          issueId: '10145',
          key: 'SEC-145',
          summary: 'Enforce TLS 1.3 cipher baseline on API gateway',
          status: 'Done',
          assignee: 'Platform Security',
          updated: nowIso,
          url: '#preview/issue/SEC-145'
        },
        evidence: {
          gate: 'Platform Security Approval',
          approver: 'Platform Security',
          verifiedAt: nowIso,
          rationale: 'Verified during initial CMMC baseline check.'
        }
      },
      {
        chainId: 'chain-au-3-3-1',
        status: 'verified',
        driftReason: null,
        linkSource: 'jira-remotelink',
        teamworkGraphIndexed: false,
        control: {
          id: 'AU.L2-3.3.1',
          framework: 'CMMC 2.0 L2',
          family: 'Audit and Accountability',
          title: 'System Auditing',
          requirement:
            'Create and retain system audit logs and records to enable monitoring, analysis, investigation, and reporting.'
        },
        policy: {
          code: 'SEC-POL-03',
          pageId: '40103',
          spaceId: '10001',
          spaceKey: 'SECPOL',
          title: 'SEC-POL-03: Audit Logging and Retention Standard',
          summary: 'Requires immutable structured logging for all privilege, policy, and configuration changes.',
          url: '#preview/policy/SEC-POL-03',
          contributors: []
        },
        workItem: {
          issueId: '10146',
          key: 'SEC-146',
          summary: 'Emit structured audit events for role assignments',
          status: 'Done',
          assignee: 'Compliance Lead',
          updated: nowIso,
          url: '#preview/issue/SEC-146'
        },
        evidence: {
          gate: 'Compliance Engineering Review',
          approver: 'Compliance Lead',
          verifiedAt: nowIso,
          rationale: 'Verified during initial CMMC baseline check.'
        }
      }
    ]
  };
}

function buildLocalGraph(state) {
  if (!state || !state.chains || state.chains.length === 0) {
    return {
      seeded: false,
      meta: null,
      warnings: [],
      summary: {
        totalControls: 0,
        totalChains: 0,
        verifiedCount: 0,
        driftCount: 0,
        complianceRate: 0
      },
      chains: [],
      nodes: [],
      edges: []
    };
  }

  const { nodes, edges } = buildBranchingGraph(state.chains);
  const totalChains = state.chains.length;
  const totalControls = new Set(state.chains.map((c) => c.control.id)).size;
  const driftCount = state.chains.filter((c) => c.status === 'drift').length;
  const verifiedCount = totalChains - driftCount;

  return {
    seeded: true,
    meta: {
      seededAt: state.seededAt,
      projectKey: state.projectKey,
      projectName: state.projectName,
      spaceId: state.spaceId,
      spaceKey: state.spaceKey,
      spaceName: state.spaceName,
      baseUrl: state.baseUrl
    },
    warnings: [],
    summary: {
      totalControls,
      totalChains,
      verifiedCount,
      driftCount,
      complianceRate: Math.round((verifiedCount / totalChains) * 100)
    },
    chains: state.chains,
    nodes,
    edges
  };
}

function escapeCsvCell(value) {
  let str = value == null ? '' : String(value);
  if (/^\s*[=+\-@]/.test(str) || /^[\t\r\n]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function compareStrings(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

async function computeBrowserSha256Hex(text) {
  try {
    if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
    const bytes = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export function isLocalPreview() {
  return IS_LOCAL_PREVIEW;
}

function buildGlobalPagePath(ctx) {
  const localId = String(ctx?.localId || '');
  const match = localId.match(/extension\/([^/]+)\/([^/]+)/);
  const appId = match?.[1] || null;
  const envId = ctx?.environmentId || match?.[2] || null;
  if (!appId || !envId) return null;
  return `/jira/apps/${appId}/${envId}`;
}

export async function getAppContext() {
  if (IS_LOCAL_PREVIEW) {
    try {
      const panelKey = new URLSearchParams(window.location.search).get('panel');
      if (panelKey && panelKey.trim()) {
        return {
          mode: 'issuePanel',
          issueKey: panelKey.trim().toUpperCase(),
          moduleKey: 'auditpulse-issue-panel',
          globalPagePath: null
        };
      }
    } catch {
      // Ignore URL parsing errors
    }
    return {
      mode: 'globalPage',
      issueKey: null,
      moduleKey: 'auditpulse-hello-world-page',
      globalPagePath: null
    };
  }

  try {
    const { view } = await loadForgeBridge();
    const ctx = await view.getContext();
    const isIssuePanel =
      ctx?.moduleKey === 'auditpulse-issue-panel' ||
      ctx?.extension?.type === 'jira:issuePanel';

    if (isIssuePanel && view?.theme?.enable) {
      await view.theme.enable().catch(() => {});
    }

    return {
      mode: isIssuePanel ? 'issuePanel' : 'globalPage',
      issueKey: ctx?.extension?.issue?.key || null,
      moduleKey: ctx?.moduleKey || null,
      globalPagePath: buildGlobalPagePath(ctx)
    };
  } catch {
    return {
      mode: 'error',
      issueKey: null,
      moduleKey: null,
      globalPagePath: null
    };
  }
}

export async function navigateToGlobalPage(globalPagePath) {
  if (IS_LOCAL_PREVIEW) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('panel');
      window.location.assign(url.toString());
    } catch {
      // Ignore navigation errors in local preview
    }
    return;
  }
  if (!globalPagePath || !String(globalPagePath).startsWith('/jira/apps/')) return;
  try {
    const { router } = await loadForgeBridge();
    await router.navigate(globalPagePath);
  } catch {
    // Ignore cancelled or blocked navigation
  }
}

export async function subscribeIssueChanged(handler) {
  if (IS_LOCAL_PREVIEW || typeof handler !== 'function') {
    return () => {};
  }
  try {
    const { events } = await loadForgeBridge();
    const subscription = await events.on('JIRA_ISSUE_CHANGED', handler);
    return () => {
      if (subscription && typeof subscription.unsubscribe === 'function') {
        subscription.unsubscribe();
      }
    };
  } catch {
    return () => {};
  }
}

export async function openExternalUrl(url) {
  if (!url || !/^https?:\/\//i.test(String(url))) return;
  if (IS_LOCAL_PREVIEW) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    const { router } = await loadForgeBridge();
    await router.open(url);
  } catch {
    // User cancelled the external navigation confirmation prompt.
  }
}

export async function callBackend(fnName, payload = {}) {
  if (!IS_LOCAL_PREVIEW) {
    const { invoke } = await loadForgeBridge();
    return invoke(fnName, payload);
  }

  await new Promise((resolve) => setTimeout(resolve, 100));

  if (fnName === 'getBootstrapContext') {
    if (!localState) {
      localState = buildLocalSeedState();
    }
    return {
      user: { accountId: 'local-preview', displayName: 'Workspace Reviewer' },
      projects: [{ id: '10000', key: 'SEC', name: 'Security Operations' }],
      spaces: [{ id: '10001', key: 'SECPOL', name: 'Security Policies' }],
      confluenceAvailable: true,
      warnings: [],
      graph: buildLocalGraph(localState)
    };
  }

  if (fnName === 'getGraphState') {
    return buildLocalGraph(localState);
  }

  if (fnName === 'getIssueCompliance') {
    if (!localState) {
      localState = buildLocalSeedState();
    }
    const targetKey = String(payload?.issueKey || '').trim().toUpperCase();
    const graph = buildLocalGraph(localState);
    if (!graph.seeded) {
      return {
        seeded: false,
        tracked: false,
        issueKey: targetKey || null,
        projectKey: null,
        summary: null,
        chains: []
      };
    }
    const matched = graph.chains.filter(
      (c) => String(c.workItem?.key || '').toUpperCase() === targetKey
    );
    return {
      seeded: true,
      tracked: matched.length > 0,
      issueKey: targetKey || null,
      projectKey: localState.projectKey || null,
      summary: graph.summary,
      chains: matched
    };
  }

  if (fnName === 'seedDemoScenario') {
    localState = buildLocalSeedState();
    return buildLocalGraph(localState);
  }

  if (fnName === 'resolveDrift') {
    const idx = localState.chains.findIndex((c) => c.chainId === payload.chainId);
    if (idx >= 0) {
      const chain = localState.chains[idx];
      const nowIso = new Date().toISOString();
      const note =
        (payload.rationale && payload.rationale.trim()) ||
        `${chain.evidence.gate} recorded for ${chain.control.id} (${chain.policy.code}).`;
      localState.chains[idx] = {
        ...chain,
        status: 'verified',
        driftReason: null,
        evidence: {
          ...chain.evidence,
          approver: 'Workspace Reviewer',
          verifiedAt: nowIso,
          rationale: note
        }
      };
    }
    return {
      graph: buildLocalGraph(localState),
      jiraCommentWarning: null
    };
  }

  if (fnName === 'simulateDrift') {
    const idx = localState.chains.findIndex((c) => c.chainId === payload.chainId);
    if (idx >= 0) {
      const chain = localState.chains[idx];
      localState.chains[idx] = {
        ...chain,
        status: 'drift',
        driftReason: `Approval revoked. ${chain.evidence.gate} required (${chain.policy.code}, ${chain.control.id}).`,
        evidence: {
          ...chain.evidence,
          approver: null,
          verifiedAt: null,
          rationale: null
        }
      };
    }
    return { graph: buildLocalGraph(localState) };
  }

  if (fnName === 'resetDemoState') {
    localState = null;
    return buildLocalGraph(null);
  }

  if (fnName === 'exportAuditPacketCsv') {
    const graph = buildLocalGraph(localState);
    const sortedChains = [...graph.chains].sort(
      (a, b) =>
        compareStrings(a?.control?.id, b?.control?.id) ||
        compareStrings(a?.policy?.code, b?.policy?.code) ||
        compareStrings(a?.workItem?.key, b?.workItem?.key) ||
        compareStrings(a?.chainId, b?.chainId)
    );
    const headers = [
      'Control ID',
      'Control Title',
      'Framework',
      'Policy Code',
      'Policy Title',
      'Policy URL',
      'Jira Key',
      'Jira Summary',
      'Jira Status',
      'Compliance Status',
      'Required Gate',
      'Approver',
      'Verified At (UTC)',
      'Drift Reason'
    ];
    const rows = sortedChains.map((chain) => [
      chain.control.id,
      chain.control.title,
      chain.control.framework,
      chain.policy.code,
      chain.policy.title,
      chain.policy.url || '',
      chain.workItem.key,
      chain.workItem.summary,
      chain.workItem.status || '',
      chain.status === 'verified' ? 'VERIFIED' : 'DRIFT',
      chain.evidence.gate,
      chain.evidence.approver || '',
      chain.evidence.verifiedAt || '',
      chain.driftReason || ''
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(','))
    ].join('\n');
    const generatedAt = new Date().toISOString();
    const sha256 = await computeBrowserSha256Hex(csv);
    return {
      filename: `auditpulse-cmmc-packet-${generatedAt.slice(0, 10)}.csv`,
      generatedAt,
      sha256,
      summary: graph.summary,
      chains: sortedChains,
      csv
    };
  }

  throw new Error(`Unknown backend action: ${fnName}`);
}
