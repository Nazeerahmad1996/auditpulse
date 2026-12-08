import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  AUDIT_CSV_HEADERS,
  buildAuditPacketCsv,
  buildMermaidGraph,
  computeSha256Hex,
  escapeCsvCell,
  extractSubstantiveChangedFields,
  sortChainsDeterministically,
  toMermaidId,
  toMermaidLabel
} from '../src/engine/compliancePure.mjs';

function makeChain(overrides = {}) {
  return {
    chainId: 'chain-ac-3-1-1-rbac',
    status: 'verified',
    driftReason: null,
    control: {
      id: 'AC.L2-3.1.1',
      title: 'Authorized Access Control',
      framework: 'CMMC 2.0 L2'
    },
    policy: {
      code: 'SEC-POL-01',
      title: 'SEC-POL-01: Access Control Policy',
      url: ''
    },
    workItem: {
      key: 'SEC-142',
      summary: 'Enforce RBAC checks on admin token endpoint',
      status: 'Done'
    },
    evidence: {
      gate: 'Security Lead Sign-Off',
      approver: 'Jane Doe',
      verifiedAt: '2026-12-05T10:00:00.000Z'
    },
    ...overrides
  };
}

describe('escapeCsvCell (OWASP CSV formula injection)', () => {
  it('neutralizes leading formula triggers without corrupting normal identifiers', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+1+1'), "'+1+1");
    assert.equal(escapeCsvCell('-1+1'), "'-1+1");
    assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
    assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
    assert.equal(escapeCsvCell('\r=1+1'), '"\'\r=1+1"');
    assert.equal(escapeCsvCell('\n=1+1'), '"\'\n=1+1"');
    assert.equal(escapeCsvCell('  =SUM("A1")'), '"\'  =SUM(""A1"")"');
    assert.equal(escapeCsvCell('\u00A0=1+1'), "'\u00A0=1+1");
    assert.equal(escapeCsvCell(-42), "'-42");
    assert.equal(escapeCsvCell(0), '0');
    assert.equal(escapeCsvCell(undefined), '');
    assert.equal(escapeCsvCell(null), '');

    // Formula containing both quotes and commas places prefix inside RFC 4180 quotes
    assert.equal(escapeCsvCell('=SUM("A1","B1")'), '"\'=SUM(""A1"",""B1"")"');

    // Normal Jira keys and CMMC IDs remain untouched
    assert.equal(escapeCsvCell('SEC-142'), 'SEC-142');
    assert.equal(escapeCsvCell('AC.L2-3.1.1'), 'AC.L2-3.1.1');
    assert.equal(escapeCsvCell('In Progress'), 'In Progress');
  });

  it('quotes cells containing commas, quotes, or newlines', () => {
    assert.equal(escapeCsvCell('Policy, v2'), '"Policy, v2"');
    assert.equal(escapeCsvCell('Say "verified"'), '"Say ""verified"""');
    assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
  });
});

