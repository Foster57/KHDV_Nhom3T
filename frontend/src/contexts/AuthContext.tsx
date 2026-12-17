
import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react'

import {
    authService,
    type User,
    type LoginPayload,
    type RegisterPayload,
} from '../services/authService'

interface AuthContextType {
    user: User | null
    loading: boolean
    login: (payload: LoginPayload) => Promise<void>
    register: (payload: RegisterPayload) => Promise<User>
    logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(
    undefined
)

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const initializeAuth = async () => {
            const token = localStorage.getItem('access_token')

            if (!token) {
                setLoading(false)
                return
            }

            try {
                const currentUser = await authService.getCurrentUser()

                if (!currentUser.is_active) {
                    authService.logout()
                    setUser(null)
                    return
                }

                setUser(currentUser)
            } catch {
                authService.logout()
                setUser(null)
            } finally {
                setLoading(false)
            }
        }

        initializeAuth()
    }, [])

    const login = async (payload: LoginPayload) => {
        await authService.login(payload)

        const currentUser = await authService.getCurrentUser()

        if (!currentUser.is_active) {
            authService.logout()
            throw new Error('Tài khoản đã bị vô hiệu hóa.')
        }

        setUser(currentUser)
    }

    const register = async (payload: RegisterPayload) => {
        return await authService.register(payload)
    }

    const logout = () => {
        authService.logout()
        setUser(null)
    }

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const context = useContext(AuthContext)

    if (!context) {
        throw new Error(
            'useAuth must be used inside AuthProvider'
        )
    }

    return context
}
