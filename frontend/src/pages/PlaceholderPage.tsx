
import { Database, GitBranch, Workflow, BarChart3, Users, Settings } from 'lucide-react'

const pageConfig = {
    datasets: {
        title: 'Datasets',
        description: 'Upload, organize and manage your event logs.',
        icon: Database,
    },
    discovery: {
        title: 'Process Discovery',
        description: 'Discover the actual execution flow of your business processes.',
        icon: GitBranch,
    },
    journey: {
        title: 'Customer Journey',
        description: 'Understand how customers move through your process.',
        icon: Workflow,
    },
    analytics: {
        title: 'Analytics',
        description: 'Monitor process performance and operational metrics.',
        icon: BarChart3,
    },
    members: {
        title: 'Members',
        description: 'Manage your workspace members and permissions.',
        icon: Users,
    },
    settings: {
        title: 'Settings',
        description: 'Configure your workspace and account preferences.',
        icon: Settings,
    },
}

type PageKey = keyof typeof pageConfig

export default function PlaceholderPage({ page }: { page: PageKey }) {
    const config = pageConfig[page]
    const Icon = config.icon

    return (
        <div>
            <div className="mb-8">
                <p className="text-sm text-slate-500 mb-2">Workspace</p>
                <h1 className="text-3xl font-bold text-white">{config.title}</h1>
                <p className="text-slate-400 mt-2">{config.description}</p>
            </div>

            <div className="min-h-[380px] rounded-xl border border-dashed border-white/15 bg-[#111827] flex flex-col justify-center items-center text-center p-8">
                <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center mb-5">
                    <Icon size={30} className="text-blue-400" />
                </div>

                <h2 className="text-lg font-semibold text-white">
                    {config.title} workspace
                </h2>

                <p className="text-sm text-slate-500 max-w-md mt-2">
                    This module is being prepared. Real data and process intelligence
                    will be connected in the next development stages.
                </p>
            </div>
        </div>
    )
}
