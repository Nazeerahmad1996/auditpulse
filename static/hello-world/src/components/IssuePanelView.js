import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  callBackend,
  isLocalPreview,
  navigateToGlobalPage,
  openExternalUrl,
  subscribeIssueChanged
} from '../apiClient';

function formatShortTimestamp(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatPolicyTitle(policy) {
  const code = String(policy?.code || '');
  const title = String(policy?.title || '');
  if (!title) return '';
  if (code && title.startsWith(`${code}: `)) {
    return title.slice(code.length + 2);
  }
  return title;
}

function formatDriftReason(chain) {
  const raw = String(
    chain?.driftReason || `${chain?.evidence?.gate || 'Approval'} required.`
  ).trim();
  const code = chain?.policy?.code;
  const controlId = chain?.control?.id;
  if (code && controlId) {
    const suffix = ` (${code}, ${controlId}).`;
    if (raw.endsWith(suffix)) {
      return `${raw.slice(0, -suffix.length)}.`;
    }
    const slashSuffix = ` for ${code} / ${controlId}.`;
    if (raw.endsWith(slashSuffix)) {
      return `${raw.slice(0, -slashSuffix.length)}.`;
    }
  }
  return raw;
}

export function IssuePanelView({ issueKey, globalPagePath }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyChainId, setBusyChainId] = useState(null);
  const [error, setError] = useState(null);
  const [warning, setWarning] = useState(null);
  const [data, setData] = useState(null);
  const [notesByChain, setNotesByChain] = useState({});

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const refreshTimersRef = useRef([]);

  const clearPendingRefreshes = useCallback(() => {
    refreshTimersRef.current.forEach((id) => clearTimeout(id));
    refreshTimersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPendingRefreshes();
    };
  }, [clearPendingRefreshes]);

  const loadCompliance = useCallback(
    async ({ silent = false, manual = false } = {}) => {
      const requestId = ++requestIdRef.current;
      if (!silent) {
        setLoading(true);
        setError(null);
      } else if (manual) {
        setRefreshing(true);
        setError(null);
      }

      try {
        const res = await callBackend('getIssueCompliance', {
          issueKey: issueKey || undefined
        });
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setData(res);
        setError(null);
      } catch (err) {
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setError(err?.message || 'Failed to load compliance status.');
      } finally {
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [issueKey]
  );

  useEffect(() => {
    loadCompliance();
  }, [loadCompliance]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    subscribeIssueChanged(() => {
      if (!active) return;
      clearPendingRefreshes();
      const quickTimer = setTimeout(() => {
        loadCompliance({ silent: true });
      }, 400);
      const followUpTimer = setTimeout(() => {
        loadCompliance({ silent: true });
      }, 2500);
      refreshTimersRef.current = [quickTimer, followUpTimer];
    })
      .then((unsub) => {
        if (!active) {
          unsub();
        } else {
          unsubscribe = unsub;
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      clearPendingRefreshes();
      unsubscribe();
    };
  }, [loadCompliance, clearPendingRefreshes]);

  const applyGraphUpdate = useCallback(
    (graph) => {
      if (!graph || !Array.isArray(graph.chains)) return;
      const targetKey = String(data?.issueKey || issueKey || '').trim().toUpperCase();
      if (!targetKey) return;
      const matched = graph.chains.filter(
        (c) => String(c.workItem?.key || '').toUpperCase() === targetKey
      );
      setData((prev) => ({
        ...(prev || {}),
        seeded: Boolean(graph.seeded),
        tracked: matched.length > 0,
        issueKey: targetKey,
        summary: graph.summary || prev?.summary || null,
        chains: matched
      }));
    },
    [data?.issueKey, issueKey]
  );

  async function handleResolve(event, chainId) {
    event.preventDefault();
    if (busyChainId) return;
    clearPendingRefreshes();
    const requestId = ++requestIdRef.current;
    setRefreshing(false);
    setBusyChainId(chainId);
    setError(null);
    setWarning(null);
    try {
      const rationale = notesByChain[chainId] || '';
      const res = await callBackend('resolveDrift', { chainId, rationale });
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      if (res?.jiraCommentWarning) {
        setWarning(res.jiraCommentWarning);
      }
      setNotesByChain((prev) => ({ ...prev, [chainId]: '' }));
      if (res?.graph) {
        applyGraphUpdate(res.graph);
      } else {
        await loadCompliance({ silent: true });
      }
    } catch (err) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setError(err?.message || 'Failed to record approval.');
      }
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setBusyChainId(null);
      }
    }
  }

  async function handleRevoke(chainId) {
    if (busyChainId) return;
    clearPendingRefreshes();
    const requestId = ++requestIdRef.current;
    setRefreshing(false);
    setBusyChainId(chainId);
    setError(null);
    setWarning(null);
    try {
      const res = await callBackend('simulateDrift', { chainId });
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      if (res?.graph) {
        applyGraphUpdate(res.graph);
      } else {
        await loadCompliance({ silent: true });
      }
    } catch (err) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setError(err?.message || 'Failed to revoke approval.');
      }
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setBusyChainId(null);
      }
    }
  }

  const resolvedGraphPath = data?.globalPagePath || globalPagePath || null;
  const canOpenGraph = Boolean(resolvedGraphPath || isLocalPreview());

  if (loading) {
    return (
      <div className="issue-panel">
        <div className="issue-panel-muted">Checking...</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="issue-panel">
        <div className="issue-panel-alert is-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="issue-panel-link"
            onClick={() => loadCompliance()}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data?.seeded) {
    return (
      <div className="issue-panel">
        <div className="issue-panel-empty-row">
          <span className="issue-panel-muted">No controls configured.</span>
          {canOpenGraph && (
            <button
              type="button"
              className="issue-panel-link"
              onClick={() => navigateToGlobalPage(resolvedGraphPath)}
            >
              Open AuditPulse ↗
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!data?.tracked || !Array.isArray(data.chains) || data.chains.length === 0) {
    return (
      <div className="issue-panel">
        <div className="issue-panel-empty-row">
          <span className="issue-panel-muted">
            Not linked to a CMMC 2.0 control.
          </span>
          {canOpenGraph && (
            <button
              type="button"
              className="issue-panel-link"
              onClick={() => navigateToGlobalPage(resolvedGraphPath)}
            >
              View graph ↗
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="issue-panel">
      {error && (
        <div className="issue-panel-alert is-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="issue-panel-link"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {warning && (
        <div className="issue-panel-alert is-warn">
          <span>{warning}</span>
          <button
            type="button"
            className="issue-panel-link"
            onClick={() => setWarning(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {data.chains.map((chain, index) => {
        const isDrift = chain.status === 'drift';
        const isBusy = busyChainId === chain.chainId;
        const verifiedTime = formatShortTimestamp(chain.evidence?.verifiedAt);
        const policyTitle = formatPolicyTitle(chain.policy);
        const hasSafePolicyUrl = /^https?:\/\//i.test(String(chain.policy?.url || ''));

        return (
          <section
            key={chain.chainId}
            className={`issue-panel-chain ${index > 0 ? 'has-divider' : ''}`}
          >
            <div className="issue-panel-head-block">
              <div className="issue-panel-head">
                <div className="issue-panel-head-left">
                  <span
                    className={`issue-panel-badge mono ${
                      isDrift ? 'is-drift' : 'is-verified'
                    }`}
                  >
                    <span className="issue-panel-dot" aria-hidden="true" />
                    {isDrift ? 'DRIFT' : 'VERIFIED'}
                  </span>
                  <span className="issue-panel-control mono">{chain.control?.id}</span>
                </div>

                {index === 0 && (
                  <div className="issue-panel-head-actions">
                    <button
                      type="button"
                      className="issue-panel-subtle-action"
                      disabled={refreshing || Boolean(busyChainId)}
                      onClick={() => loadCompliance({ silent: true, manual: true })}
                    >
                      {refreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                    {canOpenGraph && (
                      <>
                        <span className="issue-panel-sep" aria-hidden="true">·</span>
                        <button
                          type="button"
                          className="issue-panel-link"
                          onClick={() => navigateToGlobalPage(resolvedGraphPath)}
                        >
                          View graph ↗
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {chain.control?.title && (
                <div className="issue-panel-control-title">{chain.control.title}</div>
              )}
            </div>

            <div className="issue-panel-meta">
              <div className="issue-panel-row">
                <span className="issue-panel-label">Policy</span>
                <span className="issue-panel-value">
                  {hasSafePolicyUrl ? (
                    <button
                      type="button"
                      className="issue-panel-link"
                      onClick={() => openExternalUrl(chain.policy.url)}
                    >
                      <span className="mono">{chain.policy?.code}</span>
                      {policyTitle ? ` · ${policyTitle}` : ''}
                    </button>
                  ) : (
                    <span>
                      <span className="mono">{chain.policy?.code}</span>
                      {policyTitle ? ` · ${policyTitle}` : ''}
                    </span>
                  )}
                </span>
              </div>

              <div className="issue-panel-row">
                <span className="issue-panel-label">Gate</span>
                <span className="issue-panel-value">{chain.evidence?.gate}</span>
              </div>

              {!isDrift && chain.evidence?.approver && (
                <div className="issue-panel-row">
                  <span className="issue-panel-label">Approved by</span>
                  <span className="issue-panel-value">
                    {chain.evidence.approver}
                    {verifiedTime ? ` · ${verifiedTime}` : ''}
                  </span>
                </div>
              )}
            </div>

            {isDrift ? (
              <div className="issue-panel-drift-box">
                <p className="issue-panel-reason">{formatDriftReason(chain)}</p>
                <form
                  className="issue-panel-form"
                  onSubmit={(event) => handleResolve(event, chain.chainId)}
                >
                  <input
                    type="text"
                    className="issue-panel-input"
                    placeholder="Approval note (optional)"
                    value={notesByChain[chain.chainId] || ''}
                    disabled={Boolean(busyChainId)}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setNotesByChain((prev) => ({
                        ...prev,
                        [chain.chainId]: nextValue
                      }));
                    }}
                  />
                  <button
                    type="submit"
                    className="issue-panel-btn issue-panel-btn-primary"
                    disabled={Boolean(busyChainId)}
                  >
                    {isBusy ? 'Saving...' : 'Record approval'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="issue-panel-verified-foot">
                <span className="issue-panel-muted">
                  {chain.evidence?.rationale || ''}
                </span>
                <button
                  type="button"
                  className="issue-panel-revoke"
                  disabled={Boolean(busyChainId)}
                  onClick={() => handleRevoke(chain.chainId)}
                >
                  {isBusy ? 'Revoking...' : 'Revoke'}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
