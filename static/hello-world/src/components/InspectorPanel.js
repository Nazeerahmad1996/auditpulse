import React, { useEffect, useRef, useState } from 'react';
import { openExternalUrl } from '../apiClient';

function copyWithFallback(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return copyWithFallback(text);
  } catch {
    return copyWithFallback(text);
  }
}

function formatRelativeOrDate(iso) {
  if (!iso) return '—';
  try {
    const dt = new Date(iso);
    if (!Number.isFinite(dt.getTime())) return iso;
    const diffMs = Math.max(0, Date.now() - dt.getTime());
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return dt.toLocaleDateString(undefined, { month: 'short', day: '2-digit' });
  } catch {
    return iso;
  }
}

function formatNodeTypeLabel(type) {
  if (type === 'workItem') return 'Work item';
  if (type === 'policy') return 'Policy';
  if (type === 'control') return 'Control';
  if (type === 'evidence') return 'Evidence';
  return 'Node';
}

function getJiraStatusVariant(status) {
  const s = String(status || '').toLowerCase();
  if (s.includes('done') || s.includes('verified') || s.includes('approved') || s.includes('closed')) {
    return 'status-chip-done';
  }
  if (s.includes('progress') || s.includes('review')) {
    return 'status-chip-progress';
  }
  return 'status-chip-todo';
}

