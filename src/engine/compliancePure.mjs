import { createHash } from 'node:crypto';

export const SUBSTANTIVE_FIELDS = new Set(['status', 'description', 'summary', 'labels']);

export const AUDIT_CSV_HEADERS = [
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

function compareStrings(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function extractSubstantiveChangedFields(changelogItems) {
  const items = Array.isArray(changelogItems) ? changelogItems : [];
  const fields = items
    .map((item) => String(item?.field || '').toLowerCase())
    .filter((field) => SUBSTANTIVE_FIELDS.has(field));
  return Array.from(new Set(fields));
}

export function escapeCsvCell(value) {
  let str = value == null ? '' : String(value);
  if (/^\s*[=+\-@]/.test(str) || /^[\t\r\n]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sortChainsDeterministically(chains) {
  if (!Array.isArray(chains)) return [];
  return [...chains].sort(
    (a, b) =>
      compareStrings(a?.control?.id, b?.control?.id) ||
      compareStrings(a?.policy?.code, b?.policy?.code) ||
      compareStrings(a?.workItem?.key, b?.workItem?.key) ||
      compareStrings(a?.chainId, b?.chainId)
  );
}

export function buildAuditPacketCsv(chains) {
  const sorted = sortChainsDeterministically(chains);
  const rows = sorted.map((chain) => [
    chain?.control?.id || '',
    chain?.control?.title || '',
    chain?.control?.framework || '',
    chain?.policy?.code || '',
    chain?.policy?.title || '',
    chain?.policy?.url || '',
    chain?.workItem?.key || '',
    chain?.workItem?.summary || '',
    chain?.workItem?.status || '',
    chain?.status === 'verified' ? 'VERIFIED' : 'DRIFT',
    chain?.evidence?.gate || '',
    chain?.evidence?.approver || '',
    chain?.evidence?.verifiedAt || '',
    chain?.driftReason || ''
  ]);

  return [
    AUDIT_CSV_HEADERS.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ].join('\n');
}

export function computeSha256Hex(utf8Text) {
  return createHash('sha256')
    .update(String(utf8Text ?? ''), 'utf8')
    .digest('hex');
}

export function toMermaidId(prefix, raw) {
  return `${prefix}_${String(raw || 'node').replace(/[^A-Za-z0-9_]/g, '_')}`;
}

export function toMermaidLabel(text) {
  return String(text || '')
    .replace(/\r?\n/g, ' ')
    .replace(/"/g, '#quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '/')
    .trim();
}

export function buildMermaidGraph(chains) {
  const lines = ['flowchart LR'];
  const seenEdges = new Set();
  (chains || []).forEach((chain) => {
    const tag = chain.status === 'verified' ? 'VERIFIED' : 'DRIFT';
    const cId = toMermaidId('C', chain.control?.id);
    const pId = toMermaidId('P', chain.policy?.code);
    const wId = toMermaidId('W', chain.workItem?.key);
    const eId = toMermaidId('E', chain.chainId);
    const segments = [
      `${cId}["${toMermaidLabel(chain.control?.id)}"] --> ${pId}["${toMermaidLabel(chain.policy?.code)}"]`,
      `${pId}["${toMermaidLabel(chain.policy?.code)}"] --> ${wId}["${toMermaidLabel(chain.workItem?.key)}"]`,
      `${wId}["${toMermaidLabel(chain.workItem?.key)}"] --> ${eId}["${toMermaidLabel(`${tag}: ${chain.evidence?.gate || ''}`)}"]`
    ];
    segments.forEach((seg) => {
      if (!seenEdges.has(seg)) {
        seenEdges.add(seg);
        lines.push(`  ${seg}`);
      }
    });
  });
  return lines.join('\n');
}
