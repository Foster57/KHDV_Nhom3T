export type DiscoveryAlgorithm =
    | 'dfg'
    | 'alpha'
    | 'heuristics'
    | 'inductive'

export interface ProcessNode {
    id: string
    label: string
    frequency: number
    type?: 'start' | 'end' | 'activity'
}

export interface ProcessEdge {
    id: string
    source: string
    target: string
    frequency: number
}

export interface ProcessMetrics {
    total_cases?: number
    total_events?: number
    total_activities?: number
    total_variants?: number
    total_transitions?: number
}

export interface DiscoveryResult {
    dataset_id: number
    algorithm: string
    nodes: ProcessNode[]
    edges: ProcessEdge[]
    metrics: ProcessMetrics
    raw?: unknown
}