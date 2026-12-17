
export type ProjectStatus = 'active' | 'completed' | 'draft'

export interface Project {
    id: string
    name: string
    description: string
    status: ProjectStatus
    createdAt: string
    updatedAt: string
}

const STORAGE_KEY = 'flowmetrics_projects'

function getProjects(): Project[] {
    try {
        const data = localStorage.getItem(STORAGE_KEY)
        return data ? JSON.parse(data) as Project[] : []
    } catch {
        return []
    }
}

function saveProjects(projects: Project[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects))
}

export const projectService = {
    getAll(): Project[] {
        return getProjects().sort(
            (a, b) => b.updatedAt.localeCompare(a.updatedAt)
        )
    },

    getById(id: string): Project | undefined {
        return getProjects().find(project => project.id === id)
    },

    create(data: {
        name: string
        description: string
        status: ProjectStatus
    }): Project {
        const projects = getProjects()
        const now = new Date().toISOString()

        const project: Project = {
            id: crypto.randomUUID(),
            name: data.name.trim(),
            description: data.description.trim(),
            status: data.status,
            createdAt: now,
            updatedAt: now,
        }

        projects.push(project)
        saveProjects(projects)

        return project
    },

    update(
        id: string,
        data: Partial<Pick<Project, 'name' | 'description' | 'status'>>
    ): Project {
        const projects = getProjects()
        const index = projects.findIndex(project => project.id === id)

        if (index === -1) {
            throw new Error('Project not found')
        }

        const updated: Project = {
            ...projects[index],
            ...data,
            name: data.name?.trim() ?? projects[index].name,
            description: data.description?.trim() ?? projects[index].description,
            updatedAt: new Date().toISOString(),
        }

        projects[index] = updated
        saveProjects(projects)

        return updated
    },

    delete(id: string): void {
        saveProjects(getProjects().filter(project => project.id !== id))
    },
}
