import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    Users,
    ShieldCheck,
    UserCheck,
    UserX,
    Search,
    RefreshCw,
    Database,
    Shield,
    UserRound,
    Lock,
    Unlock,
    AlertCircle,
    X,
    FileText,
    Eye,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react'

import { useAuth } from '../../contexts/AuthContext'
import userService from '../../services/userService'
import type { User, UserRole } from '../../types/user'
import {
    datasetService,
    type DatasetSummary,
    type DatasetPreview,
} from '../../services/datasetService'

type FilterType = 'all' | 'active' | 'inactive'

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    if (bytes < 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    }
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatDate(date: string): string {
    return new Date(date).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    })
}

export default function MembersPage() {
    const { user: currentUser } = useAuth()

    const [users, setUsers] = useState<User[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState<FilterType>('all')
    const [updatingId, setUpdatingId] = useState<number | null>(null)

    const [allDatasets, setAllDatasets] = useState<DatasetSummary[]>([])
    const [selectedMember, setSelectedMember] = useState<User | null>(null)
    const [datasetsLoading, setDatasetsLoading] = useState(false)
    const [datasetsError, setDatasetsError] = useState('')

    const [previewDataset, setPreviewDataset] = useState<DatasetSummary | null>(null)
    const [preview, setPreview] = useState<DatasetPreview | null>(null)
    const [previewLoading, setPreviewLoading] = useState(false)
    const [previewError, setPreviewError] = useState('')

    const [previewPage, setPreviewPage] = useState(1)

    const currentUserId = Number(currentUser?.id)

    const fetchUsers = useCallback(async () => {
        try {
            setLoading(true)
            setError('')

            const data = await userService.getUsers()
            setUsers(data)
        } catch (err: any) {
            const status = err.response?.status

            if (status === 401) {
                setError('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.')
            } else if (status === 403) {
                setError('Bạn không có quyền truy cập trang quản lý thành viên.')
            } else {
                setError(
                    err.response?.data?.detail ||
                    'Không thể tải danh sách thành viên.'
                )
            }
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void fetchUsers()
    }, [fetchUsers])

    const activeUsers = users.filter(user => user.is_active).length
    const inactiveUsers = users.length - activeUsers
    const adminUsers = users.filter(user => user.role === 'admin').length

    const filteredUsers = useMemo(() => {
        return users.filter(user => {
            const keyword = search.toLowerCase().trim()

            const matchesSearch =
                user.full_name.toLowerCase().includes(keyword) ||
                user.email.toLowerCase().includes(keyword)

            const matchesFilter =
                filter === 'all' ||
                (filter === 'active' && user.is_active) ||
                (filter === 'inactive' && !user.is_active)

            return matchesSearch && matchesFilter
        })
    }, [users, search, filter])

    const memberDatasets = useMemo(() => {
        if (!selectedMember) return []
        return allDatasets.filter(
            dataset => dataset.owner_id === selectedMember.id
        )
    }, [allDatasets, selectedMember])

    const handleOpenDatasets = async (member: User) => {
        setSelectedMember(member)
        setPreviewDataset(null)
        setPreview(null)
        setPreviewError('')
        setDatasetsError('')
        setDatasetsLoading(true)

        try {
            const data = await datasetService.getAll()
            setAllDatasets(data)
        } catch (err: any) {
            setDatasetsError(
                err.response?.data?.detail ||
                'Không thể tải danh sách dataset.'
            )
        } finally {
            setDatasetsLoading(false)
        }
    }

    const handleOpenPreview = async (dataset: DatasetSummary) => {
        setPreviewDataset(dataset)
        setPreview(null)
        setPreviewError('')
        setPreviewPage(1)
        setPreviewLoading(true)

        try {
            const data = await datasetService.getPreview(dataset.id, 1, 20)
            setPreview(data)
        } catch (err: any) {
            setPreviewError(
                err.response?.data?.detail ||
                'Không thể tải dữ liệu xem trước.'
            )
        } finally {
            setPreviewLoading(false)
        }
    }

    const handlePreviewPage = async (page: number) => {
        if (!previewDataset || page < 1) return

        setPreviewLoading(true)
        setPreviewError('')

        try {
            const data = await datasetService.getPreview(
                previewDataset.id,
                page,
                20
            )
            setPreview(data)
            setPreviewPage(page)
        } catch (err: any) {
            setPreviewError(
                err.response?.data?.detail ||
                'Không thể tải trang dữ liệu này.'
            )
        } finally {
            setPreviewLoading(false)
        }
    }

    const closeDatasetModal = () => {
        setSelectedMember(null)
        setPreviewDataset(null)
        setPreview(null)
        setPreviewError('')
    }

    const handleRoleChange = async (
        targetUser: User,
        newRole: UserRole
    ) => {
        if (targetUser.id === currentUserId) {
            alert('Bạn không thể thay đổi quyền của chính mình.')
            return
        }

        if (targetUser.role === newRole) return

        const confirmed = window.confirm(
            `Bạn có chắc muốn đổi quyền của ${targetUser.full_name} thành ${newRole.toUpperCase()}?`
        )

        if (!confirmed) return

        try {
            setUpdatingId(targetUser.id)

            const updatedUser = await userService.updateUserRole(
                targetUser.id,
                newRole
            )

            setUsers(prev =>
                prev.map(user =>
                    user.id === updatedUser.id ? updatedUser : user
                )
            )
        } catch (err: any) {
            alert(
                err.response?.data?.detail ||
                'Không thể cập nhật quyền người dùng.'
            )
        } finally {
            setUpdatingId(null)
        }
    }

    const handleStatusChange = async (targetUser: User) => {
        if (targetUser.id === currentUserId && targetUser.is_active) {
            alert('Bạn không thể khóa chính tài khoản của mình.')
            return
        }

        const nextStatus = !targetUser.is_active

        const confirmed = window.confirm(
            `Bạn có chắc muốn ${nextStatus ? 'mở khóa' : 'khóa'} tài khoản ${targetUser.email}?`
        )

        if (!confirmed) return

        try {
            setUpdatingId(targetUser.id)

            const updatedUser = await userService.updateUserStatus(
                targetUser.id,
                nextStatus
            )

            setUsers(prev =>
                prev.map(user =>
                    user.id === updatedUser.id ? updatedUser : user
                )
            )
        } catch (err: any) {
            alert(
                err.response?.data?.detail ||
                'Không thể cập nhật trạng thái tài khoản.'
            )
        } finally {
            setUpdatingId(null)
        }
    }

    const stats = [
        {
            label: 'Total Members',
            value: users.length,
            icon: Users,
            color: 'text-blue-400',
            bg: 'bg-blue-500/10',
        },
        {
            label: 'Active Members',
            value: activeUsers,
            icon: UserCheck,
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/10',
        },
        {
            label: 'Administrators',
            value: adminUsers,
            icon: ShieldCheck,
            color: 'text-violet-400',
            bg: 'bg-violet-500/10',
        },
        {
            label: 'Inactive Members',
            value: inactiveUsers,
            icon: UserX,
            color: 'text-red-400',
            bg: 'bg-red-500/10',
        },
    ]

    return (
        <div className="space-y-7 text-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <ShieldCheck size={18} className="text-blue-400" />
                        <span className="text-xs font-bold tracking-widest text-blue-400 uppercase">
                            Management
                        </span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-bold text-white">
                        Member Management
                    </h1>

                    <p className="text-sm text-slate-400 mt-2">
                        Manage users, permissions and account status.
                    </p>
                </div>

                <button
                    onClick={fetchUsers}
                    disabled={loading}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-sm transition disabled:opacity-50"
                >
                    <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                    Refresh
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {stats.map(stat => {
                    const Icon = stat.icon

                    return (
                        <div
                            key={stat.label}
                            className="rounded-xl border border-white/10 bg-[#111827] p-5"
                        >
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-sm text-slate-400">{stat.label}</p>
                                    <p className="text-3xl font-bold text-white mt-3">
                                        {loading ? '—' : stat.value}
                                    </p>
                                </div>

                                <div className={`p-3 rounded-xl ${stat.bg}`}>
                                    <Icon size={21} className={stat.color} />
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>

            {error && (
                <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-red-300">
                    <AlertCircle size={20} />
                    <p className="text-sm">{error}</p>
                </div>
            )}

            <div className="rounded-xl border border-white/10 bg-[#111827] overflow-hidden">
                <div className="p-5 border-b border-white/10">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-semibold text-white">All Members</h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Manage workspace access and permissions
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <div className="relative">
                                <Search
                                    size={17}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                                />
                                <input
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                    placeholder="Search name or email..."
                                    className="w-full sm:w-64 pl-10 pr-4 py-2.5 rounded-lg bg-[#090d16] border border-white/10 text-sm text-white outline-none focus:border-blue-500/50"
                                />
                            </div>

                            <select
                                value={filter}
                                onChange={e => setFilter(e.target.value as FilterType)}
                                className="px-3 py-2.5 rounded-lg bg-[#090d16] border border-white/10 text-sm text-slate-300 outline-none focus:border-blue-500/50"
                            >
                                <option value="all">All members</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="p-16 text-center">
                        <RefreshCw size={28} className="animate-spin text-blue-400 mx-auto mb-4" />
                        <p className="text-sm text-slate-400">Loading members...</p>
                    </div>
                ) : error ? (
                    <div className="p-12 text-center text-slate-500 text-sm">
                        Unable to display members.
                    </div>
                ) : filteredUsers.length === 0 ? (
                    <div className="p-16 text-center">
                        <Users size={36} className="text-slate-600 mx-auto mb-3" />
                        <p className="text-white font-medium">No members found</p>
                        <p className="text-sm text-slate-500 mt-1">
                            Try changing your search or filter.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left min-w-[850px]">
                            <thead>
                                <tr className="border-b border-white/10 bg-white/[0.02]">
                                    {['Member', 'Role', 'Datasets', 'Status', 'Joined', 'Actions'].map(label => (
                                        <th
                                            key={label}
                                            className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500"
                                        >
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody>
                                {filteredUsers.map(member => {
                                    const isSelf = member.id === currentUserId
                                    const isUpdating = updatingId === member.id

                                    return (
                                        <tr
                                            key={member.id}
                                            className="border-b border-white/5 hover:bg-white/[0.02] transition"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 font-bold shrink-0">
                                                        {member.full_name.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-white truncate">
                                                            {member.full_name}
                                                            {isSelf && (
                                                                <span className="ml-2 text-xs text-blue-400">You</span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-1 truncate">
                                                            {member.email}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    {member.role === 'admin' ? (
                                                        <Shield size={15} className="text-violet-400" />
                                                    ) : (
                                                        <UserRound size={15} className="text-blue-400" />
                                                    )}
                                                    <select
                                                        value={member.role}
                                                        disabled={isSelf || isUpdating}
                                                        onChange={e => handleRoleChange(member, e.target.value as UserRole)}
                                                        className="bg-transparent text-sm text-slate-300 outline-none disabled:opacity-60 cursor-pointer"
                                                    >
                                                        <option value="admin" className="bg-[#111827]">Admin</option>
                                                        <option value="analyst" className="bg-[#111827]">Analyst</option>
                                                    </select>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <button
                                                    type="button"
                                                    onClick={() => void handleOpenDatasets(member)}
                                                    className="inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 hover:underline"
                                                    title={`Xem dataset của ${member.full_name}`}
                                                >
                                                    <Database size={15} />
                                                    <span>{member.dataset_count}</span>
                                                    <Eye size={13} />
                                                </button>
                                            </td>

                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${member.is_active
                                                            ? 'bg-emerald-500/10 text-emerald-400'
                                                            : 'bg-red-500/10 text-red-400'
                                                        }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${member.is_active ? 'bg-emerald-400' : 'bg-red-400'
                                                            }`}
                                                    />
                                                    {member.is_active ? 'Active' : 'Inactive'}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 text-sm text-slate-400">
                                                {formatDate(member.created_at)}
                                            </td>

                                            <td className="px-5 py-4">
                                                <button
                                                    type="button"
                                                    disabled={isSelf || isUpdating}
                                                    onClick={() => void handleStatusChange(member)}
                                                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${member.is_active
                                                            ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                                                            : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                                                        }`}
                                                >
                                                    {member.is_active ? <Lock size={14} /> : <Unlock size={14} />}
                                                    {isUpdating
                                                        ? 'Updating...'
                                                        : member.is_active
                                                            ? 'Deactivate'
                                                            : 'Activate'}
                                                </button>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {!loading && !error && (
                    <div className="px-5 py-4 border-t border-white/10 flex justify-between items-center">
                        <p className="text-xs text-slate-500">
                            Showing {filteredUsers.length} of {users.length} members
                        </p>
                        <span className="text-xs text-slate-500">FlowMetrics Workspace</span>
                    </div>
                )}
            </div>

            {selectedMember && (
                <div
                    className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={closeDatasetModal}
                >
                    <div
                        className="w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-2xl border border-white/10 bg-[#111827] shadow-2xl flex flex-col"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="p-5 border-b border-white/10 flex items-start justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2 text-blue-400 mb-2">
                                    <Database size={18} />
                                    <span className="text-xs font-bold uppercase tracking-widest">
                                        Member datasets
                                    </span>
                                </div>
                                <h2 className="text-xl font-bold text-white">
                                    {previewDataset ? previewDataset.name : `Datasets của ${selectedMember.full_name}`}
                                </h2>
                                <p className="text-sm text-slate-400 mt-1">
                                    {selectedMember.email}
                                    {!previewDataset && ` · ${memberDatasets.length} dataset(s)`}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={closeDatasetModal}
                                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                                aria-label="Close"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {previewDataset ? (
                            <div className="flex-1 min-h-0 overflow-auto p-5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPreviewDataset(null)
                                        setPreview(null)
                                        setPreviewError('')
                                    }}
                                    className="inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 mb-4"
                                >
                                    <ChevronLeft size={16} />
                                    Back to member datasets
                                </button>

                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                                    <div className="rounded-lg bg-white/[0.04] p-3">
                                        <p className="text-xs text-slate-500">Format</p>
                                        <p className="text-sm text-white mt-1">{previewDataset.file_format.toUpperCase()}</p>
                                    </div>
                                    <div className="rounded-lg bg-white/[0.04] p-3">
                                        <p className="text-xs text-slate-500">File size</p>
                                        <p className="text-sm text-white mt-1">{formatBytes(previewDataset.file_size_bytes)}</p>
                                    </div>
                                    <div className="rounded-lg bg-white/[0.04] p-3">
                                        <p className="text-xs text-slate-500">Records</p>
                                        <p className="text-sm text-white mt-1">{previewDataset.record_count ?? '—'}</p>
                                    </div>
                                    <div className="rounded-lg bg-white/[0.04] p-3">
                                        <p className="text-xs text-slate-500">Uploaded</p>
                                        <p className="text-sm text-white mt-1">{formatDate(previewDataset.created_at)}</p>
                                    </div>
                                </div>

                                {previewError && (
                                    <p className="text-sm text-red-400 mb-4">{previewError}</p>
                                )}

                                {previewLoading ? (
                                    <div className="py-14 text-center text-slate-400">
                                        <RefreshCw size={24} className="animate-spin mx-auto mb-3" />
                                        Loading preview...
                                    </div>
                                ) : preview ? (
                                    <>
                                        <div className="overflow-auto rounded-lg border border-white/10">
                                            <table className="min-w-full text-left text-xs">
                                                <thead className="bg-white/[0.04]">
                                                    <tr>
                                                        {preview.columns.map(column => (
                                                            <th key={column} className="px-3 py-3 text-slate-300 font-semibold whitespace-nowrap">
                                                                {column}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {preview.rows.map((row, index) => (
                                                        <tr key={index} className="border-t border-white/5 hover:bg-white/[0.02]">
                                                            {preview.columns.map(column => (
                                                                <td key={column} className="px-3 py-2.5 text-slate-400 whitespace-nowrap max-w-[260px] truncate">
                                                                    {row[column] == null ? '—' : String(row[column])}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        <div className="flex items-center justify-between mt-4">
                                            <p className="text-xs text-slate-500">
                                                {preview.total_rows.toLocaleString('vi-VN')} total rows · Page {preview.page}
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={previewPage <= 1 || previewLoading}
                                                    onClick={() => void handlePreviewPage(previewPage - 1)}
                                                    className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 disabled:opacity-30"
                                                >
                                                    <ChevronLeft size={16} />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={!preview || preview.rows.length < preview.page_size || previewLoading}
                                                    onClick={() => void handlePreviewPage(previewPage + 1)}
                                                    className="p-2 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 disabled:opacity-30"
                                                >
                                                    <ChevronRight size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                ) : null}
                            </div>
                        ) : (
                            <div className="flex-1 min-h-0 overflow-auto p-5">
                                {datasetsLoading ? (
                                    <div className="py-14 text-center text-slate-400">
                                        <RefreshCw size={26} className="animate-spin mx-auto mb-3" />
                                        Loading datasets...
                                    </div>
                                ) : datasetsError ? (
                                    <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-300">
                                        {datasetsError}
                                    </div>
                                ) : memberDatasets.length === 0 ? (
                                    <div className="py-14 text-center">
                                        <Database size={36} className="mx-auto text-slate-600 mb-3" />
                                        <p className="text-white font-medium">Thành viên chưa có dataset</p>
                                        <p className="text-sm text-slate-500 mt-1">
                                            Dataset được tải lên bởi thành viên này sẽ xuất hiện ở đây.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {memberDatasets.map(dataset => (
                                            <div
                                                key={dataset.id}
                                                className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl border border-white/10 bg-white/[0.02]"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="p-3 rounded-lg bg-blue-500/10 text-blue-400 shrink-0">
                                                        <FileText size={21} />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-white truncate">
                                                            {dataset.name}
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-1 truncate">
                                                            {dataset.original_filename}
                                                        </p>
                                                        <p className="text-xs text-slate-400 mt-1">
                                                            {dataset.file_format.toUpperCase()} · {formatBytes(dataset.file_size_bytes)} · {dataset.record_count ?? '—'} records
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-1">
                                                            Uploaded {formatDate(dataset.created_at)}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3 shrink-0">
                                                    <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 capitalize">
                                                        {dataset.status}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleOpenPreview(dataset)}
                                                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 text-xs font-medium"
                                                    >
                                                        <Eye size={14} />
                                                        Preview
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}