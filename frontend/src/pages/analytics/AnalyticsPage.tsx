
import { useEffect, useState } from 'react'
import { datasetService } from '../../services/datasetService'
import { processMiningService } from '../../services/processMiningService'
import {
    PageHeader,
    DatasetSelector,
    MetricGrid,
    FunnelChart,
    BarChart,
    DataTable,
    StatusMessage,
} from '../../components/analytics/AnalyticsVisuals'

interface DatasetOption {
    id: number
    name: string
}

interface AnalyticsResult {
    dataset_id?: number
    success?: boolean
    summary?: Record<string, any>
    funnel?: Record<string, any>
    activities?: Record<string, any>[]
    transitions?: Record<string, any>[]
}

function getDatasetList(response: any): DatasetOption[] {
    const data = response?.items ?? response?.datasets ?? response?.data ?? response

    if (!Array.isArray(data)) return []

    return data.map((item: any) => ({
        id: Number(item.id),
        name: item.name || item.original_filename || `Dataset ${item.id}`,
    }))
}

export default function AnalyticsPage() {
    const [datasets, setDatasets] = useState<DatasetOption[]>([])
    const [datasetId, setDatasetId] = useState('')
    const [result, setResult] = useState<AnalyticsResult | null>(null)

    const [loadingDatasets, setLoadingDatasets] = useState(true)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => {
        let cancelled = false

        async function loadDatasets() {
            try {
                setLoadingDatasets(true)
                const response = await datasetService.getAll()
                const list = getDatasetList(response)

                if (cancelled) return
                setDatasets(list)

                if (list.length) setDatasetId(String(list[0].id))
            } catch (err: any) {
                if (!cancelled) {
                    setError(err?.response?.data?.detail || err?.message || 'Không thể tải dataset.')
                }
            } finally {
                if (!cancelled) setLoadingDatasets(false)
            }
        }

        loadDatasets()
        return () => { cancelled = true }
    }, [])

    async function handleAnalyze() {
        if (!datasetId) {
            setError('Vui lòng chọn dataset.')
            return
        }

        try {
            setLoading(true)
            setError('')
            setResult(null)

            const response = await processMiningService.runAnalytics(
                Number(datasetId)
            )

            if (!response || response.success === false) {
                throw new Error(response?.message || 'Analytics analysis failed.')
            }

            setResult(response as AnalyticsResult)
        } catch (err: any) {
            const detail = err?.response?.data?.detail

            setError(
                typeof detail === 'string'
                    ? detail
                    : detail?.message || err?.message || 'Không thể thực hiện Analytics.'
            )
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-full space-y-6 bg-[#0b1120] p-4 text-white sm:p-6">
            <PageHeader
                eyebrow="PROCESS MINING / ANALYTICS"
                title="Process Analytics"
                description="Measure process performance, analyze activity metrics, conversion indicators and transition behavior."
            />

            <DatasetSelector
                datasets={datasets}
                value={datasetId}
                onChange={value => {
                    setDatasetId(value)
                    setResult(null)
                    setError('')
                }}
                loading={loadingDatasets}
                busy={loading}
                onRun={handleAnalyze}
                buttonLabel="Run Analytics"
                description="Analytics tự đọc và xử lý Event Log, độc lập với Process Discovery."
            />

            <StatusMessage error={error} />

            {loading && (
                <div className="rounded-2xl border border-white/[0.07] bg-[#111827] p-10 text-center">
                    <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-slate-700 border-t-cyan-400" />
                    <p className="mt-4 font-semibold text-white">Processing analytics...</p>
                    <p className="mt-2 text-sm text-slate-400">Đang tính toán các chỉ số từ Event Log.</p>
                </div>
            )}

            {result && !loading && (
                <div className="space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">Performance insights</p>
                            <h2 className="mt-1 text-xl font-bold">Analytics Overview</h2>
                        </div>
                        <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300">
                            Completed
                        </span>
                    </div>

                    <MetricGrid data={result.summary} />

                    <FunnelChart data={result.funnel} />

                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                        <BarChart
                            title="Activity Performance"
                            rows={result.activities}
                            color="cyan"
                        />
                        <BarChart
                            title="Transition Performance"
                            rows={result.transitions}
                            color="violet"
                        />
                    </div>

                    <DataTable
                        title="Activity Metrics Details"
                        rows={result.activities}
                    />

                    <DataTable
                        title="Transition Metrics Details"
                        rows={result.transitions}
                    />
                </div>
            )}

            {!result && !loading && !error && (
                <div className="rounded-2xl border border-dashed border-white/10 bg-[#111827]/50 px-6 py-16 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-2xl text-cyan-400">
                        ◫
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-white">
                        Ready for process analytics?
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
                        Select a dataset to explore process metrics, activity performance and transition behavior.
                    </p>
                </div>
            )}
        </div>
    )
}
