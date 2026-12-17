
import api from '../lib/api'

export interface LoginPayload {
    email: string
    password: string
}

export interface RegisterPayload {
    email: string
    password: string
    full_name: string
}

export interface User {
    id: number
    email: string
    full_name: string
    role: string
    is_active: boolean
}

export interface TokenResponse {
    access_token: string
    token_type: string
}

export const authService = {
    async login(payload: LoginPayload): Promise<TokenResponse> {
        const formData = new URLSearchParams()

        formData.append('username', payload.email)
        formData.append('password', payload.password)

        const response = await api.post<TokenResponse>(
            '/auth/login',
            formData,
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
            }
        )

        localStorage.setItem(
            'access_token',
            response.data.access_token
        )

        return response.data
    },

    async register(payload: RegisterPayload): Promise<User> {
        const response = await api.post<User>(
            '/auth/register',
            payload
        )

        return response.data
    },

    async getCurrentUser(): Promise<User> {
        const response = await api.get<User>('/auth/me')
        return response.data
    },

    logout() {
        localStorage.removeItem('access_token')
    },
}