export function InspectorPanel({
  selectedNode,
  selectedChains,
  busyAction,
  onSelectNode,
  onClose,
  onResolveDrift,
  onSimulateDrift
}) {
  const [rationale, setRationale] = useState('');
  const [showMcpPreview, setShowMcpPreview] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const copyTimerRef = useRef(null);

  const chains = Array.isArray(selectedChains) ? selectedChains : [];
  const primaryChain = chains[0] || null;
  const activeSelectionKey = selectedNode ? selectedNode.id : null;

  useEffect(() => {
    setRationale('');
    setCopiedField(null);
  }, [activeSelectionKey]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyValue(fieldKey, value) {
    if (!value) return;
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    const ok = await copyTextToClipboard(String(value));
    if (ok) {
      setCopiedField(fieldKey);
      copyTimerRef.current = setTimeout(() => setCopiedField(null), 1500);
    }
  }

  if (!selectedNode || !primaryChain) {
    return (
      <aside className="inspector-panel">
        <div className="inspector-empty">
          <div className="inspector-kicker">Inspector</div>
          <p className="inspector-empty-text">
            Select a node to inspect its chain or record an approval.
          </p>
        </div>
      </aside>
    );
  }

  const isMultiBranch = chains.length > 1;
  const isDrift = isMultiBranch
    ? chains.some((c) => c.status === 'drift')
    : primaryChain.status === 'drift';

  const externalLink =
    selectedNode.type === 'policy'
      ? { label: 'Confluence', url: primaryChain.policy.url }
      : selectedNode.type === 'workItem'
      ? { label: 'Jira', url: primaryChain.workItem.url }
      : null;

  if (isMultiBranch) {
    const driftedBranches = chains.filter((c) => c.status === 'drift');
    const isPolicyNode = selectedNode.type === 'policy';
    const mcpMultiPayload = isPolicyNode
      ? {
          tool: 'check-compliance-drift',
          arguments: {},
          result: {
            policyCode: primaryChain.policy.code,
            controlId: primaryChain.control.id,
            status: isDrift ? 'DRIFT' : 'VERIFIED',
            workItemCount: chains.length,
            driftCount: driftedBranches.length,
            workItems: chains.map((c) => ({
              issueKey: c.workItem.key,
              status: c.status === 'drift' ? 'DRIFT' : 'VERIFIED',
              requiredGate: c.evidence.gate
            }))
          }
        }
      : {
          tool: 'get-control-evidence',
          arguments: { controlId: primaryChain.control.id },
          result: {
            controlId: primaryChain.control.id,
            status: isDrift ? 'DRIFT' : 'VERIFIED',
            branchCount: chains.length,
            driftCount: driftedBranches.length,
            workItems: chains.map((c) => ({
              policyCode: c.policy.code,
              issueKey: c.workItem.key,
              status: c.status === 'drift' ? 'DRIFT' : 'VERIFIED',
              requiredGate: c.evidence.gate
            }))
          }
        };

    return (
      <aside className="inspector-panel">
        <div className="inspector-topbar">
          <div className="inspector-breadcrumb">
            <span>{formatNodeTypeLabel(selectedNode.type)}</span>
            <span className="crumb-sep">/</span>
            <span className="crumb-code mono">{selectedNode.code}</span>
            <button
              type="button"
              className={`copy-chip-btn mono ${copiedField === 'multi-code' ? 'is-copied' : ''}`}
              onClick={() => handleCopyValue('multi-code', selectedNode.code)}
              aria-label={`Copy ${selectedNode.code}`}
              title={`Copy ${selectedNode.code}`}
            >
              {copiedField === 'multi-code' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="inspector-topbar-actions">
            {externalLink?.url && (
              <button
                type="button"
                className="inspector-icon-link"
                onClick={() => openExternalUrl(externalLink.url)}
              >
                {externalLink.label} ↗
              </button>
            )}
            <button
              type="button"
              className="inspector-close-btn"
              onClick={onClose}
              aria-label="Close inspector"
            >
              ×
            </button>
          </div>
        </div>

        <div className={`inspector-status-banner ${isDrift ? 'status-banner-drift' : 'status-banner-verified'}`}>
          <span className="status-banner-left">
            <span className={`status-dot ${isDrift ? 'dot-drift' : 'dot-verified'}`} />
            {isDrift ? 'Drift detected' : 'All branches verified'}
          </span>
          <span className="status-banner-right mono">
            {isDrift ? `${driftedBranches.length}/${chains.length} drift` : `${chains.length} verified`}
          </span>
        </div>

        <h2 className="inspector-title">{selectedNode.title}</h2>

        <div className="inspector-section">
          <div className="section-label">Work items ({chains.length})</div>
          <div className="branch-list">
            {chains.map((chain) => {
              const branchDrift = chain.status === 'drift';
              return (
                <button
                  key={chain.chainId}
                  type="button"
                  className="branch-row"
                  onClick={() => onSelectNode(`workItem:${chain.workItem.key}`)}
                >
                  <div className="branch-row-top">
                    <span className="mono branch-key">{chain.workItem.key}</span>
                    <span
                      className={`status-dot ${branchDrift ? 'dot-drift' : 'dot-verified'}`}
                      title={branchDrift ? 'Drift' : 'Verified'}
                    />
                  </div>
                  <div className="branch-row-sub">
                    {branchDrift ? `Missing ${chain.evidence.gate}` : chain.workItem.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="inspector-section">
          <div className="section-header-row">
            <span className="section-label">CMMC requirement</span>
            <span className="mono req-badge">{primaryChain.control.framework}</span>
          </div>
          <div className="requirement-quote">{primaryChain.control.requirement}</div>
        </div>

        <div className="inspector-section">
          <button
            type="button"
            className="disclosure-btn"
            onClick={() => setShowMcpPreview((v) => !v)}
            aria-expanded={showMcpPreview}
          >
            <span>MCP payload</span>
            <span className="mono">{showMcpPreview ? '−' : '+'}</span>
          </button>
          {showMcpPreview && (
            <pre className="code-block">{JSON.stringify(mcpMultiPayload, null, 2)}</pre>
          )}
        </div>
      </aside>
    );
  }

  const selectedChain = primaryChain;

  const isControlNode = selectedNode.type === 'control';
  const mcpPayload = isControlNode
    ? {
        tool: 'get-control-evidence',
        arguments: { controlId: selectedChain.control.id },
        result: {
          controlId: selectedChain.control.id,
          policyCode: selectedChain.policy.code,
          issueKey: selectedChain.workItem.key,
          status: isDrift ? 'DRIFT' : 'VERIFIED',
          requiredGate: selectedChain.evidence.gate,
          driftReason: selectedChain.driftReason || null,
          approver: selectedChain.evidence.approver || null,
          verifiedAt: selectedChain.evidence.verifiedAt || null
        }
      }
    : {
        tool: 'check-compliance-drift',
        arguments: { issueKey: selectedChain.workItem.key },
        result: {
          controlId: selectedChain.control.id,
          policyCode: selectedChain.policy.code,
          issueKey: selectedChain.workItem.key,
          status: isDrift ? 'DRIFT' : 'VERIFIED',
          requiredGate: selectedChain.evidence.gate,
          driftReason: selectedChain.driftReason || null,
          approver: selectedChain.evidence.approver || null,
          verifiedAt: selectedChain.evidence.verifiedAt || null
        }
      };

  async function handleApproveSubmit(event) {
    event.preventDefault();
    const ok = await onResolveDrift(selectedChain.chainId, rationale);
    if (ok) {
      setRationale('');
    }
  }

  const trailSteps = [
    { id: `control:${selectedChain.control.id}`, label: selectedChain.control.id },
    { id: `policy:${selectedChain.policy.code}`, label: selectedChain.policy.code },
    { id: `workItem:${selectedChain.workItem.key}`, label: selectedChain.workItem.key },
    {
      id: `evidence:${selectedChain.chainId}`,
      label: isDrift ? 'Missing' : 'Verified',
      isDrift
    }
  ];

  const statusChipClass = getJiraStatusVariant(selectedChain.workItem.status);

  return (
    <aside className="inspector-panel">
      <div className="inspector-topbar">
        <div className="inspector-breadcrumb">
          <span>{formatNodeTypeLabel(selectedNode.type)}</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-code mono">{selectedNode.code}</span>
        </div>
        <div className="inspector-topbar-actions">
          {externalLink?.url && (
            <button
              type="button"
              className="inspector-icon-link"
              onClick={() => openExternalUrl(externalLink.url)}
            >
              {externalLink.label} ↗
            </button>
          )}
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="Close inspector"
          >
            ×
          </button>
        </div>
      </div>

      <div className={`inspector-status-banner ${isDrift ? 'status-banner-drift' : 'status-banner-verified'}`}>
        <span className="status-banner-left">
          <span className={`status-dot ${isDrift ? 'dot-drift' : 'dot-verified'}`} />
          {isDrift ? 'Drift detected' : 'Verified'}
        </span>
        <span className="status-banner-right mono">
          {isDrift
            ? `Updated ${formatRelativeOrDate(selectedChain.workItem.updated)}`
            : formatRelativeOrDate(selectedChain.evidence.verifiedAt)}
        </span>
      </div>

      <h2 className="inspector-title">{selectedNode.title}</h2>

      <div className="chain-trail-box">
        <div className="section-label">Compliance chain trail</div>
        <div className="chain-trail-pills">
          {trailSteps.map((step, idx) => (
            <React.Fragment key={step.id}>
              <button
                type="button"
                className={`trail-pill mono ${
                  selectedNode.id === step.id ? 'trail-pill-active' : ''
                } ${step.isDrift ? 'trail-pill-drift' : ''}`}
                onClick={() => onSelectNode(step.id)}
              >
                {step.label}
              </button>
              {idx < trailSteps.length - 1 && <span className="trail-arrow">→</span>}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="inspector-section">
        <div className="section-label">Chain metadata</div>
        <div className="meta-table">
          <div className="meta-row">
            <span className="meta-key">Control</span>
            <span className="meta-val meta-val-inline">
              <span className="mono">{selectedChain.control.id}</span>
              <button
                type="button"
                className={`copy-chip-btn mono ${copiedField === 'control' ? 'is-copied' : ''}`}
                onClick={() => handleCopyValue('control', selectedChain.control.id)}
                aria-label={`Copy control ID ${selectedChain.control.id}`}
                title={`Copy ${selectedChain.control.id}`}
              >
                {copiedField === 'control' ? 'Copied' : 'Copy'}
              </button>
            </span>
          </div>
          <div className="meta-row">
            <span className="meta-key">Policy</span>
            <span className="meta-val meta-val-inline">
              {selectedChain.policy.url ? (
                <button
                  type="button"
                  className="inline-link-btn mono"
                  onClick={() => openExternalUrl(selectedChain.policy.url)}
                >
                  {selectedChain.policy.code} ↗
                </button>
              ) : (
                <span className="mono">{selectedChain.policy.code}</span>
              )}
              <button
                type="button"
                className={`copy-chip-btn mono ${copiedField === 'policy' ? 'is-copied' : ''}`}
                onClick={() => handleCopyValue('policy', selectedChain.policy.code)}
                aria-label={`Copy policy code ${selectedChain.policy.code}`}
                title={`Copy ${selectedChain.policy.code}`}
              >
                {copiedField === 'policy' ? 'Copied' : 'Copy'}
              </button>
            </span>
          </div>
          <div className="meta-row">
            <span className="meta-key">Work item</span>
            <span className="meta-val meta-val-inline">
              {selectedChain.workItem.url ? (
                <button
                  type="button"
                  className="inline-link-btn mono"
                  onClick={() => openExternalUrl(selectedChain.workItem.url)}
                >
                  {selectedChain.workItem.key} ↗
                </button>
              ) : (
                <span className="mono">{selectedChain.workItem.key}</span>
              )}
              <button
                type="button"
                className={`copy-chip-btn mono ${copiedField === 'workItem' ? 'is-copied' : ''}`}
                onClick={() => handleCopyValue('workItem', selectedChain.workItem.key)}
                aria-label={`Copy work item key ${selectedChain.workItem.key}`}
                title={`Copy ${selectedChain.workItem.key}`}
              >
                {copiedField === 'workItem' ? 'Copied' : 'Copy'}
              </button>
            </span>
          </div>
          <div className="meta-row">
            <span className="meta-key">Jira status</span>
            <span className="meta-val">
              <span className={`jira-status-chip ${statusChipClass}`}>
                {selectedChain.workItem.status || 'Open'}
              </span>
            </span>
          </div>
          <div className="meta-row">
            <span className="meta-key">Required gate</span>
            <span className="meta-val">{selectedChain.evidence.gate}</span>
          </div>
          <div className="meta-row">
            <span className="meta-key">Link source</span>
            <span
              className={`meta-val mono ${
                selectedChain.linkSource === 'teamwork-graph' ? 'meta-val-twg' : ''
              }`}
            >
              {selectedChain.linkSource === 'teamwork-graph' ? 'Teamwork Graph' : 'Jira link'}
            </span>
          </div>
          {selectedChain.policy.contributors && selectedChain.policy.contributors.length > 0 && (
            <div className="meta-row">
              <span className="meta-key">Policy editors</span>
              <span className="meta-val">
                {selectedChain.policy.contributors.length > 3
                  ? `${selectedChain.policy.contributors.slice(0, 3).join(', ')} +${
                      selectedChain.policy.contributors.length - 3
                    }`
                  : selectedChain.policy.contributors.join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="inspector-section">
        <div className="section-header-row">
          <span className="section-label">CMMC requirement</span>
          <span className="mono req-badge">{selectedChain.control.framework}</span>
        </div>
        <div className="requirement-quote">{selectedChain.control.requirement}</div>
      </div>

      <div className="inspector-section">
        <div className="section-label">Approval gate</div>
        {isDrift ? (
          <div className="finding-card finding-drift">
            <div className="finding-heading">Approval missing</div>
            <p className="finding-body">{selectedChain.driftReason}</p>
            <form onSubmit={handleApproveSubmit} className="resolve-form">
              <label htmlFor="approval-rationale" className="field-label">
                Approval note or PR link (optional)
              </label>
              <input
                id="approval-rationale"
                type="text"
                className="text-input"
                placeholder="e.g. Security lead sign-off in PR #142"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                disabled={busyAction === 'resolve'}
              />
              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={busyAction === 'resolve'}
              >
                {busyAction === 'resolve' ? 'Recording approval...' : 'Resolve drift'}
              </button>
              <div className="finding-footnote">
                Posts a timestamped approval comment to Jira and updates the audit packet.
              </div>
            </form>
          </div>
        ) : (
          <div className="finding-card finding-verified">
            <div className="finding-heading">Approved</div>
            <p className="finding-body">
              {selectedChain.evidence.rationale || 'Compliance gate recorded.'}
            </p>
            <div className="evidence-stamp">
              <span>{selectedChain.evidence.approver || 'Workspace User'}</span>
              <span className="mono">{formatRelativeOrDate(selectedChain.evidence.verifiedAt)}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              disabled={busyAction === 'simulate'}
              onClick={() => onSimulateDrift(selectedChain.chainId)}
            >
              {busyAction === 'simulate' ? 'Updating...' : 'Revoke approval'}
            </button>
          </div>
        )}
      </div>

      <div className="inspector-section">
        <button
          type="button"
          className="disclosure-btn"
          onClick={() => setShowMcpPreview((v) => !v)}
          aria-expanded={showMcpPreview}
        >
          <span>MCP payload</span>
          <span className="mono">{showMcpPreview ? '−' : '+'}</span>
        </button>
        {showMcpPreview && (
          <pre className="code-block">{JSON.stringify(mcpPayload, null, 2)}</pre>
        )}
      </div>
    </aside>
  );
}
