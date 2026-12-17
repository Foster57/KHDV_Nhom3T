
import { useEffect, useState } from 'react'
import {
    FolderKanban,
    Activity,
    CheckCircle2,
    Clock3,
    ArrowUpRight,
    Plus,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { projectService, type Project } from '../../services/projectService'

export default function OverviewPage() {
    const [projects, setProjects] = useState<Project[]>([])
    const navigate = useNavigate()

    useEffect(() => {
        setProjects(projectService.getAll())
    }, [])

    const stats = [
        {
            label: 'Total Projects',
            value: projects.length,
            icon: FolderKanban,
            color: 'text-blue-400',
            bg: 'bg-blue-400/10',
        },
        {
            label: 'Active Projects',
            value: projects.filter(p => p.status === 'active').length,
            icon: Activity,
            color: 'text-emerald-400',
            bg: 'bg-emerald-400/10',
        },
        {
            label: 'Completed Projects',
            value: projects.filter(p => p.status === 'completed').length,
            icon: CheckCircle2,
            color: 'text-purple-400',
            bg: 'bg-purple-400/10',
        },
        {
            label: 'Draft Projects',
            value: projects.filter(p => p.status === 'draft').length,
            icon: Clock3,
            color: 'text-amber-400',
            bg: 'bg-amber-400/10',
        },
    ]

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row justify-between gap-4">
                <div>
                    <p className="text-sm text-slate-500 mb-2">
                        Workspace / Overview
                    </p>
                    <h1 className="text-3xl font-bold text-white">
                        Welcome to FlowMetrics
                    </h1>
                    <p className="text-slate-400 mt-2">
                        Your customer journey intelligence workspace.
                    </p>
                </div>

                <button
                    onClick={() => navigate('/app/projects')}
                    className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl h-fit"
                >
                    <Plus size={18} />
                    Manage Projects
                </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {stats.map(item => {
                    const Icon = item.icon

                    return (
                        <div
                            key={item.label}
                            className="bg-[#111827] border border-white/10 rounded-xl p-5"
                        >
                            <div className="flex justify-between items-center">
                                <p className="text-sm text-slate-400">{item.label}</p>
                                <div className={`p-2.5 rounded-lg ${item.bg}`}>
                                    <Icon size={20} className={item.color} />
                                </div>
                            </div>
                            <p className="text-3xl font-bold text-white mt-5">
                                {item.value}
                            </p>
                            <p className="text-xs text-slate-500 mt-2">
                                Current workspace
                            </p>
                        </div>
                    )
                })}
            </div>

            <div className="bg-[#111827] border border-white/10 rounded-xl">
                <div className="p-5 border-b border-white/10 flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-semibold text-white">
                            Recent Projects
                        </h2>
                        <p className="text-sm text-slate-500 mt-1">
                            Your recently updated projects
                        </p>
                    </div>

                    <button
                        onClick={() => navigate('/app/projects')}
                        className="text-sm text-blue-400 hover:text-blue-300 flex items-center gap-1"
                    >
                        View all <ArrowUpRight size={15} />
                    </button>
                </div>

                {projects.length === 0 ? (
                    <div className="text-center py-14">
                        <FolderKanban size={38} className="mx-auto text-slate-600 mb-4" />
                        <p className="text-white font-medium">No projects yet</p>
                        <p className="text-sm text-slate-500 mt-2">
                            Create your first project to start analyzing customer journeys.
                        </p>
                        <button
                            onClick={() => navigate('/app/projects')}
                            className="mt-5 text-sm bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg"
                        >
                            Create Project
                        </button>
                    </div>
                ) : (
                    <div className="divide-y divide-white/5">
                        {projects.slice(0, 5).map(project => (
                            <div
                                key={project.id}
                                className="p-5 flex justify-between items-center gap-4 hover:bg-white/[0.02]"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className="p-3 rounded-lg bg-blue-500/10 text-blue-400">
                                        <FolderKanban size={20} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-white font-medium truncate">
                                            {project.name}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-1">
                                            Updated {new Date(project.updatedAt).toLocaleDateString()}
                                        </p>
                                    </div>
                                </div>

                                <span className="text-xs text-slate-400 capitalize shrink-0">
                                    {project.status}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="bg-gradient-to-r from-blue-600/15 to-purple-600/10 border border-blue-500/20 rounded-xl p-6">
                <h2 className="text-lg font-semibold text-white">
                    Customer Journey Intelligence
                </h2>
                <p className="text-sm text-slate-400 mt-2 max-w-2xl">
                    Upload event logs, discover business processes, analyze customer
                    journeys and identify opportunities for process improvement.
                </p>
                <button
                    onClick={() => navigate('/app/datasets')}
                    className="mt-5 text-sm text-blue-400 hover:text-blue-300"
                >
                    Explore datasets →
                </button>
            </div>
        </div>
    )
}
