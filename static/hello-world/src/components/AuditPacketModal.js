import React, { useEffect, useRef, useState } from 'react';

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

export function AuditPacketModal({ packet, chains, onClose }) {
  const [copyState, setCopyState] = useState('idle');
  const copyTimerRef = useRef(null);

  useEffect(() => {
    if (!packet) {
      setCopyState('idle');
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      setCopyState('idle');
    };
  }, [packet, onClose]);

  if (!packet) return null;

  async function handleCopyCsv() {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(packet.csv);
        success = true;
      } else {
        success = copyWithFallback(packet.csv);
      }
    } catch {
      success = copyWithFallback(packet.csv);
    }

    setCopyState(success ? 'copied' : 'failed');
    copyTimerRef.current = setTimeout(() => setCopyState('idle'), 1800);
  }

  function handleDownloadCsv() {
    const blob = new Blob([packet.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', packet.filename || 'auditpulse-packet.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const packetChains = Array.isArray(packet.chains) ? packet.chains : chains;
  const totalChains = packet.summary?.totalChains ?? packetChains.length;
  const totalControls =
    packet.summary?.totalControls ?? new Set(packetChains.map((c) => c.control.id)).size;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-packet-modal-title"
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="inspector-kicker">
              Full audit packet · {totalControls} {totalControls === 1 ? 'control' : 'controls'} ·{' '}
              {totalChains} {totalChains === 1 ? 'chain' : 'chains'}
            </div>
            <h2 id="audit-packet-modal-title" className="modal-title">
              CMMC 2.0 traceability matrix
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <div className="modal-meta-bar">
          <span>
            Verified: <strong className="mono">{packet.summary?.verifiedCount ?? 0}</strong> /{' '}
            <strong className="mono">{totalChains}</strong>
          </span>
          <span>
            Drift: <strong className="mono">{packet.summary?.driftCount ?? 0}</strong>
          </span>
          <span className="mono">{packet.filename}</span>
        </div>

        <div className="modal-table-wrap">
          <table className="packet-table">
            <thead>
              <tr>
                <th>Control</th>
                <th>Policy</th>
                <th>Work item</th>
                <th>Status</th>
                <th>Approver</th>
              </tr>
            </thead>
            <tbody>
              {packetChains.map((chain) => (
                <tr key={chain.chainId}>
                  <td className="mono">{chain.control.id}</td>
                  <td className="mono">{chain.policy.code}</td>
                  <td className="mono">{chain.workItem.key}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        chain.status === 'drift' ? 'pill-drift' : 'pill-verified'
                      }`}
                    >
                      {chain.status === 'drift' ? 'Drift' : 'Verified'}
                    </span>
                  </td>
                  <td>{chain.evidence.approver || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={handleCopyCsv}>
            {copyState === 'copied'
              ? 'Copied CSV'
              : copyState === 'failed'
              ? 'Copy failed'
              : 'Copy CSV'}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownloadCsv}>
            Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}
