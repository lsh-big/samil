import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import Layout from './components/Layout'
import { Spinner } from './components/ui'
import { useAuth } from './lib/auth'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Drawings from './pages/Drawings'
import DrawingDetail from './pages/DrawingDetail'
import SearchPage from './pages/Search'
import Compare from './pages/Compare'
import { Documents, Parts, Projects } from './pages/Catalog'
import Planned from './pages/Planned'
import UsersPage from './pages/Users'
import ActivityPage from './pages/Activity'
import SettingsPage from './pages/Settings'

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="drawings" element={<Drawings />} />
        <Route path="drawings/:id" element={<DrawingDetail />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="compare" element={<Compare />} />
        <Route path="projects" element={<Projects />} />
        <Route path="parts" element={<Parts />} />
        <Route path="documents" element={<Documents />} />
        <Route path="assistant" element={<Planned feature="assistant" />} />
        <Route path="orders" element={<Planned feature="orders" />} />
        <Route path="bom" element={<Planned feature="bom" />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
