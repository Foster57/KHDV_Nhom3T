
import React from 'react'

const panel = 'rounded-2xl border border-white/[0.08] bg-[#111827] shadow-xl shadow-black/10'

export function Section({
    title,
    subtitle,
    children,
    className = '',
}: {
    title: string
    subtitle?: string
    children: React.ReactNode
    className?: string
}) {
    return (
        <section className={`${panel} overflow-hidden ${className}`}>
            <div className="border-b border-white/[0.06] px-5 py-4">
                <h3 className="font-semibold text-white">{title}</h3>
                {subtitle && (
                    <p className="mt-1 text-xs text-white">{subtitle}</p>
                )}
            </div>
            <div className="p-5">{children}</div>
        </section>
    )
}

export function MetricGrid({
    data,
    accent = 'cyan',
}: {
    data?: Record<string, any>
    accent?: string
}) {
    const entries = Object.entries(data || {})
    const colors: Record<string, string> = {
        cyan: 'text-cyan-400 bg-cyan-400/10',
        violet: 'text-violet-400 bg-violet-400/10',
        emerald: 'text-emerald-400 bg-emerald-400/10',
        amber: 'text-amber-400 bg-amber-400/10',
    }

    if (!entries.length) {
        return <p className="text-sm text-white">Không có dữ liệu.</p>
    }

    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {entries.map(([key, value], index) => {
                const numeric = typeof value === 'number'
                const formatted = numeric
                    ? value.toLocaleString('en-US', { maximumFractionDigits: 2 })
                    : String(value ?? '—')

                return (
                    <div
                        key={key}
                        className="group rounded-2xl border border-white/[0.07] bg-gradient-to-br from-[#192438] to-[#111827] p-5 transition duration-300 hover:-translate-y-1 hover:border-cyan-400/30"
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium uppercase tracking-wider text-white">
                                {key.replaceAll('_', ' ')}
                            </span>
                            <span className={`rounded-lg px-2.5 py-1 text-xs ${colors[Object.keys(colors)[index % 4]]}`}>
                                {String(index + 1).padStart(2, '0')}
                            </span>
                        </div>
                        <p className="mt-4 break-words text-2xl font-bold tracking-tight text-white">
                            {formatted}
                            {numeric && /(rate|percentage)$/i.test(key) ? '%' : ''}
                        </p>
                        <div className="mt-4 border-t border-white/[0.06] pt-3">
                            <span className="text-xs text-white">
                                Dataset metric
                            </span>
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

function findLabel(row: Record<string, any>): string {
    const preferred = [
        'activity', 'activity_name', 'label', 'name',
        'from_activity', 'source', 'from', 'variant',
        'pattern', 'transition', 'to_activity', 'target',
    ]

    const key = preferred.find(
        item => row[item] !== undefined && row[item] !== null
    )

    if (key) return String(row[key])

    const first = Object.entries(row).find(
        ([, value]) => typeof value === 'string'
    )

    return first ? String(first[1]) : 'Item'
}

function findNumericValue(row: Record<string, any>): number | null {
    const preferred = [
        'frequency', 'count', 'value', 'total',
        'duration', 'mean', 'average', 'median',
        'percentage', 'rate', 'cases', 'events',
        'support', 'throughput',
    ]

    for (const key of preferred) {
        const found = Object.entries(row).find(
            ([name, value]) =>
                name.toLowerCase() === key &&
                typeof value === 'number' &&
                Number.isFinite(value)
        )

        if (found) return found[1] as number
    }

    const numeric = Object.values(row).find(
        value => typeof value === 'number' && Number.isFinite(value)
    )

    return typeof numeric === 'number' ? numeric : null
}

export function BarChart({
    rows,
    title,
    emptyText = 'Không có dữ liệu để trực quan hóa.',
    color = 'cyan',
    limit = 8,
}: {
    rows?: Record<string, any>[]
    title?: string
    emptyText?: string
    color?: 'cyan' | 'violet' | 'emerald' | 'amber'
    limit?: number
}) {
    const items = (rows || [])
        .map(row => ({
            label: findLabel(row),
            value: findNumericValue(row),
        }))
        .filter(item => item.value !== null && Number.isFinite(item.value))
        .sort((a, b) => Math.abs(b.value!) - Math.abs(a.value!))
        .slice(0, limit)

    const max = Math.max(1, ...items.map(item => Math.abs(item.value!)))

    const gradients: Record<string, string> = {
        cyan: 'from-cyan-500 to-blue-400',
        violet: 'from-violet-500 to-purple-400',
        emerald: 'from-emerald-500 to-teal-400',
        amber: 'from-amber-500 to-orange-400',
    }

    return (
        <Section
            title={title || 'Distribution'}
            subtitle="Xếp hạng theo giá trị thực tế từ kết quả phân tích"
        >
            {items.length === 0 ? (
                <p className="py-8 text-center text-sm text-white">
                    {emptyText}
                </p>
            ) : (
                <div className="space-y-5">
                    {items.map((item, index) => (
                        <div key={`${item.label}-${index}`}>
                            <div className="mb-2 flex items-center justify-between gap-3">
                                <span className="truncate text-sm text-white">
                                    {item.label}
                                </span>
                                <span className="shrink-0 text-sm font-semibold tabular-nums text-white">
                                    {item.value!.toLocaleString('en-US', {
                                        maximumFractionDigits: 2,
                                    })}
                                </span>
                            </div>
                            <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                    className={`h-full rounded-full bg-gradient-to-r ${gradients[color]} transition-all duration-700`}
                                    style={{
                                        width: `${Math.max(2, Math.abs(item.value!) / max * 100)}%`,
                                    }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Section>
    )
}

export function FunnelChart({
    data,
}: {
    data?: Record<string, any>
}) {
    const entries = Object.entries(data || {}).filter(
        ([, value]) =>
            typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0
    )

    const max = Math.max(1, ...entries.map(([, value]) => value as number))

    return (
        <Section
            title="Conversion Funnel"
            subtitle="Phân bố các chỉ số funnel được API trả về"
        >
            {entries.length === 0 ? (
                <p className="py-8 text-center text-sm text-white">
                    Không có dữ liệu funnel dạng số.
                </p>
            ) : (
                <div className="mx-auto max-w-2xl space-y-4">
                    {entries.map(([key, value], index) => {
                        const width = Math.max(
                            8,
                            (Number(value) / max) * 100
                        )

                        return (
                            <div key={key}>
                                <div className="mb-2 flex items-center justify-between gap-3">
                                    <span className="text-sm font-medium text-white">
                                        {key.replaceAll('_', ' ')}
                                    </span>
                                    <span className="text-sm font-bold tabular-nums text-white">
                                        {Number(value).toLocaleString('en-US')}
                                        {/rate|percentage/i.test(key) ? '%' : ''}
                                    </span>
                                </div>
                                <div className="h-9 overflow-hidden rounded-lg bg-white/[0.04]">
                                    <div
                                        className="flex h-full items-center rounded-lg bg-gradient-to-r from-cyan-600/90 to-blue-400/80 px-3 transition-all duration-700"
                                        style={{
                                            width: `${width}%`,
                                            opacity: 1 - index * 0.08,
                                        }}
                                    >
                                        {width > 20 && (
                                            <span className="truncate text-xs font-semibold text-white">
                                                {Number(value).toLocaleString('en-US')}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </Section>
    )
}

export function DataTable({
    title,
    rows,
}: {
    title: string
    rows?: Record<string, any>[]
}) {
    const columns = rows?.length ? Object.keys(rows[0]) : []

    const format = (value: any) => {
        if (value === null || value === undefined) return '—'
        if (typeof value === 'number') {
            return value.toLocaleString('en-US', {
                maximumFractionDigits: 3,
            })
        }
        if (typeof value === 'object') return JSON.stringify(value)
        return String(value)
    }

    return (
        <Section
            title={title}
            subtitle={`${rows?.length || 0} records`}
        >
            {!rows?.length ? (
                <p className="text-sm text-white">Không có dữ liệu.</p>
            ) : (
                <div className="max-h-[480px] overflow-auto">
                    <table className="w-full min-w-max text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-[#1a263a] text-xs uppercase tracking-wider text-white">
                            <tr>
                                {columns.map(column => (
                                    <th key={column} className="px-4 py-3">
                                        {column.replaceAll('_', ' ')}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, index) => (
                                <tr
                                    key={index}
                                    className="border-t border-white/[0.05] text-white transition hover:bg-white/[0.03]"
                                >
                                    {columns.map(column => (
                                        <td
                                            key={column}
                                            className="max-w-sm break-words px-4 py-3"
                                        >
                                            {format(row[column])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Section>
    )
}

export function PageHeader({
    eyebrow,
    title,
    description,
}: {
    eyebrow: string
    title: string
    description: string
}) {
    return (
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[#14243a] via-[#111827] to-[#17213a] p-6 sm:p-8">
            <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl" />
            <div className="relative">
                <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                    {eyebrow}
                </p>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    {title}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-white">
                    {description}
                </p>
            </div>
        </div>
    )
}

export function DatasetSelector({
    datasets,
    value,
    onChange,
    loading,
    busy,
    onRun,
    buttonLabel,
    description,
}: {
    datasets: { id: number; name: string }[]
    value: string
    onChange: (value: string) => void
    loading: boolean
    busy: boolean
    onRun: () => void
    buttonLabel: string
    description: string
}) {
    return (
        <section className={`${panel} p-5 sm:p-6`}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
                <div className="min-w-0 flex-1">
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-white">
                        Select Dataset
                    </label>
                    <select
                        value={value}
                        onChange={event => onChange(event.target.value)}
                        disabled={loading || busy || datasets.length === 0}
                        className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none transition focus:border-cyan-400 disabled:opacity-50"
                    >
                        {loading && <option className="bg-[#0b1120] text-white" value="">Loading datasets...</option>}
                        {!loading && datasets.length === 0 && (
                            <option className="bg-[#0b1120] text-white" value="">No datasets available</option>
                        )}
                        {datasets.map(dataset => (
                            <option
                                className="bg-[#0b1120] text-white"
                                key={dataset.id}
                                value={String(dataset.id)}
                            >
                                {dataset.name}
                            </option>
                        ))}
                    </select>
                    <p className="mt-2 text-xs text-white">{description}</p>
                </div>
                <button
                    type="button"
                    onClick={onRun}
                    disabled={loading || busy || !value}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-6 py-3 text-sm font-bold text-[#07111f] shadow-lg shadow-cyan-500/10 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    {busy && (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900/30 border-t-slate-900" />
                    )}
                    {busy ? 'Processing...' : buttonLabel}
                </button>
            </div>
        </section>
    )
}

export function StatusMessage({
    error,
}: {
    error: string
}) {
    if (!error) return null

    return (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.08] p-4 text-sm text-red-300">
            <span className="font-semibold">Analysis failed: </span>
            {error}
        </div>
    )
}
