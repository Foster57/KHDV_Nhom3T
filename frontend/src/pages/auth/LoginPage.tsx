
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Workflow, Lock, Mail } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'

export default function LoginPage() {
    const { login } = useAuth()
    const navigate = useNavigate()

    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        setLoading(true)

        try {
            await login({ email, password })
            navigate('/app', { replace: true })
        } catch {
            setError('Email hoặc mật khẩu không chính xác.')
        } finally {
            setLoading(false)
        }
    }

    const inputClass =
        'w-full bg-[#0b1120] border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm !text-white placeholder:!text-white caret-white outline-none transition focus:border-cyan-400 autofill:!text-white autofill:shadow-[inset_0_0_0_1000px_#0b1120] [-webkit-text-fill-color:white] focus:[-webkit-text-fill-color:white]'
    return (
        <div className="min-h-screen bg-[#090d16] flex items-center justify-center px-5">
            <div className="w-full max-w-md">

                <div className="flex justify-center mb-8">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center">
                            <Workflow size={25} className="text-white" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-white">
                                FlowMetrics
                            </h1>
                            <p className="text-xs text-white">
                                Process Intelligence
                            </p>
                        </div>
                    </div>
                </div>

                <div className="bg-[#111827] border border-white/10 rounded-2xl p-8">
                    <h2 className="text-2xl font-bold text-white">
                        Welcome back
                    </h2>

                    <p className="text-white text-sm mt-2 mb-8">
                        Sign in to your workspace.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-5">

                        <div>
                            <label className="text-sm text-white">
                                Email address
                            </label>

                            <div className="relative mt-2">
                                <Mail
                                    className="absolute left-3 top-3.5 text-white"
                                    size={18}
                                />

                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-sm text-white">
                                Password
                            </label>

                            <div className="relative mt-2">
                                <Lock
                                    className="absolute left-3 top-3.5 text-white"
                                    size={18}
                                />

                                <input
                                    type="password"
                                    required
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    className={inputClass}
                                />
                            </div>
                        </div>

                        {error && (
                            <p className="text-sm text-red-400">
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold rounded-xl py-3 transition"
                        >
                            {loading ? 'Signing in...' : 'Sign in'}
                        </button>
                    </form>

                    <p className="text-center text-sm text-white mt-7">
                        Don't have an account?{' '}
                        <Link
                            to="/register"
                            className="text-blue-400 hover:text-blue-300"
                        >
                            Create account
                        </Link>
                    </p>
                </div>

                <p className="text-center text-xs text-white mt-6">
                    © 2026 FlowMetrics. All rights reserved.
                </p>
            </div>
        </div>
    )
}
