import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import {
    Database,
    Upload,
    FileText,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    Loader2,
    UserRound,
} from 'lucide-react'

import {
    datasetService,
    type DatasetSummary,
} from '../../services/datasetService'
import { useAuth } from '../../contexts/AuthContext'
import userService from '../../services/userService'
import type { User } from '../../types/user'

const MAX_FILE_SIZE = 700 * 1024 * 1024

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`
    }

    if (bytes < 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    }

    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function getErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const detail = error.response?.data?.detail

        if (typeof detail === 'string') return detail
        if (detail) return JSON.stringify(detail)

        if (error.code === 'ECONNABORTED') {
            return 'Upload timed out. Please try again.'
        }

        if (!error.response) {
            return 'Unable to connect to server. Check your connection and backend.'
        }

        return error.message || 'Unable to upload dataset.'
    }

    if (error instanceof Error) return error.message

    return 'An unexpected error occurred.'
}

export default function DatasetPage() {
    const { user: currentUser } = useAuth()
    const isAdmin = currentUser?.role?.toLowerCase() === 'admin'

    const [datasets, setDatasets] = useState<DatasetSummary[]>([])
    const [members, setMembers] = useState<User[]>([])
    const [selectedFile, setSelectedFile] = useState<File | null>(null)
    const [datasetName, setDatasetName] = useState('')

    const [loading, setLoading] = useState(true)
    const [uploading, setUploading] = useState(false)
    const [uploadProgress, setUploadProgress] = useState(0)

    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const loadDatasets = async () => {
        setLoading(true)
        setError('')

        try {
            const data = await datasetService.getAll()
            setDatasets(data)

            // Chỉ Admin cần danh sách thành viên để hiển thị người tải lên.
            if (isAdmin) {
                try {
                    const userData = await userService.getUsers()
                    setMembers(userData)
                } catch {
                    // Không làm hỏng danh sách dataset nếu không tải được tên thành viên.
                    setMembers([])
                }
            }
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadDatasets()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAdmin])

    const memberNameById = new Map(
        members.map(member => [member.id, member.full_name])
    )

    const handleFileChange = (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0] ?? null

        setSelectedFile(null)
        setError('')
        setSuccess('')
        setUploadProgress(0)

        if (!file) return

        const extension = file.name.split('.').pop()?.toLowerCase()

        if (!['csv', 'xes'].includes(extension ?? '')) {
            setError('Only CSV and XES files are supported.')
            event.target.value = ''
            return
        }

        if (file.size === 0) {
            setError('The selected file is empty.')
            event.target.value = ''
            return
        }

        if (file.size > MAX_FILE_SIZE) {
            setError(
                `File size must not exceed ${MAX_FILE_SIZE / (1024 * 1024)} MB.`
            )
            event.target.value = ''
            return
        }

        setSelectedFile(file)
    }

    const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()

        if (!selectedFile) {
            setError('Please select a CSV or XES file first.')
            return
        }

        setUploading(true)
        setUploadProgress(0)
        setError('')
        setSuccess('')

        try {
            const uploaded = await datasetService.upload(
                selectedFile,
                datasetName.trim() || undefined,
                (progress) => {
                    setUploadProgress(progress)
                }
            )

            setUploadProgress(100)

            setSuccess(
                `Dataset "${uploaded.name}" uploaded successfully.`
            )

            setSelectedFile(null)
            setDatasetName('')

            const fileInput = document.getElementById(
                'dataset-file'
            ) as HTMLInputElement | null

            if (fileInput) fileInput.value = ''

            await loadDatasets()
        } catch (err) {
            setError(getErrorMessage(err))
        } finally {
            setUploading(false)
        }
    }

    return (
        <div className="space-y-8">
            {/* Page Header */}
            <div>
                <p className="text-sm text-slate-500 mb-2">
                    Workspace / Datasets
                </p>

                <h1 className="text-3xl font-bold text-white">
                    {isAdmin ? 'All Datasets' : 'Your Datasets'}
                </h1>

                <p className="text-slate-400 mt-2">
                    {isAdmin
                        ? 'View and manage event logs uploaded by all workspace members.'
                        : 'Upload, organize and manage your event logs.'}
                </p>
            </div>

            {/* Upload Section */}
            <section className="bg-[#111827] border border-white/10 rounded-xl p-6">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 rounded-lg bg-blue-500/10">
                        <Upload className="text-blue-400" size={22} />
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            Upload Dataset
                        </h2>

                        <p className="text-sm text-slate-500">
                            Import your event log into FlowMetrics.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleUpload} className="space-y-5">
                    <div>
                        <label
                            htmlFor="dataset-file"
                            className="block text-sm text-slate-300 mb-2"
                        >
                            Select file
                        </label>

                        <label
                            htmlFor="dataset-file"
                            className={`flex flex-col items-center justify-center border-2 border-dashed border-white/15 rounded-xl p-8 transition-colors ${uploading
                                    ? 'opacity-50 cursor-not-allowed'
                                    : 'hover:border-blue-500/50 cursor-pointer'
                                }`}
                        >
                            <Upload
                                size={30}
                                className="text-blue-400 mb-3"
                            />

                            <span className="text-white font-medium text-center break-all">
                                {selectedFile
                                    ? selectedFile.name
                                    : 'Choose a CSV or XES file'}
                            </span>

                            <span className="text-xs text-slate-500 mt-2">
                                Maximum file size: 700 MB
                            </span>

                            <input
                                id="dataset-file"
                                type="file"
                                accept=".csv,.xes"
                                onChange={handleFileChange}
                                disabled={uploading}
                                className="hidden"
                            />
                        </label>

                        {selectedFile && (
                            <div className="mt-3 flex justify-between text-xs text-slate-400">
                                <span>Selected file size</span>
                                <span className="text-blue-400">
                                    {formatBytes(selectedFile.size)}
                                </span>
                            </div>
                        )}
                    </div>

                    <div>
                        <label
                            htmlFor="dataset-name"
                            className="block text-sm text-slate-300 mb-2"
                        >
                            Dataset name
                            <span className="text-slate-500 ml-2">
                                (Optional)
                            </span>
                        </label>

                        <input
                            id="dataset-name"
                            type="text"
                            value={datasetName}
                            onChange={(event) =>
                                setDatasetName(event.target.value)
                            }
                            disabled={uploading}
                            placeholder="Enter a name for your dataset"
                            maxLength={255}
                            className="w-full bg-[#0B1120] border border-white/10 rounded-lg px-4 py-3 text-white placeholder:text-slate-600 outline-none focus:border-blue-500 disabled:opacity-50"
                        />
                    </div>

                    {/* Upload Progress */}
                    {uploading && (
                        <div className="space-y-2">
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-slate-300">
                                    Uploading dataset...
                                </span>

                                <span className="text-sm font-medium text-blue-400 tabular-nums">
                                    {uploadProgress}%
                                </span>
                            </div>

                            <div
                                className="w-full h-2 bg-slate-700 rounded-full overflow-hidden"
                                role="progressbar"
                                aria-valuenow={uploadProgress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div
                                    className="h-full bg-blue-500 rounded-full transition-all duration-200"
                                    style={{
                                        width: `${uploadProgress}%`,
                                    }}
                                />
                            </div>

                            <p className="text-xs text-slate-500">
                                Please keep this page open until the upload finishes.
                            </p>
                        </div>
                    )}

                    {error && (
                        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                            <AlertCircle
                                size={18}
                                className="shrink-0 mt-0.5"
                            />
                            <span>{error}</span>
                        </div>
                    )}

                    {success && (
                        <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
                            <CheckCircle2
                                size={18}
                                className="shrink-0"
                            />
                            <span>{success}</span>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={!selectedFile || uploading}
                        className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-400 text-white px-5 py-3 rounded-lg font-medium transition-colors"
                    >
                        {uploading ? (
                            <>
                                <Loader2
                                    size={18}
                                    className="animate-spin"
                                />
                                Uploading {uploadProgress}%
                            </>
                        ) : (
                            <>
                                <Upload size={18} />
                                Upload Dataset
                            </>
                        )}
                    </button>
                </form>
            </section>

            {/* Dataset List */}
            <section className="bg-[#111827] border border-white/10 rounded-xl">
                <div className="p-5 border-b border-white/10 flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            {isAdmin ? 'All Workspace Datasets' : 'Your Datasets'}
                        </h2>

                        <p className="text-sm text-slate-500 mt-1">
                            {datasets.length} dataset(s)
                        </p>
                    </div>

                    <button
                        onClick={() => void loadDatasets()}
                        disabled={loading || uploading}
                        className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={loading ? 'animate-spin' : ''}
                        />
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <div className="py-14 text-center text-slate-400">
                        <Loader2
                            size={26}
                            className="animate-spin mx-auto mb-3"
                        />
                        Loading datasets...
                    </div>
                ) : datasets.length === 0 ? (
                    <div className="py-14 text-center">
                        <Database
                            size={38}
                            className="mx-auto text-slate-600 mb-4"
                        />

                        <p className="text-white font-medium">
                            No datasets yet
                        </p>

                        <p className="text-sm text-slate-500 mt-2">
                            Upload your first event log to get started.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-white/5">
                        {datasets.map((dataset) => (
                            <div
                                key={dataset.id}
                                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02]"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className="p-3 rounded-lg bg-blue-500/10 text-blue-400 shrink-0">
                                        <FileText size={22} />
                                    </div>

                                    <div className="min-w-0">
                                        <p className="text-white font-medium truncate">
                                            {dataset.name}
                                        </p>

                                        <p className="text-xs text-slate-500 mt-1 truncate">
                                            {dataset.original_filename}
                                        </p>

                                        <p className="text-xs text-slate-500 mt-1">
                                            {dataset.file_format.toUpperCase()}
                                            {' · '}
                                            {formatBytes(dataset.file_size_bytes)}
                                            {' · '}
                                            {dataset.record_count ?? '—'} records
                                        </p>

                                        {isAdmin && (
                                            <p className="flex items-center gap-1.5 text-xs text-blue-400 mt-2">
                                                <UserRound size={13} />
                                                Uploaded by:{' '}
                                                {memberNameById.get(dataset.owner_id) ??
                                                    `User #${dataset.owner_id}`}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 shrink-0">
                                    <span className="text-xs text-slate-400">
                                        {new Date(
                                            dataset.created_at
                                        ).toLocaleDateString('vi-VN')}
                                    </span>

                                    <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 capitalize">
                                        {dataset.status}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    )
}