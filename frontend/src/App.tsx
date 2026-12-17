
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import DashboardLayout from './layouts/DashboardLayout'

import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'

import OverviewPage from './pages/dashboard/OverviewPage'
import ProjectListPage from './pages/projects/ProjectListPage'
import DatasetPage from './pages/datasets/DatasetPage'
import DiscoveryPage from './pages/discovery/DiscoveryPage'
import JourneyPage from './pages/journey/JourneyPage'
import AnalyticsPage from './pages/analytics/AnalyticsPage'
import MembersPage from './pages/members/MembersPage'

import PlaceholderPage from './pages/PlaceholderPage'

import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './contexts/AuthContext'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>

          {/* Public routes */}
          <Route
            path="/login"
            element={<LoginPage />}
          />

          <Route
            path="/register"
            element={<RegisterPage />}
          />

          {/* Protected application routes */}
          <Route element={<ProtectedRoute />}>
            <Route
              path="/app"
              element={<DashboardLayout />}
            >
              {/* Dashboard */}
              <Route
                index
                element={<OverviewPage />}
              />

              {/* Workspace */}
              <Route
                path="projects"
                element={<ProjectListPage />}
              />

              <Route
                path="datasets"
                element={<DatasetPage />}
              />

              <Route
                path="discovery"
                element={<DiscoveryPage />}
              />

              <Route
                path="journey"
                element={<JourneyPage />}
              />

              <Route
                path="analytics"
                element={<AnalyticsPage />}
              />

              {/* Management */}
              <Route
                path="members"
                element={<MembersPage />}
              />

              <Route
                path="settings"
                element={<PlaceholderPage page="settings" />}
              />
            </Route>
          </Route>

          {/* Default redirects */}
          <Route
            path="/"
            element={<Navigate to="/app" replace />}
          />

          <Route
            path="*"
            element={<Navigate to="/app" replace />}
          />

        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
