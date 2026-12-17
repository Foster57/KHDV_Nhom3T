
import { useEffect, useState } from 'react'
import { datasetService } from '../../services/datasetService'
import { processMiningService } from '../../services/processMiningService'
import ProcessMap from './components/ProcessMap'
import type { ApiDiscoveryResponse } from '../../services/processMiningService'
import type { DiscoveryResult } from '../../types/processMining'

import {
    PageHeader,
    DatasetSelector,
    MetricGrid,
    BarChart,
    DataTable,
    Section,
    StatusMessage,
} from '../../components/analytics/AnalyticsVisuals'

interface DatasetOption {
    id: number
    name?: string
    original_filename?: string
    record_count?: number | null
    case_count?: number | null
    event_count?: number | null
}

function getErrorMessage(error: any): string {
    const detail = error?.response?.data?.detail

    if (typeof detail === 'string') return detail

    if (Array.isArray(detail)) {
        return detail.map((item: any) => item.msg).join(', ')
    }

    return error?.response?.data?.message
        || error?.message
        || 'Process Discovery failed.'
}

function normalizeDiscovery(
    response: ApiDiscoveryResponse
): DiscoveryResult {
    const nodes = (response.nodes || []).map(node => ({
        id: node.activity,
        label: node.activity,
        frequency: node.frequency,
    }))

    const edges = (response.edges || []).map(edge => ({
        id: `${edge.source}-${edge.target}`,
        source: edge.source,
        target: edge.target,
        frequency: edge.frequency,
    }))

    return {
        metrics: {
            total_cases: response.summary?.total_cases ?? 0,
            total_events: response.summary?.total_events ?? 0,
            total_activities: response.summary?.total_activities ?? nodes.length,
            total_variants: response.summary?.total_variants ?? 0,
            total_transitions: response.summary?.total_transitions ?? edges.length,
        },
        nodes,
        edges,
    } as DiscoveryResult
}

