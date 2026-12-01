import React, { useMemo, useRef, useState } from 'react';

const COLUMN_META = [
  { index: 0, label: '01 · Controls', unitSingular: 'Control', unitPlural: 'Controls' },
  { index: 1, label: '02 · Policies', unitSingular: 'Policy', unitPlural: 'Policies' },
  { index: 2, label: '03 · Work items', unitSingular: 'Work item', unitPlural: 'Work items' },
  { index: 3, label: '04 · Evidence', unitSingular: 'Gate', unitPlural: 'Gates' }
];

export const NODE_WIDTH = 264;
export const NODE_HEIGHT = 168;
const LANE_PAD_X = 16;
const LANE_WIDTH = NODE_WIDTH + LANE_PAD_X * 2;
const LANE_GAP = 42;
const COL_STEP = LANE_WIDTH + LANE_GAP;
const ROW_GAP = 24;
const PADDING_X = 28;
const LANE_TOP = 18;
const PADDING_Y = 82;

export function getDefaultPosition(node) {
  return {
    x: PADDING_X + node.column * COL_STEP + LANE_PAD_X,
    y: PADDING_Y + node.row * (NODE_HEIGHT + ROW_GAP)
  };
}

function computeLineageIds(selectedNodeId, edges) {
  if (!selectedNodeId) return null;

  const related = new Set([selectedNodeId]);

  const upQueue = [selectedNodeId];
  while (upQueue.length > 0) {
    const current = upQueue.shift();
    for (const edge of edges) {
      if (edge.to === current && !related.has(edge.from)) {
        related.add(edge.from);
        upQueue.push(edge.from);
      }
    }
  }

  const downQueue = [selectedNodeId];
  while (downQueue.length > 0) {
    const current = downQueue.shift();
    for (const edge of edges) {
      if (edge.from === current && !related.has(edge.to)) {
        related.add(edge.to);
        downQueue.push(edge.to);
      }
    }
  }

  return related;
}

