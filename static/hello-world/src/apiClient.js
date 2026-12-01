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
  if (/^[\t\r ]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function isLocalPreview() {
  return IS_LOCAL_PREVIEW;
}

export async function openExternalUrl(url) {
  if (!url) return;
  if (IS_LOCAL_PREVIEW) {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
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
    const rows = graph.chains.map((chain) => [
      chain.control.id,
      chain.control.title,
      chain.control.framework,
      chain.policy.code,
      chain.policy.title,
      chain.policy.url || '',
      chain.workItem.key,
      chain.workItem.summary,
      chain.workItem.status || '',
      chain.status === 'drift' ? 'DRIFT' : 'VERIFIED',
      chain.evidence.gate,
      chain.evidence.approver || '',
      chain.evidence.verifiedAt || '',
      chain.driftReason || ''
    ]);
    return {
      filename: `auditpulse-cmmc-packet-${new Date().toISOString().slice(0, 10)}.csv`,
      generatedAt: new Date().toISOString(),
      summary: graph.summary,
      chains: graph.chains,
      csv: [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.map(escapeCsvCell).join(','))
      ].join('\n')
    };
  }

  throw new Error(`Unknown backend action: ${fnName}`);
}
