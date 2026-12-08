import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildBranchingGraph } from '../static/hello-world/src/graphLayout.js';

function makeGraphChain({
  chainId,
  controlId,
  policyCode,
  issueKey,
  status = 'verified',
  gate = 'Security Lead Sign-Off'
}) {
  return {
    chainId,
    status,
    driftReason: status === 'drift' ? `Missing ${gate}` : null,
    linkSource: 'teamwork-graph',
    teamworkGraphIndexed: true,
    control: {
      id: controlId,
      framework: 'CMMC 2.0 L2',
      family: 'Access Control',
      title: `Control ${controlId}`,
      requirement: 'Requirement text'
    },
    policy: {
      code: policyCode,
      pageId: `page-${policyCode}`,
      spaceKey: 'SECPOL',
      title: `${policyCode}: Policy Title`,
      summary: 'Policy summary',
      url: ''
    },
    workItem: {
      issueId: `id-${issueKey}`,
      key: issueKey,
      summary: `Work for ${issueKey}`,
      status: status === 'drift' ? 'In Progress' : 'Done',
      assignee: 'Owner',
      url: ''
    },
    evidence: {
      gate,
      approver: status === 'verified' ? 'Reviewer' : null,
      verifiedAt: status === 'verified' ? '2026-12-05T10:00:00.000Z' : null,
      rationale: status === 'verified' ? 'Baseline check.' : null
    }
  };
}

describe('buildBranchingGraph', () => {
  it('returns empty graph for empty or invalid input', () => {
    assert.deepEqual(buildBranchingGraph([]), { nodes: [], edges: [] });
    assert.deepEqual(buildBranchingGraph(null), { nodes: [], edges: [] });
  });

  it('deduplicates 3 controls -> 4 policies -> 5 work items -> 5 gates and propagates drift', () => {
    const chains = [
      makeGraphChain({ chainId: 'c1', controlId: 'AC.L2-3.1.1', policyCode: 'SEC-POL-01', issueKey: 'SEC-142', status: 'drift' }),
      makeGraphChain({ chainId: 'c2', controlId: 'AC.L2-3.1.1', policyCode: 'SEC-POL-01', issueKey: 'SEC-143', status: 'verified' }),
      makeGraphChain({ chainId: 'c3', controlId: 'AC.L2-3.1.1', policyCode: 'SEC-POL-04', issueKey: 'SEC-144', status: 'verified' }),
      makeGraphChain({ chainId: 'c4', controlId: 'CM.L2-3.4.2', policyCode: 'SEC-POL-02', issueKey: 'SEC-145', status: 'verified' }),
      makeGraphChain({ chainId: 'c5', controlId: 'AU.L2-3.3.1', policyCode: 'SEC-POL-03', issueKey: 'SEC-146', status: 'verified' })
    ];

    const { nodes, edges } = buildBranchingGraph(chains);

    const byType = (t) => nodes.filter((n) => n.type === t);
    assert.equal(byType('control').length, 3);
    assert.equal(byType('policy').length, 4);
    assert.equal(byType('workItem').length, 5);
    assert.equal(byType('evidence').length, 5);
    assert.equal(nodes.length, 17);

    // Every node has finite column/row and every edge references existing nodes
    const nodeIds = new Set(nodes.map((n) => n.id));
    for (const node of nodes) {
      assert.ok(Number.isFinite(node.column));
      assert.ok(Number.isFinite(node.row));
    }
    for (const edge of edges) {
      assert.ok(nodeIds.has(edge.from));
      assert.ok(nodeIds.has(edge.to));
    }

    const acControl = nodes.find((n) => n.id === 'control:AC.L2-3.1.1');
    const auControl = nodes.find((n) => n.id === 'control:AU.L2-3.3.1');
    const pol1 = nodes.find((n) => n.id === 'policy:SEC-POL-01');
    const pol4 = nodes.find((n) => n.id === 'policy:SEC-POL-04');

    assert.equal(acControl.status, 'drift');
    assert.equal(acControl.footerRight, '2 policies linked');
    assert.equal(auControl.status, 'verified');
    assert.equal(pol1.status, 'drift');
    assert.equal(pol1.footerRight, '2 work items');
    assert.equal(pol4.status, 'verified');

    const sharedEdge = edges.find((e) => e.id === 'control:AC.L2-3.1.1->policy:SEC-POL-01');
    assert.ok(sharedEdge);
    assert.equal(sharedEdge.status, 'drift');
    assert.deepEqual(sharedEdge.chainIds, ['c1', 'c2']);
  });

  it('preserves drift status regardless of chain ordering', () => {
    const verifiedFirst = [
      makeGraphChain({ chainId: 'c-ok', controlId: 'AC.L2-3.1.1', policyCode: 'SEC-POL-01', issueKey: 'SEC-101', status: 'verified' }),
      makeGraphChain({ chainId: 'c-drift', controlId: 'AC.L2-3.1.1', policyCode: 'SEC-POL-01', issueKey: 'SEC-102', status: 'drift' })
    ];
    const driftFirst = [verifiedFirst[1], verifiedFirst[0]];

    for (const input of [verifiedFirst, driftFirst]) {
      const { nodes, edges } = buildBranchingGraph(input);
      assert.equal(nodes.find((n) => n.id === 'control:AC.L2-3.1.1').status, 'drift');
      assert.equal(nodes.find((n) => n.id === 'policy:SEC-POL-01').status, 'drift');
      assert.equal(
        edges.find((e) => e.id === 'control:AC.L2-3.1.1->policy:SEC-POL-01').status,
        'drift'
      );
    }
  });
});
