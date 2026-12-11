import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ApagonProvider } from './components/ApagonProvider'
import Navbar from './components/Navbar'
import { ToastProvider } from './components/Toast'
import { useAuth } from './hooks/useAuth'
import AdminPage from './pages/AdminPage'
import BrigadierPage from './pages/BrigadierPage'
import LoginPage from './pages/LoginPage'
import MapPage from './pages/MapPage'
import ProfilePage from './pages/ProfilePage'
import SheltersPage from './pages/SheltersPage'
import { CommunityCertificateVerifier } from './components/CommunityImpact'

function Shell() {
  const { user } = useAuth()
  const location = useLocation()
  if (location.pathname.startsWith('/verificar-certificado/')) {
    return <Routes><Route path="/verificar-certificado/:code" element={<CommunityCertificateVerifier />} /><Route path="*" element={<p className="p-6">Código de certificado no válido.</p>} /></Routes>
  }
  if (!user || !user.birth_date) return <LoginPage />
  return (
    <>
      <Navbar />
      <main className="lg:pl-60">
        <Routes>
          <Route path="/" element={<MapPage />} />
          <Route path="/albergues" element={<SheltersPage />} />
          <Route path="/brigada" element={<BrigadierPage />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ApagonProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </ApagonProvider>
    </BrowserRouter>
  )
}
