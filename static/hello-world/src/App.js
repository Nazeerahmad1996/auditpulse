import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { callBackend, getAppContext, isLocalPreview } from './apiClient';
import { AuditPacketModal } from './components/AuditPacketModal';
import { BrandLogo } from './components/BrandLogo';
import { EvidenceGraph } from './components/EvidenceGraph';
import { InspectorPanel } from './components/InspectorPanel';
import { IssuePanelView } from './components/IssuePanelView';
import { buildBranchingGraph } from './graphLayout';
import './styles.css';

function GlobalGraphApp() {
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(null);
  const [error, setError] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedSpace, setSelectedSpace] = useState('');
  const [graph, setGraph] = useState(null);
  const [filterMode, setFilterMode] = useState('all');
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [positions, setPositions] = useState({});
  const [auditPacket, setAuditPacket] = useState(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      const qs = new URLSearchParams(window.location.search).get('theme');
      if (qs === 'dark' || qs === 'light') return qs;
      const saved = window.localStorage.getItem('auditpulse:theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const contextMenuRef = useRef(null);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('auditpulse:theme', next);
      } catch {
        // Ignore storage restrictions inside sandboxed iframes
      }
      return next;
    });
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextMenuOpen(false);
    setConfirmingReset(false);
  }, []);

  useEffect(() => {
    if (!contextMenuOpen) return undefined;

    function handleMouseDown(event) {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target)) {
        closeContextMenu();
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeContextMenu();
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenuOpen, closeContextMenu]);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ctx = await callBackend('getBootstrapContext');
      setProjects(ctx.projects || []);
      setSpaces(ctx.spaces || []);
      setWarnings([...(ctx.warnings || []), ...(ctx.graph?.warnings || [])]);
      if (ctx.projects?.length > 0) {
        setSelectedProject((prev) => prev || ctx.projects[0].key);
      }
      if (ctx.spaces?.length > 0) {
        setSelectedSpace((prev) => prev || ctx.spaces[0].id);
      }
      setGraph(ctx.graph || null);

      const initialNodes = buildBranchingGraph(ctx.graph?.chains || []).nodes;
      const firstDriftNode = initialNodes.find(
        (n) => n.status === 'drift' && n.type === 'evidence'
      );
      if (firstDriftNode) {
        setSelectedNodeId(firstDriftNode.id);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  async function handleSeedDemo() {
    setBusyAction('seed');
    setError(null);
    try {
      const nextGraph = await callBackend('seedDemoScenario', {
        projectKey: selectedProject || undefined,
        spaceId: selectedSpace || undefined
      });
      setGraph(nextGraph);
      setWarnings(nextGraph.warnings || []);
      setPositions({});
      const seededNodes = buildBranchingGraph(nextGraph?.chains || []).nodes;
      const firstDriftNode = seededNodes.find(
        (n) => n.status === 'drift' && n.type === 'evidence'
      );
      setSelectedNodeId(firstDriftNode ? firstDriftNode.id : seededNodes[0]?.id || null);
    } catch (err) {
      setError(err?.message || 'Failed to load CMMC 2.0 demo.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRefresh() {
    setBusyAction('refresh');
    setError(null);
    try {
      const nextGraph = await callBackend('getGraphState');
      setGraph(nextGraph);
      setWarnings(nextGraph.warnings || []);
    } catch (err) {
      setError(err?.message || 'Failed to refresh graph.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResolveDrift(chainId, rationale) {
    setBusyAction('resolve');
    setError(null);
    try {
      const res = await callBackend('resolveDrift', { chainId, rationale });
      setGraph(res.graph);
      if (filterMode === 'drift' && res.graph?.summary?.driftCount === 0) {
        setFilterMode('all');
      }
      if (res.jiraCommentWarning) {
        setWarnings([res.jiraCommentWarning]);
      }
      return true;
    } catch (err) {
      setError(err?.message || 'Failed to record approval.');
      return false;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSimulateDrift(chainId) {
    setBusyAction('simulate');
    setError(null);
    try {
      const res = await callBackend('simulateDrift', { chainId });
      setGraph(res.graph);
      if (filterMode === 'verified' && res.graph?.summary?.verifiedCount === 0) {
        setFilterMode('all');
      }
    } catch (err) {
      setError(err?.message || 'Failed to simulate drift.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleOpenAuditPacket() {
    setBusyAction('packet');
    setError(null);
    try {
      const packet = await callBackend('exportAuditPacketCsv');
      setAuditPacket(packet);
      if (Array.isArray(packet?.chains)) {
        setGraph((prev) =>
          prev
            ? {
                ...prev,
                chains: packet.chains,
                summary: packet.summary || prev.summary
              }
            : prev
        );
      }
    } catch (err) {
      setError(err?.message || 'Failed to generate audit packet.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetScenario() {
    closeContextMenu();
    setBusyAction('reset');
    setError(null);
    try {
      const emptyGraph = await callBackend('resetDemoState');
      setGraph(emptyGraph);
      setSelectedNodeId(null);
      setPositions({});
      setFilterMode('all');
      setWarnings([]);
    } catch (err) {
      setError(err?.message || 'Failed to reset scenario.');
    } finally {
      setBusyAction(null);
    }
  }

  function handleFilterChange(nextMode) {
    setFilterMode(nextMode);
    setPositions({});
  }

  const handleMoveNode = useCallback((nodeId, nextPos) => {
    setPositions((prev) => ({ ...prev, [nodeId]: nextPos }));
  }, []);

  const filteredChains = useMemo(() => {
    if (!graph || !graph.seeded || !Array.isArray(graph.chains)) {
      return [];
    }
    if (filterMode === 'all') {
      return graph.chains;
    }
    return graph.chains.filter((c) =>
      filterMode === 'drift' ? c.status === 'drift' : c.status === 'verified'
    );
  }, [graph, filterMode]);

  const filteredData = useMemo(
    () => buildBranchingGraph(filteredChains),
    [filteredChains]
  );

  useEffect(() => {
    if (selectedNodeId && !filteredData.nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [filteredData.nodes, selectedNodeId]);

  const selectedNode = useMemo(
    () => filteredData.nodes.find((n) => n.id === selectedNodeId) || null,
    [filteredData.nodes, selectedNodeId]
  );

  const selectedChains = useMemo(() => {
    if (!selectedNode || filteredChains.length === 0) return [];
    const ids = Array.isArray(selectedNode.chainIds)
      ? selectedNode.chainIds
      : [selectedNode.chainId];
    return filteredChains.filter((c) => ids.includes(c.chainId));
  }, [filteredChains, selectedNode]);

  const hasMovedNodes = Object.keys(positions).length > 0;
  const summary = graph?.summary || {
    totalControls: 0,
    totalChains: 0,
    verifiedCount: 0,
    driftCount: 0,
    complianceRate: 0
  };

  const activeProjectKey = graph?.meta?.projectKey || graph?.projectKey || null;
  const activeSpaceKey =
    graph?.meta?.spaceKey || graph?.spaceKey || graph?.chains?.[0]?.policy?.spaceKey || null;
  const missingProjects = projects.length === 0;
  const missingSpaces = spaces.length === 0;
  const cannotSeed = missingProjects || missingSpaces;
  const missingTargetsMessage =
    missingProjects && missingSpaces
      ? 'No accessible Jira projects or Confluence spaces were found. Create or grant access to at least one project and space, then reload.'
      : missingProjects
      ? 'No accessible Jira projects were found. Create or grant access to a Jira project, then reload.'
      : 'No accessible Confluence spaces were found. Create or grant access to a Confluence space, then reload.';

  return (
    <div className="app-shell" data-theme={theme}>
      <header className="topbar">
        <div className="brand-group">
          <span className="brand-mark-box">
            <BrandLogo size={18} />
          </span>
          <span className="brand-name">AuditPulse</span>
          <span className="brand-sep">/</span>
          {graph?.seeded ? (
            <div className="context-menu-wrap" ref={contextMenuRef}>
              <button
                type="button"
                className={`context-pill ${contextMenuOpen ? 'is-open' : ''}`}
                disabled={Boolean(busyAction)}
                aria-expanded={contextMenuOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  if (contextMenuOpen) {
                    closeContextMenu();
                  } else {
                    setContextMenuOpen(true);
                  }
                }}
              >
                <span className="context-pill-main">CMMC 2.0</span>
                {activeProjectKey && (
                  <>
                    <span className="context-pill-dot">·</span>
                    <span className="context-pill-sub mono">{activeProjectKey}</span>
                  </>
                )}
                <svg
                  className="context-pill-chevron"
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4.5 6.5L8 10L11.5 6.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {contextMenuOpen && (
                <div
                  className="context-popover"
                  role="dialog"
                  aria-label="Workspace context"
                >
                  <div className="context-popover-rows">
                    <div className="context-popover-row">
                      <span className="context-popover-label">Jira project</span>
                      <span className="context-popover-val mono">
                        {activeProjectKey || '—'}
                      </span>
                    </div>
                    <div className="context-popover-row">
                      <span className="context-popover-label">Confluence space</span>
                      <span className="context-popover-val mono">
                        {activeSpaceKey || '—'}
                      </span>
                    </div>
                  </div>
                  <div className="context-popover-divider" />
                  {!confirmingReset ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-full"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmingReset(true)}
                    >
                      Change project or reset
                    </button>
                  ) : (
                    <div className="context-confirm-box">
                      <div className="context-confirm-text">
                        Clears current compliance state and returns to setup.
                      </div>
                      <div className="context-confirm-actions">
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={Boolean(busyAction)}
                          onClick={handleResetScenario}
                        >
                          Reset demo
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => setConfirmingReset(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="brand-framework">CMMC 2.0</span>
          )}
          {isLocalPreview() && <span className="preview-tag">Local preview</span>}
        </div>

        <div className="topbar-actions">
          {graph?.seeded && (
            <>
              <div
                className="compliance-meter"
                title={`${summary.verifiedCount} of ${summary.totalChains ?? summary.totalControls} chains verified`}
              >
                <span className="compliance-meter-track" aria-hidden="true">
                  <span
                    className={`compliance-meter-fill ${
                      summary.driftCount > 0 ? 'is-drift' : 'is-verified'
                    }`}
                    style={{ width: `${summary.complianceRate ?? 0}%` }}
                  />
                </span>
                <span
                  className={`compliance-meter-val mono ${
                    summary.driftCount > 0 ? 'is-drift' : 'is-verified'
                  }`}
                >
                  {summary.complianceRate ?? 0}%
                </span>
              </div>

              <div className="segmented" role="group" aria-label="Filter chains">
                {[
                  { key: 'all', label: 'All', count: summary.totalChains ?? summary.totalControls },
                  { key: 'drift', label: 'Drift', count: summary.driftCount },
                  { key: 'verified', label: 'Verified', count: summary.verifiedCount }
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`segmented-btn segmented-${opt.key} ${
                      filterMode === opt.key ? 'is-active' : ''
                    }`}
                    aria-pressed={filterMode === opt.key}
                    onClick={() => handleFilterChange(opt.key)}
                  >
                    {opt.key === 'drift' && <span className="seg-dot seg-dot-drift" />}
                    {opt.key === 'verified' && <span className="seg-dot seg-dot-verified" />}
                    <span>{opt.label}</span>
                    <span className="tab-count mono">{opt.count}</span>
                  </button>
                ))}
              </div>

              {hasMovedNodes && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPositions({})}
                >
                  Reset layout
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost btn-icon-only"
                disabled={Boolean(busyAction)}
                onClick={handleRefresh}
                aria-label="Refresh graph"
                title="Refresh graph"
              >
                <svg
                  className={busyAction === 'refresh' ? 'icon-spin' : ''}
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M13.5 8a5.5 5.5 0 0 1-9.6 3.65M2.5 8a5.5 5.5 0 0 1 9.6-3.65"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M12.5 2.5v2.2h-2.2M3.5 13.5v-2.2h2.2"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              <button
                type="button"
                className="btn btn-primary btn-with-icon"
                disabled={Boolean(busyAction)}
                onClick={handleOpenAuditPacket}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 2.5v7.5m0 0L5.25 7.25M8 10l2.75-2.75M3 12.5h10"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Audit packet</span>
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-ghost btn-icon-only"
            onClick={handleToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.05 1.05M11.55 11.55l1.05 1.05M12.6 3.4l-1.05 1.05M4.45 11.55L3.4 12.6"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M13.2 9.8A5.5 5.5 0 0 1 6.2 2.8a5.5 5.5 0 1 0 7 7Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="banner banner-warn">
          <span>{warnings.join(' · ')}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setWarnings([])}>
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="empty-state">
          <div className="empty-card">
            <span className="empty-logo-wrap">
              <BrandLogo size={26} />
            </span>
            <div className="empty-title">Loading compliance graph...</div>
          </div>
        </div>
      ) : !graph?.seeded ? (
        <div className="empty-state">
          <div className="empty-card">
            <div className="empty-card-head">
              <span className="empty-logo-wrap">
                <BrandLogo size={26} />
              </span>
              <span className="empty-framework-tag mono">CMMC 2.0 · LEVEL 2</span>
            </div>

            <h1 className="empty-title">Map live compliance across Jira and Confluence</h1>
            <p className="empty-desc">
              Load three CMMC 2.0 controls linked to four Confluence policies and five Jira work
              items, including one missing approval.
            </p>

            <div className="empty-flow-strip mono" aria-hidden="true">
              <span>01 Control</span>
              <span className="empty-flow-arrow">→</span>
              <span>02 Policy</span>
              <span className="empty-flow-arrow">→</span>
              <span>03 Work Item</span>
              <span className="empty-flow-arrow">→</span>
              <span className="empty-flow-accent">04 Gate</span>
            </div>

            {(projects.length > 1 || spaces.length > 1) && (
              <div className="selector-grid">
                <label className="field-label">
                  Jira project
                  <select
                    className="select-input"
                    value={selectedProject}
                    onChange={(e) => setSelectedProject(e.target.value)}
                  >
                    {projects.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.key} — {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-label">
                  Confluence space
                  <select
                    className="select-input"
                    value={selectedSpace}
                    onChange={(e) => setSelectedSpace(e.target.value)}
                  >
                    {spaces.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.key} — {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {cannotSeed && <p className="empty-note">{missingTargetsMessage}</p>}

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={busyAction === 'seed' || cannotSeed}
              onClick={handleSeedDemo}
            >
              {busyAction === 'seed' ? 'Creating Jira & Confluence items...' : 'Load CMMC 2.0 demo'}
            </button>
          </div>
        </div>
      ) : (
        <main className="workspace-body">
          <EvidenceGraph
            nodes={filteredData.nodes}
            edges={filteredData.edges}
            positions={positions}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onMoveNode={handleMoveNode}
          />
          <InspectorPanel
            selectedNode={selectedNode}
            selectedChains={selectedChains}
            busyAction={busyAction}
            onSelectNode={setSelectedNodeId}
            onClose={() => setSelectedNodeId(null)}
            onResolveDrift={handleResolveDrift}
            onSimulateDrift={handleSimulateDrift}
          />
        </main>
      )}

      <AuditPacketModal
        packet={auditPacket}
        chains={graph?.chains || []}
        onClose={() => setAuditPacket(null)}
      />
    </div>
  );
}

function App() {
  const [appContext, setAppContext] = useState(null);
  const mountedRef = useRef(true);
  const contextReqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadContext = useCallback(() => {
    const reqId = ++contextReqRef.current;
    getAppContext()
      .catch(() => ({ mode: 'error' }))
      .then((ctx) => {
        if (mountedRef.current && reqId === contextReqRef.current) {
          setAppContext(ctx);
        }
      });
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    const isPanel = appContext?.mode === 'issuePanel' || appContext?.mode === 'error';
    document.documentElement.classList.toggle('is-issue-panel', isPanel);
    document.body.classList.toggle('is-issue-panel', isPanel);
    return () => {
      document.documentElement.classList.remove('is-issue-panel');
      document.body.classList.remove('is-issue-panel');
    };
  }, [appContext?.mode]);

  if (!appContext) {
    return null;
  }

  if (appContext.mode === 'error') {
    return (
      <div className="issue-panel">
        <div className="issue-panel-alert is-error" role="alert">
          <span>Unable to load Jira issue.</span>
          <button
            type="button"
            className="issue-panel-link"
            onClick={() => {
              setAppContext(null);
              loadContext();
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (appContext.mode === 'issuePanel') {
    return (
      <IssuePanelView
        issueKey={appContext.issueKey}
        globalPagePath={appContext.globalPagePath}
      />
    );
  }

  return <GlobalGraphApp />;
}

export default App;
