
import { useState } from 'react'
import {
    Outlet,
    NavLink,
    useLocation,
    useNavigate,
} from 'react-router-dom'

import {
    Activity,
    FolderKanban,
    BarChart3,
    Bell,
    ChevronDown,
    Database,
    GitBranch,
    LayoutDashboard,
    Settings,
    Users,
    Workflow,
    LogOut,
    Menu,
    X,
    UserCircle,
    ShieldCheck,
} from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'

export default function DashboardLayout() {
    const { user, logout } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()

    const [sidebarOpen, setSidebarOpen] = useState(false)
    const [profileOpen, setProfileOpen] = useState(false)

    // Check user role
    const isAdmin = user?.role?.toLowerCase() === 'admin'

    // Workspace navigation
    const workspaceItems = [
        { label: 'Overview', path: '/app', icon: LayoutDashboard, end: true },
        { label: 'Projects', path: '/app/projects', icon: FolderKanban },
        { label: 'Process Discovery', path: '/app/discovery', icon: GitBranch },
        { label: 'Customer Journey', path: '/app/journey', icon: Workflow },
        { label: 'Analytics', path: '/app/analytics', icon: BarChart3 },
        { label: 'Datasets', path: '/app/datasets', icon: Database },
    ]

    // Management navigation
    // Members is only visible to Admin
    const managementItems = [
        ...(isAdmin
            ? [{ label: 'Members', path: '/app/members', icon: Users }]
            : []),
        { label: 'Settings', path: '/app/settings', icon: Settings },
    ]

    const groups = [
        {
            title: 'WORKSPACE',
            items: workspaceItems,
        },
        {
            title: 'MANAGEMENT',
            items: managementItems,
        },
    ]

    const currentPage = groups
        .flatMap(group => group.items)
        .find(item =>
            'end' in item && item.end
                ? location.pathname === item.path
                : location.pathname === item.path ||
                location.pathname.startsWith(item.path + '/')
        )

    const handleLogout = () => {
        logout()
        navigate('/login', { replace: true })
    }

    const displayName = user?.full_name || user?.email || 'User'
    const initial = displayName.charAt(0).toUpperCase()

    return (
        <div className="min-h-screen flex bg-[#090d16] text-slate-200">

            {/* Mobile sidebar overlay */}
            {sidebarOpen && (
                <button
                    aria-label="Close sidebar"
                    onClick={() => setSidebarOpen(false)}
                    className="fixed inset-0 z-40 bg-black/70 lg:hidden"
                />
            )}

            {/* Sidebar */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-white/10 bg-[#0d121e] flex flex-col transition-transform duration-300 lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
            >

                {/* Brand */}
                <div className="h-20 px-6 flex items-center justify-between border-b border-white/10 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
                            <Workflow size={23} className="text-white" />
                        </div>

                        <div>
                            <h1 className="font-bold text-white">FlowMetrics</h1>
                            <p className="text-xs text-slate-500">
                                Process Intelligence
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={() => setSidebarOpen(false)}
                        className="lg:hidden text-slate-400 hover:text-white"
                        aria-label="Close menu"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Workspace selector */}
                <div className="p-4">
                    <div className="w-full flex justify-between items-center rounded-lg border border-white/10 bg-white/5 p-3">
                        <span className="flex items-center gap-2 text-sm">
                            <Activity size={17} className="text-blue-400" />
                            My Workspace
                        </span>
                        <ChevronDown size={15} className="text-slate-500" />
                    </div>
                </div>

                {/* Navigation */}
                <div className="flex-1 overflow-y-auto">
                    {groups.map(group => (
                        <div key={group.title} className="mb-5">
                            <p className="px-5 py-3 text-[11px] font-bold tracking-widest text-slate-500">
                                {group.title}
                            </p>

                            <nav className="px-3 space-y-1">
                                {group.items.map(item => {
                                    const Icon = item.icon

                                    return (
                                        <NavLink
                                            key={item.path}
                                            to={item.path}
                                            end={'end' in item ? Boolean(item.end) : false}
                                            onClick={() => setSidebarOpen(false)}
                                            className={({ isActive }) =>
                                                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${isActive
                                                    ? 'bg-blue-500/15 text-blue-400 border border-blue-500/10'
                                                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                                                }`
                                            }
                                        >
                                            <Icon size={18} />
                                            {item.label}
                                        </NavLink>
                                    )
                                })}
                            </nav>
                        </div>
                    ))}
                </div>

                {/* Workspace promotion */}
                <div className="mt-auto p-4 border-t border-white/10 shrink-0">
                    <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 p-4">
                        <p className="text-sm font-semibold text-blue-400 mb-2">
                            Pro Workspace
                        </p>
                        <p className="text-xs text-slate-400">
                            Advanced process intelligence for your team.
                        </p>
                    </div>
                </div>
            </aside>

            {/* Main content */}
            <main className="flex-1 min-w-0 min-h-screen">

                {/* Header */}
                <header className="h-20 px-4 sm:px-6 lg:px-8 border-b border-white/10 flex justify-between items-center bg-[#090d16] sticky top-0 z-30">

                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            onClick={() => setSidebarOpen(true)}
                            className="lg:hidden text-slate-400 hover:text-white"
                            aria-label="Open menu"
                        >
                            <Menu size={23} />
                        </button>

                        <div className="text-sm text-slate-500 truncate">
                            <span className="hidden sm:inline">Workspace</span>
                            <span className="hidden sm:inline mx-2">/</span>
                            <span className="text-white">
                                {currentPage?.label || 'Application'}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-5">

                        {/* Notification */}
                        <button
                            type="button"
                            aria-label="Notifications"
                            className="relative text-slate-400 hover:text-white transition"
                        >
                            <Bell size={19} />
                        </button>

                        {/* User profile */}
                        <div className="relative">
                            <button
                                onClick={() => setProfileOpen(!profileOpen)}
                                className="flex items-center gap-2 hover:bg-white/5 rounded-lg p-2 transition"
                            >
                                <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white">
                                    {initial}
                                </div>

                                <span className="hidden sm:block text-sm text-slate-200 max-w-32 truncate">
                                    {displayName}
                                </span>

                                <ChevronDown size={15} className="text-slate-400" />
                            </button>

                            {profileOpen && (
                                <>
                                    <button
                                        aria-label="Close profile menu"
                                        className="fixed inset-0 z-40 cursor-default"
                                        onClick={() => setProfileOpen(false)}
                                    />

                                    <div className="absolute right-0 top-14 z-50 w-60 bg-[#111827] border border-white/10 rounded-xl shadow-2xl p-2">

                                        {/* User information */}
                                        <div className="px-3 py-3 border-b border-white/10">
                                            <p className="text-sm font-semibold text-white truncate">
                                                {displayName}
                                            </p>

                                            <p className="text-xs text-slate-500 mt-1 truncate">
                                                {user?.email || ''}
                                            </p>

                                            {/* Role badge */}
                                            <div className="mt-3">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${isAdmin
                                                        ? 'bg-blue-500/15 text-blue-400 border border-blue-500/20'
                                                        : 'bg-slate-500/15 text-slate-400 border border-slate-500/20'
                                                        }`}
                                                >
                                                    <ShieldCheck size={13} />
                                                    {isAdmin ? 'Administrator' : 'Analyst'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Account settings */}
                                        <button
                                            onClick={() => {
                                                setProfileOpen(false)
                                                navigate('/app/settings')
                                            }}
                                            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5 rounded-lg"
                                        >
                                            <UserCircle size={17} />
                                            Account Settings
                                        </button>

                                        {/* Logout */}
                                        <button
                                            onClick={handleLogout}
                                            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm text-red-400 hover:bg-red-500/10 rounded-lg"
                                        >
                                            <LogOut size={17} />
                                            Sign Out
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                {/* Page content */}
                <div className="p-4 sm:p-6 lg:p-8">
                    <Outlet />
                </div>
            </main>
        </div>
    )
}
