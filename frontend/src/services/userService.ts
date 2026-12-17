import api from '../lib/api'
import type { User, UserRole } from '../types/user'

const userService = {
    async getUsers(): Promise<User[]> {
        const response = await api.get<User[]>('/users')
        return response.data
    },

    async getUserDetail(userId: number): Promise<User> {
        const response = await api.get<User>(`/users/${userId}`)
        return response.data
    },

    async updateUserRole(
        userId: number,
        role: UserRole
    ): Promise<User> {
        const response = await api.patch<User>(
            `/users/${userId}/role`,
            { role }
        )
        return response.data
    },

    async updateUserStatus(
        userId: number,
        isActive: boolean
    ): Promise<User> {
        const response = await api.patch<User>(
            `/users/${userId}/status`,
            { is_active: isActive }
        )
        return response.data
    },
}

export default userService