
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Workflow } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'

export default function RegisterPage() {
    const { register } = useAuth()
    const navigate = useNavigate()

    const [fullName, setFullName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')

        if (password.length < 8) {
            setError('Password must contain at least 8 characters.')
            return
        }

        setLoading(true)

        try {
            await register({
                full_name: fullName,
                email,
                password,
            })

            navigate('/login', {
                replace: true,
                state: { registered: true },
            })
        } catch {
            setError('Registration failed. Please check your information or try another email.')
        } finally {
            setLoading(false)
        }
    }

    const inputClass =
        'w-full mt-2 bg-[#0b1120] border border-white/10 rounded-xl p-3 text-sm !text-white placeholder:!text-white caret-white outline-none transition focus:border-cyan-400 autofill:!text-white autofill:shadow-[inset_0_0_0_1000px_#0b1120] [-webkit-text-fill-color:white] focus:[-webkit-text-fill-color:white]'

    return (
        <div className="min-h-screen bg-[#090d16] flex items-center justify-center px-5 py-10">
            <div className="w-full max-w-md">

                <div className="flex justify-center items-center gap-3 mb-8">
                    <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center">
                        <Workflow size={25} className="text-white" />
                    </div>
                    <h1 className="text-xl font-bold text-white">
                        FlowMetrics
                    </h1>
                </div>

                <div className="bg-[#111827] border border-white/10 rounded-2xl p-8">

                    <h2 className="text-2xl font-bold text-white">
                        Create your account
                    </h2>

                    <p className="text-white text-sm mt-2 mb-8">
                        Start exploring your business processes.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-5">

                        <div>
                            <label className="text-sm text-white">
                                Full name
                            </label>
                            <input
                                type="text"
                                required
                                minLength={2}
                                maxLength={150}
                                value={fullName}
                                onChange={e => setFullName(e.target.value)}
                                placeholder="Your full name"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className="text-sm text-white">
                                Email address
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className="text-sm text-white">
                                Password
                            </label>
                            <input
                                type="password"
                                required
                                minLength={8}
                                maxLength={128}
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                placeholder="At least 8 characters"
                                className={inputClass}
                            />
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
                            {loading ? 'Creating account...' : 'Create account'}
                        </button>

                    </form>

                    <p className="text-center text-sm text-white mt-7">
                        Already have an account?{' '}
                        <Link
                            to="/login"
                            className="text-blue-400 hover:text-blue-300"
                        >
                            Sign in
                        </Link>
                    </p>

                </div>
            </div>
        </div>
    )
}