export function EvidenceGraph({
  nodes,
  edges,
  positions,
  selectedNodeId,
  onSelectNode,
  onMoveNode
}) {
  const dragStateRef = useRef(null);
  const suppressViewportClickRef = useRef(false);
  const viewportRef = useRef(null);
  const [zoom, setZoom] = useState(1);

  const relatedIds = useMemo(
    () => computeLineageIds(selectedNodeId, edges),
    [selectedNodeId, edges]
  );

  const columnCounts = useMemo(() => {
    const counts = [0, 0, 0, 0];
    for (const node of nodes) {
      if (node.column >= 0 && node.column < 4) {
        counts[node.column] += 1;
      }
    }
    return counts;
  }, [nodes]);

  const nodePositions = useMemo(() => {
    const map = {};
    for (const node of nodes) {
      map[node.id] = positions[node.id] || getDefaultPosition(node);
    }
    return map;
  }, [nodes, positions]);

  const canvasBounds = useMemo(() => {
    const maxRow = nodes.reduce((acc, n) => Math.max(acc, Number(n.row) || 0), 0);
    let maxX = PADDING_X * 2 + 4 * LANE_WIDTH + 3 * LANE_GAP;
    let maxY = Math.max(434, PADDING_Y + (maxRow + 1) * (NODE_HEIGHT + ROW_GAP) + 72);
    for (const node of nodes) {
      const pos = nodePositions[node.id];
      if (pos) {
        maxX = Math.max(maxX, pos.x + NODE_WIDTH + PADDING_X + LANE_PAD_X);
        maxY = Math.max(maxY, pos.y + NODE_HEIGHT + 72);
      }
    }
    return { width: maxX, height: maxY };
  }, [nodes, nodePositions]);

  function handlePointerDown(event, node) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();

    const { clientX, clientY, pointerId, currentTarget } = event;
    const pos = nodePositions[node.id];
    dragStateRef.current = {
      nodeId: node.id,
      startX: clientX,
      startY: clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false
    };

    if (currentTarget && currentTarget.setPointerCapture) {
      try {
        currentTarget.setPointerCapture(pointerId);
      } catch {
        // Ignore if capture is unsupported in the active browser.
      }
    }
  }

  function handlePointerMove(event) {
    const drag = dragStateRef.current;
    if (!drag) return;

    const { clientX, clientY } = event;
    const dx = (clientX - drag.startX) / zoom;
    const dy = (clientY - drag.startY) / zoom;
    if (Math.hypot(dx, dy) > 3) {
      drag.moved = true;
    }

    if (drag.moved) {
      const nextX = Math.max(PADDING_X, Math.round(drag.originX + dx));
      const nextY = Math.max(PADDING_Y, Math.round(drag.originY + dy));
      onMoveNode(drag.nodeId, { x: nextX, y: nextY });
    }
  }

  function endDrag(event, node, isCancel = false) {
    const drag = dragStateRef.current;
    if (!drag || drag.nodeId !== node.id) return;

    const { pointerId, currentTarget } = event;
    if (
      currentTarget &&
      currentTarget.hasPointerCapture &&
      currentTarget.hasPointerCapture(pointerId)
    ) {
      currentTarget.releasePointerCapture(pointerId);
    }

    const wasMoved = drag.moved;
    dragStateRef.current = null;

    if (wasMoved) {
      suppressViewportClickRef.current = true;
      window.requestAnimationFrame(() => {
        suppressViewportClickRef.current = false;
      });
    } else if (!isCancel) {
      onSelectNode(node.id);
    }
  }

  function handleViewportClick() {
    if (suppressViewportClickRef.current) return;
    onSelectNode(null);
  }

  function handleFitView() {
    if (!viewportRef.current) {
      setZoom(1);
      return;
    }
    const availableWidth = viewportRef.current.clientWidth - 24;
    const availableHeight = viewportRef.current.clientHeight - 84;
    if (availableWidth <= 0 || availableHeight <= 0) {
      setZoom(1);
      return;
    }
    const fitScale = Math.min(
      1,
      availableWidth / canvasBounds.width,
      availableHeight / canvasBounds.height
    );
    setZoom(Math.max(0.45, Math.floor(fitScale * 20) / 20));
    viewportRef.current.scrollLeft = 0;
    viewportRef.current.scrollTop = 0;
  }

  const laneHeight = Math.max(360, canvasBounds.height - LANE_TOP - 56);

  return (
    <div className="graph-container">
      <div
        ref={viewportRef}
        className="graph-viewport"
        onClick={handleViewportClick}
        role="region"
        aria-label="Compliance Evidence Graph"
      >
        <div
          className="graph-stage-sizer"
          style={{
            width: `${Math.round(canvasBounds.width * zoom)}px`,
            height: `${Math.round(canvasBounds.height * zoom)}px`
          }}
        >
          <div
            className="graph-stage"
            style={{
              width: `${canvasBounds.width}px`,
              height: `${canvasBounds.height}px`,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left'
            }}
          >
            {COLUMN_META.map((col) => {
              const count = columnCounts[col.index];
              const left = PADDING_X + col.index * COL_STEP;
              return (
                <div
                  key={col.index}
                  className="graph-lane"
                  style={{
                    left: `${left}px`,
                    top: `${LANE_TOP}px`,
                    width: `${LANE_WIDTH}px`,
                    height: `${laneHeight}px`
                  }}
                >
                  <div className="lane-header">
                    <span className="lane-title mono">{col.label}</span>
                    <span className="lane-count mono">
                      {count} {count === 1 ? col.unitSingular : col.unitPlural}
                    </span>
                  </div>
                </div>
              );
            })}

            <svg
              className="graph-edges-layer"
              width={canvasBounds.width}
              height={canvasBounds.height}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="arrow-verified"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="8"
                  markerHeight="8"
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" fillOpacity="0.65" />
                </marker>
                <marker
                  id="arrow-drift"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="8"
                  markerHeight="8"
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" fillOpacity="0.85" />
                </marker>
              </defs>

              {edges.map((edge) => {
                const fromPos = nodePositions[edge.from];
                const toPos = nodePositions[edge.to];
                if (!fromPos || !toPos) return null;

                const x1 = fromPos.x + NODE_WIDTH;
                const y1 = fromPos.y + NODE_HEIGHT / 2;
                const x2 = toPos.x - 5;
                const y2 = toPos.y + NODE_HEIGHT / 2;
                const deltaX = Math.max(36, Math.abs(x2 - x1) * 0.48);
                const pathD = `M ${x1} ${y1} C ${x1 + deltaX} ${y1}, ${x2 - deltaX} ${y2}, ${x2} ${y2}`;

                const isHighlighted =
                  !relatedIds || (relatedIds.has(edge.from) && relatedIds.has(edge.to));
                const isDrift = edge.status === 'drift';

                return (
                  <g key={edge.id}>
                    <path
                      d={pathD}
                      markerEnd={isDrift ? 'url(#arrow-drift)' : 'url(#arrow-verified)'}
                      className={`graph-edge ${isDrift ? 'edge-drift' : 'edge-verified'} ${
                        isHighlighted ? 'edge-active' : 'edge-dimmed'
                      }`}
                    />
                    <circle
                      cx={x1}
                      cy={y1}
                      r="3"
                      className={`edge-port ${isDrift ? 'port-drift' : 'port-verified'} ${
                        isHighlighted ? 'edge-active' : 'edge-dimmed'
                      }`}
                    />
                  </g>
                );
              })}
            </svg>

            {nodes.map((node) => {
              const pos = nodePositions[node.id];
              if (!pos) return null;

              const isSelected = selectedNodeId === node.id;
              const isDimmed = Boolean(relatedIds && !relatedIds.has(node.id));
              const isDrift = node.status === 'drift';
              const nodeTypeLabel =
                node.type === 'workItem'
                  ? 'Work item'
                  : node.type === 'policy'
                  ? 'Policy'
                  : node.type === 'control'
                  ? 'Control'
                  : 'Evidence';
              const nodeAriaLabel = `${nodeTypeLabel} ${node.code}: ${node.title}, status ${
                isDrift ? 'drift' : 'verified'
              }`;

              return (
                <div
                  key={node.id}
                  className={`graph-node ${isDrift ? 'node-drift' : 'node-verified'} ${
                    isSelected ? 'node-selected' : ''
                  } ${isDimmed ? 'node-dimmed' : ''}`}
                  style={{
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                    width: `${NODE_WIDTH}px`,
                    height: `${NODE_HEIGHT}px`
                  }}
                  onPointerDown={(e) => handlePointerDown(e, node)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={(e) => endDrag(e, node, false)}
                  onPointerCancel={(e) => endDrag(e, node, true)}
                  onClick={(e) => e.stopPropagation()}
                  role="button"
                  tabIndex={0}
                  aria-label={nodeAriaLabel}
                  aria-pressed={isSelected}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(node.id);
                    }
                  }}
                >
                  <div className="node-top-row">
                    <div className="node-badge-group">
                      <span
                        className={`node-code-pill mono ${
                          isDrift ? 'code-pill-drift' : 'code-pill-neutral'
                        }`}
                      >
                        {node.code}
                      </span>
                      {node.sourceTag && (
                        <span className="node-source-tag">{node.sourceTag}</span>
                      )}
                    </div>
                    <div className="node-status-wrap">
                      {isDrift ? (
                        <>
                          {node.code !== 'DRIFT' && (
                            <span className="drift-micro-label mono">DRIFT</span>
                          )}
                          <span className="status-dot dot-drift" aria-hidden="true" />
                        </>
                      ) : (
                        <span
                          className="status-dot dot-verified"
                          title="Verified"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>

                  <div className="node-body">
                    <div className="node-title" title={node.title}>
                      {node.title}
                    </div>
                    {node.description && (
                      <div className="node-desc" title={node.description}>
                        {node.description}
                      </div>
                    )}
                  </div>

                  <div className="node-footer">
                    <span className="node-footer-left" title={node.footerLeft || node.subtitle}>
                      {node.footerLeft || node.subtitle}
                    </span>
                    {node.footerRight && (
                      <span className="node-footer-right mono" title={node.footerRight}>
                        {node.footerRight}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="graph-floating-bar" onClick={(e) => e.stopPropagation()}>
        <div className="floating-pill zoom-controls">
          <button
            type="button"
            className="zoom-btn"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.45, Math.round((z - 0.1) * 100) / 100))}
          >
            −
          </button>
          <span className="zoom-readout mono">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="zoom-btn"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.25, Math.round((z + 0.1) * 100) / 100))}
          >
            +
          </button>
          <span className="pill-divider" />
          <button type="button" className="zoom-fit-btn" onClick={handleFitView}>
            Fit view
          </button>
        </div>

        <div className="floating-pill legend-pill">
          <span className="legend-item">
            <span className="legend-line legend-line-drift" />
            Drift
          </span>
          <span className="legend-item">
            <span className="legend-line legend-line-verified" />
            Verified
          </span>
        </div>
      </div>
    </div>
  );
}
