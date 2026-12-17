import api from '../lib/api'

export interface DatasetSummary {
    id: number
    owner_id: number
    name: string
    original_filename: string
    file_format: string
    file_size_bytes: number
    record_count: number | null
    case_count: number | null
    event_count: number | null
    status: string
    created_at: string
}

export interface DatasetDetail extends DatasetSummary {
    columns: string[] | null
}

export interface DatasetPreview {
    dataset_id: number
    columns: string[]
    rows: Record<string, unknown>[]
    total_rows: number
    page: number
    page_size: number
}

export interface DatasetQuality {
    dataset_id: number
    is_valid: boolean
    total_rows: number
    duplicate_rows: number
    missing_values: Record<string, number>
    detected_columns: Record<string, string | null>
    warnings: string[]
}

export type UploadProgressCallback = (progress: number) => void

export const datasetService = {
    async upload(
        file: File,
        name?: string,
        onProgress?: UploadProgressCallback
    ): Promise<DatasetDetail> {
        const formData = new FormData()
        formData.append('file', file)

        if (name?.trim()) {
            formData.append('name', name.trim())
        }

        const response = await api.post<DatasetDetail>(
            '/datasets/upload',
            formData,
            {
                timeout: 30 * 60 * 1000,
                onUploadProgress: (progressEvent) => {
                    if (progressEvent.total && onProgress) {
                        const progress = Math.round(
                            (progressEvent.loaded * 100) / progressEvent.total
                        )
                        onProgress(Math.min(progress, 100))
                    }
                },
            }
        )

        return response.data
    },

    async getAll(): Promise<DatasetSummary[]> {
        const response = await api.get<DatasetSummary[]>('/datasets')
        return response.data
    },

    async getById(id: number): Promise<DatasetDetail> {
        const response = await api.get<DatasetDetail>(`/datasets/${id}`)
        return response.data
    },

    async getPreview(
        id: number,
        page = 1,
        pageSize = 20
    ): Promise<DatasetPreview> {
        const response = await api.get<DatasetPreview>(
            `/datasets/${id}/preview`,
            {
                params: {
                    page,
                    page_size: pageSize,
                },
            }
        )

        return response.data
    },

    async getQuality(id: number): Promise<DatasetQuality> {
        const response = await api.get<DatasetQuality>(
            `/datasets/${id}/quality`
        )
        return response.data
    },

    async rename(id: number, name: string): Promise<DatasetDetail> {
        const response = await api.patch<DatasetDetail>(
            `/datasets/${id}`,
            { name }
        )
        return response.data
    },

    async delete(id: number): Promise<void> {
        await api.delete(`/datasets/${id}`)
    },
}