
import { useEffect, useMemo, useState } from 'react'
import {
    Plus, Search, FolderKanban, Pencil, Trash2,
    X, CalendarDays, ArrowUpRight
} from 'lucide-react'
import {
    projectService,
    type Project,
    type ProjectStatus
} from '../../services/projectService'

const statusConfig: Record<ProjectStatus, { label: string; color: string }> = {
    active: { label: 'Active', color: 'text-emerald-400 bg-emerald-400/10' },
    completed: { label: 'Completed', color: 'text-blue-400 bg-blue-400/10' },
    draft: { label: 'Draft', color: 'text-amber-400 bg-amber-400/10' },
}

export default function ProjectListPage() {
    const [projects, setProjects] = useState<Project[]>([])
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState('all')
    const [modalOpen, setModalOpen] = useState(false)
    const [editing, setEditing] = useState<Project | null>(null)
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [status, setStatus] = useState<ProjectStatus>('active')
    const [error, setError] = useState('')

    const loadProjects = () => {
        setProjects(projectService.getAll())
    }

    useEffect(() => {
        loadProjects()
    }, [])

    const filteredProjects = useMemo(() => {
        return projects.filter(project => {
            const matchesSearch =
                project.name.toLowerCase().includes(search.toLowerCase()) ||
                project.description.toLowerCase().includes(search.toLowerCase())

            const matchesStatus =
                filter === 'all' || project.status === filter

            return matchesSearch && matchesStatus
        })
    }, [projects, search, filter])

    const openCreate = () => {
        setEditing(null)
        setName('')
        setDescription('')
        setStatus('active')
        setError('')
        setModalOpen(true)
    }

    const openEdit = (project: Project) => {
        setEditing(project)
        setName(project.name)
        setDescription(project.description)
        setStatus(project.status)
        setError('')
        setModalOpen(true)
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        if (!name.trim()) {
            setError('Please enter a project name.')
            return
        }

        if (name.trim().length < 3) {
            setError('Project name must have at least 3 characters.')
            return
        }

        try {
            if (editing) {
                projectService.update(editing.id, {
                    name,
                    description,
                    status,
                })
            } else {
                projectService.create({
                    name,
                    description,
                    status,
                })
            }

            loadProjects()
            setModalOpen(false)
        } catch {
            setError('Unable to save project.')
        }
    }

    const handleDelete = (project: Project) => {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${project.name}"?`
        )

        if (!confirmed) return

        projectService.delete(project.id)
        loadProjects()
    }

    return (
        <div className="space-y-7">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <p className="text-sm text-slate-500 mb-2">
                        Workspace / Management
                    </p>
                    <h1 className="text-3xl font-bold text-white">
                        Projects
                    </h1>
                    <p className="text-slate-400 mt-2">
                        Manage your process intelligence projects.
                    </p>
                </div>

                <button
                    onClick={openCreate}
                    className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl font-medium transition"
                >
                    <Plus size={18} />
                    Create Project
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                    { label: 'Total Projects', value: projects.length },
                    { label: 'Active Projects', value: projects.filter(p => p.status === 'active').length },
                    { label: 'Completed Projects', value: projects.filter(p => p.status === 'completed').length },
                ].map(item => (
                    <div key={item.label} className="bg-[#111827] border border-white/10 rounded-xl p-5">
                        <p className="text-sm text-slate-400">{item.label}</p>
                        <p className="text-3xl font-bold text-white mt-3">{item.value}</p>
                    </div>
                ))}
            </div>

            <div className="bg-[#111827] border border-white/10 rounded-xl p-5">
                <div className="flex flex-col md:flex-row gap-3 justify-between">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-3 text-slate-500" size={18} />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Search projects..."
                            className="w-full bg-[#090d16] border border-white/10 rounded-lg py-2.5 pl-10 pr-4 text-white outline-none focus:border-blue-500"
                        />
                    </div>

                    <select
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        className="bg-[#090d16] border border-white/10 rounded-lg px-4 py-2.5 text-slate-300 outline-none"
                    >
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="completed">Completed</option>
                        <option value="draft">Draft</option>
                    </select>
                </div>
            </div>

            {filteredProjects.length === 0 ? (
                <div className="bg-[#111827] border border-white/10 rounded-xl p-12 text-center">
                    <FolderKanban size={42} className="mx-auto text-slate-600 mb-4" />
                    <h3 className="text-white font-semibold text-lg">
                        {projects.length === 0 ? 'No projects yet' : 'No matching projects'}
                    </h3>
                    <p className="text-slate-400 text-sm mt-2">
                        {projects.length === 0
                            ? 'Create your first project to get started.'
                            : 'Try another search or filter.'}
                    </p>
                    {projects.length === 0 && (
                        <button
                            onClick={openCreate}
                            className="mt-5 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg"
                        >
                            Create your first project
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredProjects.map(project => (
                        <div
                            key={project.id}
                            className="bg-[#111827] border border-white/10 rounded-xl p-5 hover:border-blue-500/40 transition"
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
                                    <FolderKanban size={22} />
                                </div>

                                <span className={`text-xs px-3 py-1 rounded-full ${statusConfig[project.status].color}`}>
                                    {statusConfig[project.status].label}
                                </span>
                            </div>

                            <h3 className="text-lg font-semibold text-white mt-5 break-words">
                                {project.name}
                            </h3>

                            <p className="text-sm text-slate-400 mt-2 min-h-10 line-clamp-2">
                                {project.description || 'No description provided.'}
                            </p>

                            <div className="flex items-center gap-2 text-xs text-slate-500 mt-5">
                                <CalendarDays size={14} />
                                Created {new Date(project.createdAt).toLocaleDateString()}
                            </div>

                            <div className="border-t border-white/10 mt-5 pt-4 flex justify-between items-center">
                                <span className="text-xs text-slate-500">Project workspace</span>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => openEdit(project)}
                                        title="Edit project"
                                        className="p-2 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-blue-400/10"
                                    >
                                        <Pencil size={16} />
                                    </button>

                                    <button
                                        onClick={() => handleDelete(project)}
                                        title="Delete project"
                                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-400/10"
                                    >
                                        <Trash2 size={16} />
                                    </button>

                                    <ArrowUpRight size={17} className="text-slate-600 mt-2" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {modalOpen && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                    <div className="w-full max-w-lg bg-[#111827] border border-white/10 rounded-2xl p-6 shadow-2xl">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-xl font-bold text-white">
                                {editing ? 'Edit Project' : 'Create New Project'}
                            </h2>
                            <button
                                onClick={() => setModalOpen(false)}
                                className="text-slate-400 hover:text-white"
                            >
                                <X size={21} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div>
                                <label className="block text-sm text-slate-300 mb-2">
                                    Project Name *
                                </label>
                                <input
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder="e.g. E-commerce Customer Journey"
                                    maxLength={120}
                                    className="w-full bg-[#090d16] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-blue-500"
                                />
                            </div>

                            <div>
                                <label className="block text-sm text-slate-300 mb-2">
                                    Description
                                </label>
                                <textarea
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                    placeholder="Describe your project..."
                                    rows={4}
                                    maxLength={1000}
                                    className="w-full bg-[#090d16] border border-white/10 rounded-lg px-4 py-3 text-white outline-none focus:border-blue-500 resize-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm text-slate-300 mb-2">
                                    Status
                                </label>
                                <select
                                    value={status}
                                    onChange={e => setStatus(e.target.value as ProjectStatus)}
                                    className="w-full bg-[#090d16] border border-white/10 rounded-lg px-4 py-3 text-white outline-none"
                                >
                                    <option value="active">Active</option>
                                    <option value="draft">Draft</option>
                                    <option value="completed">Completed</option>
                                </select>
                            </div>

                            {error && (
                                <p className="text-sm text-red-400">{error}</p>
                            )}

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="px-4 py-2.5 rounded-lg border border-white/10 text-slate-300 hover:bg-white/5"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                                >
                                    {editing ? 'Save Changes' : 'Create Project'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