describe('buildAuditPacketCsv & computeSha256Hex', () => {
  it('returns header-only CSV for empty input', () => {
    assert.equal(buildAuditPacketCsv([]), AUDIT_CSV_HEADERS.join(','));
  });

  it('produces identical CSV bytes and SHA-256 regardless of input chain order', () => {
    const chainA = makeChain({
      chainId: 'chain-a',
      control: { id: 'AC.L2-3.1.1', title: 'Access', framework: 'CMMC 2.0 L2' },
      policy: { code: 'SEC-POL-01', title: 'Policy 1', url: '' },
      workItem: { key: 'SEC-142', summary: 'RBAC', status: 'In Progress' },
      status: 'drift',
      driftReason: 'Missing sign-off'
    });
    const chainB = makeChain({
      chainId: 'chain-b',
      control: { id: 'AU.L2-3.3.1', title: 'Audit', framework: 'CMMC 2.0 L2' },
      policy: { code: 'SEC-POL-03', title: 'Policy 3', url: '' },
      workItem: { key: 'SEC-146', summary: 'Logs', status: 'Done' },
      status: 'verified'
    });
    const chainC = makeChain({
      chainId: 'chain-c',
      control: { id: 'AC.L2-3.1.1', title: 'Access', framework: 'CMMC 2.0 L2' },
      policy: { code: 'SEC-POL-01', title: 'Policy 1', url: '' },
      workItem: { key: 'SEC-143', summary: 'Scopes', status: 'Done' },
      status: 'verified'
    });

    const csv1 = buildAuditPacketCsv([chainB, chainC, chainA]);
    const csv2 = buildAuditPacketCsv([chainA, chainB, chainC]);

    assert.equal(csv1, csv2);
    assert.equal(csv1.startsWith('\uFEFF'), false);
    assert.equal(csv1.includes('\r\n'), false);

    const hash1 = computeSha256Hex(csv1);
    const hash2 = computeSha256Hex(csv2);
    assert.equal(hash1, hash2);
    assert.match(hash1, /^[a-f0-9]{64}$/);

    // Matches standard SHA-256 over raw UTF-8 bytes
    const expected = createHash('sha256').update(Buffer.from(csv1, 'utf8')).digest('hex');
    assert.equal(hash1, expected);

    // 1-byte tamper changes digest
    const tampered = csv1.replace('SEC-142', 'SEC-149');
    assert.notEqual(computeSha256Hex(tampered), hash1);
  });

  it('fails closed when chain status is missing or unknown', () => {
    const unknownStatusChain = makeChain({ status: undefined });
    const csv = buildAuditPacketCsv([unknownStatusChain]);
    const dataRow = csv.split('\n')[1];
    assert.match(dataRow, /,DRIFT,/);
  });

  it('does not mutate the input array when sorting', () => {
    const input = [
      makeChain({ chainId: 'b', control: { id: 'CM.L2-3.4.2' } }),
      makeChain({ chainId: 'a', control: { id: 'AC.L2-3.1.1' } })
    ];
    const sorted = sortChainsDeterministically(input);
    assert.equal(input[0].chainId, 'b');
    assert.equal(sorted[0].chainId, 'a');
  });
});

describe('Mermaid graph sanitization & deduplication', () => {
  it('sanitizes node IDs and labels and deduplicates shared control-to-policy edges', () => {
    assert.equal(toMermaidId('C', 'AC.L2-3.1.1'), 'C_AC_L2_3_1_1');
    assert.equal(toMermaidId('C', 'end'), 'C_end');
    assert.equal(toMermaidId('W', '123-abc'), 'W_123_abc');
    assert.equal(
      toMermaidLabel('Gate "A" <prod> | v1\nline2'),
      'Gate #quot;A#quot; &lt;prod&gt; / v1 line2'
    );

    const chain1 = makeChain({ chainId: 'c1', workItem: { key: 'SEC-142' } });
    const chain2 = makeChain({ chainId: 'c2', workItem: { key: 'SEC-143' } });
    const mermaid = buildMermaidGraph([chain1, chain2]);

    const sharedEdge = 'C_AC_L2_3_1_1["AC.L2-3.1.1"] --> P_SEC_POL_01["SEC-POL-01"]';
    const occurrences = mermaid.split(sharedEdge).length - 1;
    assert.equal(occurrences, 1);
  });
});

describe('extractSubstantiveChangedFields', () => {
  it('keeps substantive Jira fields and ignores noise and malformed entries', () => {
    const result = extractSubstantiveChangedFields([
      null,
      {},
      { field: 123 },
      { field: 'Comment' },
      { field: 'Assignee' },
      { field: 'Status' },
      { field: 'description' },
      { field: 'STATUS' },
      { field: 'priority' },
      { field: 'labels' }
    ]);
    assert.deepEqual(result, ['status', 'description', 'labels']);
    assert.deepEqual(extractSubstantiveChangedFields([]), []);
    assert.deepEqual(extractSubstantiveChangedFields(null), []);
  });
});
