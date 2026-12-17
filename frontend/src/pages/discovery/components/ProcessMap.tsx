
import { useMemo } from 'react'

import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    Handle,
    Position,
    BaseEdge,
    EdgeLabelRenderer,
    MarkerType,
    getBezierPath,
    type Node,
    type NodeProps,
    type Edge,
    type EdgeProps,
    type NodeTypes,
    type EdgeTypes,
} from '@xyflow/react'

import '@xyflow/react/dist/style.css'

// =====================================================
// TYPES
// =====================================================

export interface ProcessNode {
    id?: string | number
    label?: string
    activity?: string
    frequency: number
    case_frequency?: number
}

export interface ProcessEdge {
    id?: string | number
    source: string
    target: string
    frequency: number
    avg_gap_seconds?: number
    median_gap_seconds?: number
    p90_gap_seconds?: number
    transitions_within_threshold?: number
}

interface ProcessMapProps {
    nodes: ProcessNode[]
    edges: ProcessEdge[]
}

interface ActivityNodeData extends Record<string, unknown> {
    label: string
    frequency: number
    caseFrequency: number
}

interface ProcessEdgeData extends Record<string, unknown> {
    frequency: number
    selfLoop: boolean
    curveOffset: number
}

type ActivityFlowNode = Node<ActivityNodeData, 'activity'>
type ActivityFlowEdge = Edge<ProcessEdgeData, 'process'>

// =====================================================
// COLORS
// =====================================================

const COLORS = {
    background: '#080f1e',
    node: '#172b49',
    nodeBorder: '#38bdf8',
    text: '#f8fafc',
    muted: '#94a3b8',
    edge: '#38bdf8',
    loop: '#f59e0b',
}

// =====================================================
// HELPERS
// =====================================================

function formatNumber(value: number): string {
    return new Intl.NumberFormat('vi-VN').format(value)
}

function normalizeActivity(value: unknown): string {
    return String(value ?? '').trim()
}

function getNodeId(node: ProcessNode): string {
    return normalizeActivity(
        node.id ?? node.activity ?? node.label
    )
}

function getNodeLabel(node: ProcessNode): string {
    return normalizeActivity(
        node.label ?? node.activity ?? node.id
    )
}

function getHandlePair(
    sourcePosition: { x: number; y: number },
    targetPosition: { x: number; y: number },
    selfLoop: boolean,
) {
    if (selfLoop) {
        return {
            sourceHandle: 'source-top',
            targetHandle: 'target-right',
        }
    }

    const dx = targetPosition.x - sourcePosition.x
    const dy = targetPosition.y - sourcePosition.y

    if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx >= 0) {
            return {
                sourceHandle: 'source-right',
                targetHandle: 'target-left',
            }
        }

        return {
            sourceHandle: 'source-left',
            targetHandle: 'target-right',
        }
    }

    if (dy >= 0) {
        return {
            sourceHandle: 'source-bottom',
            targetHandle: 'target-top',
        }
    }

    return {
        sourceHandle: 'source-top',
        targetHandle: 'target-bottom',
    }
}

// Tạo đường cong lệch khỏi đường thẳng nối hai node.
// Hai Edge ngược chiều sẽ nằm ở hai phía khác nhau.
function getSeparatedCurve(
    sourceX: number,
    sourceY: number,
    targetX: number,
    targetY: number,
    offset: number,
) {
    const dx = targetX - sourceX
    const dy = targetY - sourceY

    const distance = Math.sqrt(dx * dx + dy * dy) || 1

    // Vector pháp tuyến vuông góc với hướng đi của Edge.
    const normalX = -dy / distance
    const normalY = dx / distance

    const middleX = (sourceX + targetX) / 2
    const middleY = (sourceY + targetY) / 2

    // Điểm điều khiển của đường cong.
    const controlX = middleX + normalX * offset
    const controlY = middleY + normalY * offset

    // Điểm giữa thực tế trên đường quadratic Bezier.
    const labelX =
        (sourceX + 2 * controlX + targetX) / 4

    const labelY =
        (sourceY + 2 * controlY + targetY) / 4

    const path =
        `M ${sourceX},${sourceY} ` +
        `Q ${controlX},${controlY} ${targetX},${targetY}`

    return {
        path,
        labelX,
        labelY,
    }
}

// =====================================================
// CUSTOM ACTIVITY NODE
// =====================================================

