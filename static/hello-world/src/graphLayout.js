export function buildBranchingGraph(chains = []) {
  if (!Array.isArray(chains) || chains.length === 0) {
    return { nodes: [], edges: [] };
  }

  const sortedChains = [...chains].sort((a, b) => {
    const cCmp = String(a.control?.id || '').localeCompare(String(b.control?.id || ''));
    if (cCmp !== 0) return cCmp;
    const pCmp = String(a.policy?.code || '').localeCompare(String(b.policy?.code || ''));
    if (pCmp !== 0) return pCmp;
    return String(a.workItem?.key || '').localeCompare(String(b.workItem?.key || ''));
  });

  const controlMap = new Map();
  const policyMap = new Map();
  const workItemNodes = [];
  const evidenceNodes = [];
  const edgeMap = new Map();

  function addEdge(from, to, chainId, isDrift) {
    const id = `${from}->${to}`;
    const existing = edgeMap.get(id);
    if (existing) {
      if (!existing.chainIds.includes(chainId)) {
        existing.chainIds.push(chainId);
      }
      if (isDrift) {
        existing.status = 'drift';
      }
      return;
    }
    edgeMap.set(id, {
      id,
      from,
      to,
      chainId,
      chainIds: [chainId],
      status: isDrift ? 'drift' : 'verified'
    });
  }

  sortedChains.forEach((chain, rowIndex) => {
    const isDrift = chain.status === 'drift';
    const controlId = `control:${chain.control.id}`;
    const policyId = `policy:${chain.policy.code}`;
    const workItemId = `workItem:${chain.workItem.key}`;
    const evidenceId = `evidence:${chain.chainId}`;

    const existingControl = controlMap.get(controlId);
    if (existingControl) {
      existingControl.rows.push(rowIndex);
      existingControl.chainIds.push(chain.chainId);
      existingControl.policyCodes.add(chain.policy.code);
      if (isDrift) existingControl.status = 'drift';
    } else {
      controlMap.set(controlId, {
        id: controlId,
        chainId: chain.chainId,
        chainIds: [chain.chainId],
        policyCodes: new Set([chain.policy.code]),
        rows: [rowIndex],
        column: 0,
        row: rowIndex,
        type: 'control',
        code: chain.control.id,
        sourceTag: chain.control.framework || 'CMMC 2.0 L2',
        title: chain.control.title,
        description: chain.control.requirement,
        subtitle: chain.control.family,
        footerLeft: chain.control.family,
        status: isDrift ? 'drift' : 'verified',
        metadata: {
          framework: chain.control.framework,
          requirement: chain.control.requirement
        }
      });
    }

    const existingPolicy = policyMap.get(policyId);
    if (existingPolicy) {
      existingPolicy.rows.push(rowIndex);
      existingPolicy.chainIds.push(chain.chainId);
      existingPolicy.workItemKeys.add(chain.workItem.key);
      if (isDrift) existingPolicy.status = 'drift';
    } else {
      const policyPrefix = `${chain.policy.code}: `;
      const policyTitle = String(chain.policy.title || '');
      const cleanPolicyTitle = policyTitle.startsWith(policyPrefix)
        ? policyTitle.slice(policyPrefix.length)
        : policyTitle;
      policyMap.set(policyId, {
        id: policyId,
        chainId: chain.chainId,
        chainIds: [chain.chainId],
        workItemKeys: new Set([chain.workItem.key]),
        rows: [rowIndex],
        column: 1,
        row: rowIndex,
        type: 'policy',
        code: chain.policy.code,
        sourceTag: 'Confluence',
        title: cleanPolicyTitle,
        description: chain.policy.summary,
        subtitle: chain.policy.spaceKey ? `Confluence · ${chain.policy.spaceKey}` : 'Confluence Policy',
        footerLeft: chain.policy.spaceKey ? `Space ${chain.policy.spaceKey}` : 'Confluence',
        status: isDrift ? 'drift' : 'verified',
        url: chain.policy.url || null,
        metadata: {
          pageId: chain.policy.pageId,
          summary: chain.policy.summary,
          contributors: chain.policy.contributors || []
        }
      });
    }

    workItemNodes.push({
      id: workItemId,
      chainId: chain.chainId,
      chainIds: [chain.chainId],
      column: 2,
      row: rowIndex,
      type: 'workItem',
      code: chain.workItem.key,
      sourceTag: 'Jira',
      title: chain.workItem.summary,
      description: isDrift
        ? chain.driftReason
        : chain.evidence.rationale || chain.policy.summary,
      subtitle: `Jira · ${chain.workItem.status || 'Open'}`,
      footerLeft: chain.workItem.status || 'Open',
      footerRight:
        chain.linkSource === 'teamwork-graph' ? 'Teamwork Graph' : 'Jira link',
      status: isDrift ? 'drift' : 'verified',
      url: chain.workItem.url || null,
      metadata: {
        issueId: chain.workItem.issueId,
        assignee: chain.workItem.assignee || 'Unassigned',
        updated: chain.workItem.updated || null,
        linkSource: chain.linkSource || 'jira-remotelink',
        teamworkGraphIndexed: Boolean(chain.teamworkGraphIndexed),
        hydrationError: Boolean(chain.workItem.hydrationError)
      }
    });

    evidenceNodes.push({
      id: evidenceId,
      chainId: chain.chainId,
      chainIds: [chain.chainId],
      column: 3,
      row: rowIndex,
      type: 'evidence',
      code: isDrift ? 'DRIFT' : 'VERIFIED',
      sourceTag: isDrift ? 'Required gate' : 'Signed off',
      title: chain.evidence.gate,
      description: isDrift
        ? `Requires ${chain.evidence.gate} before release.`
        : chain.evidence.rationale || 'Compliance gate recorded.',
      subtitle: isDrift
        ? chain.evidence.gate
        : `Signed by ${chain.evidence.approver || 'Workspace User'}`,
      footerLeft: chain.evidence.approver || 'Awaiting review',
      footerRight: isDrift ? 'Missing' : 'Audit ready',
      status: isDrift ? 'drift' : 'verified',
      metadata: {
        requiredGate: chain.evidence.gate,
        approver: chain.evidence.approver || null,
        verifiedAt: chain.evidence.verifiedAt || null,
        rationale: chain.evidence.rationale || null,
        driftReason: chain.driftReason || null
      }
    });

    addEdge(controlId, policyId, chain.chainId, isDrift);
    addEdge(policyId, workItemId, chain.chainId, isDrift);
    addEdge(workItemId, evidenceId, chain.chainId, isDrift);
  });

  const controlNodes = Array.from(controlMap.values()).map((node) => {
    const minRow = Math.min(...node.rows);
    const maxRow = Math.max(...node.rows);
    const count = node.policyCodes.size;
    const { rows, policyCodes, ...rest } = node;
    return {
      ...rest,
      row: (minRow + maxRow) / 2,
      footerRight: `${count} ${count === 1 ? 'policy' : 'policies'} linked`
    };
  });

  const policyNodes = Array.from(policyMap.values()).map((node) => {
    const minRow = Math.min(...node.rows);
    const maxRow = Math.max(...node.rows);
    const count = node.workItemKeys.size;
    const { rows, workItemKeys, ...rest } = node;
    return {
      ...rest,
      row: (minRow + maxRow) / 2,
      footerRight: `${count} ${count === 1 ? 'work item' : 'work items'}`
    };
  });

  return {
    nodes: [...controlNodes, ...policyNodes, ...workItemNodes, ...evidenceNodes],
    edges: Array.from(edgeMap.values())
  };
}
