export type UserRole = 'admin' | 'analyst'

export interface User {
    id: number
    email: string
    full_name: string
    role: UserRole
    is_active: boolean
    created_at: string
    dataset_count: number
}

export interface UserRoleUpdate {
    role: UserRole
}

export interface UserStatusUpdate {
    is_active: boolean
}