export default function DiscoveryPage() {
    const [datasets, setDatasets] = useState<DatasetOption[]>([])
    const [selectedDatasetId, setSelectedDatasetId] = useState('')
    const [result, setResult] = useState<DiscoveryResult | null>(null)
    const [loadingDatasets, setLoadingDatasets] = useState(true)
    const [discovering, setDiscovering] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    useEffect(() => {
        let cancelled = false

        async function loadDatasets() {
            try {
                setLoadingDatasets(true)

                const response = await datasetService.getAll()

                const items = Array.isArray(response)
                    ? response
                    : (response as any)?.items
                    ?? (response as any)?.datasets
                    ?? []

                if (cancelled) return

                setDatasets(items)

                if (items.length > 0) {
                    setSelectedDatasetId(String(items[0].id))
                }
            } catch (err) {
                if (!cancelled) {
                    setError(getErrorMessage(err))
                }
            } finally {
                if (!cancelled) {
                    setLoadingDatasets(false)
                }
            }
        }

        loadDatasets()

        return () => {
            cancelled = true
        }
    }, [])

    async function handleDiscovery() {
        if (!selectedDatasetId) {
            setError('Vui lòng chọn dataset.')
            return
        }

        try {
            setDiscovering(true)
            setError('')
            setSuccess('')
            setResult(null)

            const response = await processMiningService.discover(
                Number(selectedDatasetId)
            )

            if (!response || response.success === false) {
                throw new Error(
                    response?.message || 'Process Discovery failed.'
                )
            }

            const normalizedResult = normalizeDiscovery(response)

            setResult(normalizedResult)
            setSuccess('Process Discovery đã hoàn thành.')
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setDiscovering(false)
        }
    }

    const selectedDataset = datasets.find(
        item => String(item.id) === selectedDatasetId
    )

    const nodes = result?.nodes || []
    const edges = result?.edges || []

    const activityRows = nodes.map(node => ({
        activity: node.label,
        frequency: node.frequency,
    }))

    const transitionRows = edges.map(edge => ({
        from: nodes.find(node => node.id === edge.source)?.label ?? edge.source,
        to: nodes.find(node => node.id === edge.target)?.label ?? edge.target,
        frequency: edge.frequency,
    }))

    return (
        <div className="min-h-full space-y-6 bg-[#0b1120] p-4 text-white sm:p-6">
            <PageHeader
                eyebrow="PROCESS MINING / DISCOVERY"
                title="Process Discovery"
                description="Discover the actual process structure from event logs using Directly-Follows Graph analysis."
            />

            <DatasetSelector
                datasets={datasets.map(item => ({
                    id: item.id,
                    name: item.name
                        || item.original_filename
                        || `Dataset #${item.id}`,
                }))}
                value={selectedDatasetId}
                onChange={value => {
                    setSelectedDatasetId(value)
                    setResult(null)
                    setError('')
                    setSuccess('')
                }}
                loading={loadingDatasets}
                busy={discovering}
                onRun={handleDiscovery}
                buttonLabel="Run Discovery"
                description="Algorithm: Directly-Follows Graph (DFG). Activities and consecutive transitions are extracted from each case."
            />

            {selectedDataset && (
                <div className="flex flex-wrap gap-3">
                    {[
                        ['Dataset ID', selectedDataset.id],
                        ['Records', selectedDataset.record_count],
                        ['Cases', selectedDataset.case_count],
                        ['Events', selectedDataset.event_count],
                    ]
                        .filter(([, value]) => value !== undefined && value !== null)
                        .map(([label, value]) => (
                            <div
                                key={String(label)}
                                className="rounded-xl border border-white/[0.06] bg-[#111827] px-4 py-3"
                            >
                                <p className="text-[11px] uppercase tracking-wider text-white">
                                    {label}
                                </p>
                                <p className="mt-1 text-sm font-semibold text-white">
                                    {Number(value).toLocaleString()}
                                </p>
                            </div>
                        ))}
                </div>
            )}

            <StatusMessage error={error} />

            {success && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.08] p-4 text-sm text-emerald-300">
                    <span className="mr-2">✓</span>
                    {success}
                </div>
            )}

            {discovering && (
                <div className="rounded-2xl border border-white/[0.07] bg-[#111827] p-10 text-center">
                    <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-slate-700 border-t-cyan-400" />
                    <p className="mt-4 font-semibold text-white">
                        Discovering process...
                    </p>
                    <p className="mt-2 text-sm text-white">
                        Đang phân tích event log.
                    </p>
                </div>
            )}

            {result && !discovering && (
                <div className="space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
                                Analysis output
                            </p>
                            <h2 className="mt-1 text-xl font-bold text-white">
                                Discovery Overview
                            </h2>
                        </div>

                        <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-300">
                            Completed
                        </span>
                    </div>

                    <MetricGrid
                        data={{
                            total_cases: result.metrics?.total_cases ?? 0,
                            total_events: result.metrics?.total_events ?? 0,
                            activities: result.metrics?.total_activities ?? nodes.length,
                            variants: result.metrics?.total_variants ?? 0,
                            transitions: result.metrics?.total_transitions ?? edges.length,
                        }}
                    />

                    <Section
                        title="Process Map"
                        subtitle="Directly-Follows Graph · Activity relationships and transition frequencies"
                    >
                        {nodes.length > 0 ? (
                            <div className="h-[520px] w-full overflow-hidden rounded-xl bg-[#0b1120]">
                                <ProcessMap
                                    nodes={nodes}
                                    edges={edges}
                                />
                            </div>
                        ) : (
                            <p className="py-12 text-center text-sm text-white">
                                API chưa trả về activity nodes.
                            </p>
                        )}
                    </Section>

                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                        <BarChart
                            title="Activity Frequency"
                            rows={activityRows}
                            color="cyan"
                        />

                        <BarChart
                            title="Transition Frequency"
                            rows={transitionRows.map(row => ({
                                transition: `${row.from} → ${row.to}`,
                                frequency: row.frequency,
                            }))}
                            color="violet"
                        />
                    </div>

                    <DataTable
                        title="Activity Details"
                        rows={activityRows}
                    />

                    <DataTable
                        title="Transition Details"
                        rows={transitionRows}
                    />
                </div>
            )}

            {!result && !discovering && !error && (
                <div className="rounded-2xl border border-dashed border-white/10 bg-[#111827]/50 px-6 py-16 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-2xl text-cyan-400">
                        ◈
                    </div>

                    <h3 className="mt-5 text-lg font-semibold text-white">
                        Ready to discover your process?
                    </h3>

                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-white">
                        Select a dataset and run discovery to reveal the actual process structure.
                    </p>
                </div>
            )}
        </div>
    )
}