function ActivityNode({ data }: NodeProps<ActivityFlowNode>) {
    const handleStyle = {
        width: 10,
        height: 10,
        background: '#38bdf8',
        border: '2px solid #082f49',
        opacity: 0,
    }

    return (
        <div
            style={{
                width: 190,
                minHeight: 100,
                padding: '15px 18px',
                borderRadius: 14,
                border: `2px solid ${COLORS.nodeBorder}`,
                background: COLORS.node,
                color: COLORS.text,
                boxShadow: '0 0 18px rgba(56,189,248,0.18)',
                position: 'relative',
                boxSizing: 'border-box',
                textAlign: 'center',
            }}
        >
            {/* TARGET HANDLES */}

            <Handle
                id="target-left"
                type="target"
                position={Position.Left}
                style={handleStyle}
            />

            <Handle
                id="target-right"
                type="target"
                position={Position.Right}
                style={handleStyle}
            />

            <Handle
                id="target-top"
                type="target"
                position={Position.Top}
                style={handleStyle}
            />

            <Handle
                id="target-bottom"
                type="target"
                position={Position.Bottom}
                style={handleStyle}
            />

            {/* SOURCE HANDLES */}

            <Handle
                id="source-left"
                type="source"
                position={Position.Left}
                style={handleStyle}
            />

            <Handle
                id="source-right"
                type="source"
                position={Position.Right}
                style={handleStyle}
            />

            <Handle
                id="source-top"
                type="source"
                position={Position.Top}
                style={handleStyle}
            />

            <Handle
                id="source-bottom"
                type="source"
                position={Position.Bottom}
                style={handleStyle}
            />

            {/* NODE CONTENT */}

            <div
                style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 1.5,
                    color: '#7dd3fc',
                    marginBottom: 8,
                }}
            >
                ACTIVITY
            </div>

            <div
                style={{
                    fontSize: 16,
                    fontWeight: 800,
                    overflowWrap: 'anywhere',
                    marginBottom: 8,
                }}
            >
                {data.label}
            </div>

            <div
                style={{
                    fontSize: 12,
                    color: '#cbd5e1',
                }}
            >
                Events: {formatNumber(data.frequency)}
            </div>
        </div>
    )
}

// =====================================================
// CUSTOM DIRECTED EDGE
// =====================================================

function ProcessEdgeView({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    markerEnd,
    data,
}: EdgeProps<ActivityFlowEdge>) {
    const isLoop = Boolean(data?.selfLoop)

    let edgePath: string
    let labelX: number
    let labelY: number

    if (isLoop) {
        // Self-loop vẫn dùng Bezier của React Flow.
        const result = getBezierPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition: Position.Top,
            targetPosition: Position.Right,
            curvature: 0.65,
        })

        edgePath = result[0]
        labelX = result[1]
        labelY = result[2]
    } else {
        // Edge thường được tách khỏi Edge ngược chiều.
        const result = getSeparatedCurve(
            sourceX,
            sourceY,
            targetX,
            targetY,
            data?.curveOffset ?? 48,
        )

        edgePath = result.path
        labelX = result.labelX
        labelY = result.labelY
    }

    const color = isLoop ? COLORS.loop : COLORS.edge

    return (
        <>
            <BaseEdge
                id={id}
                path={edgePath}
                markerEnd={markerEnd}
                style={{
                    stroke: color,
                    strokeWidth: 3,
                    strokeOpacity: 1,
                    fill: 'none',
                    pointerEvents: 'none',
                }}
            />

            <EdgeLabelRenderer>
                <div
                    style={{
                        position: 'absolute',
                        transform:
                            `translate(-50%, -50%) ` +
                            `translate(${labelX}px, ${labelY}px)`,
                        pointerEvents: 'none',
                        zIndex: 10,
                    }}
                >
                    <div
                        style={{
                            padding: '5px 9px',
                            borderRadius: 7,
                            background: '#111c30',
                            border: `1px solid ${color}`,
                            color: '#e0f2fe',
                            fontSize: 11,
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                        }}
                    >
                        {formatNumber(data?.frequency ?? 0)}
                    </div>
                </div>
            </EdgeLabelRenderer>
        </>
    )
}

// =====================================================
// COMPONENT REGISTRATION
// =====================================================

const nodeTypes: NodeTypes = {
    activity: ActivityNode,
}

