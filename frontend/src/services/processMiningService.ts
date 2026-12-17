
import api from '../lib/api'
import type {
    DiscoveryResult,
} from '../types/processMining'

// =====================================================
// API RESPONSE TYPES
// =====================================================

export interface ApiDiscoveryResponse {
    success: boolean
    message?: string
    dataset_id: number
    algorithm?: string

    summary?: {
        total_events?: number
        total_cases?: number
        total_activities?: number
        total_variants?: number
        total_transitions?: number
        [key: string]: number | undefined
    }

    nodes?: {
        activity: string
        frequency: number
        case_frequency?: number
    }[]

    edges?: {
        source: string
        target: string
        frequency: number
        avg_gap_seconds?: number
        median_gap_seconds?: number
        p90_gap_seconds?: number
    }[]

    [key: string]: any
}

// =====================================================
// CONFIGURATION
// =====================================================

const REQUEST_TIMEOUT = 300000

const processMiningService = {
    // =====================================================
    // PROCESS DISCOVERY
    // =====================================================

    async discover(
        datasetId: number
    ): Promise<ApiDiscoveryResponse> {
        const response = await api.post(
            `/process-mining/${datasetId}/discovery`,
            {},
            { timeout: REQUEST_TIMEOUT }
        )

        return response.data as ApiDiscoveryResponse
    },

    async getDiscovery(datasetId: number): Promise<any> {
        const response = await api.get(
            `/process-mining/${datasetId}/discovery`,
            { timeout: 120000 }
        )

        return response.data
    },

    async getVariants(
        datasetId: number,
        page = 1,
        pageSize = 20
    ): Promise<any> {
        const response = await api.get(
            `/process-mining/${datasetId}/discovery/variants`,
            {
                params: {
                    page,
                    page_size: pageSize,
                },
                timeout: 120000,
            }
        )

        return response.data
    },

    async getStatistics(datasetId: number): Promise<any> {
        const response = await api.get(
            `/process-mining/${datasetId}/discovery/statistics`,
            { timeout: 120000 }
        )

        return response.data
    },

    // =====================================================
    // CUSTOMER JOURNEY
    // =====================================================

    async runJourney(datasetId: number): Promise<any> {
        const response = await api.post(
            `/process-mining/${datasetId}/journey`,
            {},
            { timeout: REQUEST_TIMEOUT }
        )

        return response.data
    },

    async getJourney(datasetId: number): Promise<any> {
        const response = await api.get(
            `/process-mining/${datasetId}/journey`,
            { timeout: 120000 }
        )

        return response.data
    },

    // =====================================================
    // ANALYTICS
    // =====================================================

    async runAnalytics(datasetId: number): Promise<any> {
        const response = await api.post(
            `/process-mining/${datasetId}/analytics`,
            {},
            { timeout: REQUEST_TIMEOUT }
        )

        return response.data
    },

    async getAnalytics(datasetId: number): Promise<any> {
        const response = await api.get(
            `/process-mining/${datasetId}/analytics`,
            { timeout: 120000 }
        )

        return response.data
    },
}

export { processMiningService }
export default processMiningService