const edgeTypes: EdgeTypes = {
    process: ProcessEdgeView,
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function ProcessMap({
    nodes: inputNodes,
    edges: inputEdges,
}: ProcessMapProps) {

    // STEP 1: NORMALIZE NODES

    const normalizedNodes = useMemo(() => {
        return (inputNodes ?? [])
            .map((node) => ({
                id: getNodeId(node),
                label: getNodeLabel(node),
                frequency: Number(node.frequency) || 0,
                caseFrequency: Number(node.case_frequency) || 0,
            }))
            .filter((node) => node.id.length > 0)
    }, [inputNodes])

    // STEP 2: NODE LOOKUP

    const nodeLookup = useMemo(() => {
        const lookup = new Map<string, string>()

        normalizedNodes.forEach((node) => {
            lookup.set(node.id, node.id)
            lookup.set(node.label, node.id)
        })

        return lookup
    }, [normalizedNodes])

    // STEP 3: NODE POSITIONS

    const flowNodes = useMemo<ActivityFlowNode[]>(() => {
        const count = normalizedNodes.length

        const radius = Math.max(250, count * 100)
        const centerX = radius + 250
        const centerY = radius + 200

        return normalizedNodes.map((node, index) => {
            const angle =
                (2 * Math.PI * index / Math.max(count, 1))
                - Math.PI / 2

            return {
                id: node.id,
                type: 'activity',
                position: {
                    x: centerX + radius * Math.cos(angle) - 95,
                    y: centerY + radius * Math.sin(angle) - 50,
                },
                data: {
                    label: node.label,
                    frequency: node.frequency,
                    caseFrequency: node.caseFrequency,
                },
                draggable: true,
            }
        })
    }, [normalizedNodes])

    // STEP 4: NODE POSITION LOOKUP

    const nodePositionLookup = useMemo(() => {
        const lookup = new Map<
            string,
            { x: number; y: number }
        >()

        flowNodes.forEach((node) => {
            lookup.set(node.id, {
                x: node.position.x + 95,
                y: node.position.y + 50,
            })
        })

        return lookup
    }, [flowNodes])

    // STEP 5: BUILD EDGES

    const flowEdges = useMemo<ActivityFlowEdge[]>(() => {
        const validEdges = (inputEdges ?? [])
            .map((edge, index) => {
                const source = nodeLookup.get(
                    normalizeActivity(edge.source)
                )

                const target = nodeLookup.get(
                    normalizeActivity(edge.target)
                )

                const frequency = Number(edge.frequency)

                if (
                    !source ||
                    !target ||
                    !Number.isFinite(frequency) ||
                    frequency <= 0
                ) {
                    return null
                }

                return {
                    edge,
                    index,
                    source,
                    target,
                    frequency,
                }
            })
            .filter(
                (
                    item,
                ): item is {
                    edge: ProcessEdge
                    index: number
                    source: string
                    target: string
                    frequency: number
                } => item !== null
            )

        const maxFrequency = Math.max(
            1,
            ...validEdges.map((item) => item.frequency)
        )

        return validEdges.map((item) => {
            const selfLoop = item.source === item.target

            const sourcePosition =
                nodePositionLookup.get(item.source) ?? { x: 0, y: 0 }

            const targetPosition =
                nodePositionLookup.get(item.target) ?? { x: 0, y: 0 }

            const handles = getHandlePair(
                sourcePosition,
                targetPosition,
                selfLoop,
            )

            const color = selfLoop ? COLORS.loop : COLORS.edge

            return {
                id: String(
                    item.edge.id ??
                    `transition-${item.source}-${item.target}-${item.index}`
                ),

                source: item.source,
                target: item.target,

                sourceHandle: handles.sourceHandle,
                targetHandle: handles.targetHandle,

                type: 'process',

                markerEnd: {
                    type: MarkerType.ArrowClosed,
                    color,
                    width: 22,
                    height: 22,
                },

                data: {
                    frequency: item.frequency,
                    selfLoop,
                    curveOffset: 48,
                },

                style: {
                    stroke: color,
                    strokeWidth:
                        2 + (item.frequency / maxFrequency) * 4,
                },

                zIndex: 10,
            }
        })
    }, [inputEdges, nodeLookup, nodePositionLookup])

    // STEP 6: DIAGNOSTICS

    const invalidEdgeCount =
        (inputEdges ?? []).length - flowEdges.length

    // STEP 7: EMPTY STATE

    if (normalizedNodes.length === 0) {
        return (
            <div
                style={{
                    minHeight: 300,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: COLORS.muted,
                    background: COLORS.background,
                    borderRadius: 12,
                }}
            >
                Không tìm thấy hoạt động hợp lệ trong dữ liệu.
            </div>
        )
    }

    // STEP 8: RENDER GRAPH

    return (
        <div
            style={{
                width: '100%',
                height: 650,
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 14,
                border: '1px solid #263b59',
                background: COLORS.background,
            }}
        >
            {/* GRAPH INFORMATION */}

            <div
                style={{
                    position: 'absolute',
                    zIndex: 20,
                    top: 14,
                    left: 16,
                    padding: '10px 14px',
                    borderRadius: 9,
                    background: '#0f172a',
                    border: '1px solid #334155',
                    color: '#f8fafc',
                    fontSize: 13,
                    pointerEvents: 'none',
                }}
            >
                <strong>Directly-Follows Graph</strong>

                <div
                    style={{
                        marginTop: 5,
                        color: COLORS.muted,
                        fontSize: 11,
                    }}
                >
                    {normalizedNodes.length} activities · {flowEdges.length} transitions
                </div>

                {invalidEdgeCount > 0 && (
                    <div
                        style={{
                            color: '#fca5a5',
                            marginTop: 5,
                            fontSize: 11,
                        }}
                    >
                        {invalidEdgeCount} edges không hợp lệ
                    </div>
                )}
            </div>

            <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                fitView
                fitViewOptions={{
                    padding: 0.3,
                    maxZoom: 1,
                }}
                nodesDraggable
                nodesConnectable={false}
                elementsSelectable
                minZoom={0.15}
                maxZoom={2}
                defaultEdgeOptions={{
                    type: 'process',
                }}
                proOptions={{
                    hideAttribution: false,
                }}
            >
                <Background
                    color="#263b59"
                    gap={24}
                    size={1}
                />

                <Controls position="bottom-right" />

                <MiniMap
                    position="bottom-left"
                    nodeColor="#38bdf8"
                    maskColor="rgba(8,15,30,0.75)"
                    style={{
                        background: '#172b49',
                    }}
                />
            </ReactFlow>
        </div>
    )
}
