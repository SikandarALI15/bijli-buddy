import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { FirstVisit } from './components/FirstVisit'
import { Layout } from './components/Layout'
import { Tour } from './components/Tour'
import { ErrorState, PageSkeleton, ToastView } from './components/ui'
import { useApp } from './context/AppContext'
import NotFound from './pages/NotFound'
import Welcome from './pages/Welcome'

const Onboarding = lazy(() => import('./pages/Onboarding'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Appliances = lazy(() => import('./pages/Appliances'))
const Bill = lazy(() => import('./pages/Bill'))
const Save = lazy(() => import('./pages/Save'))
const Usage = lazy(() => import('./pages/Usage'))
const Backup = lazy(() => import('./pages/Backup'))
const Outages = lazy(() => import('./pages/Outages'))
const Solar = lazy(() => import('./pages/Solar'))
const Assistant = lazy(() => import('./pages/Assistant'))
const Guide = lazy(() => import('./pages/Guide'))
const Settings = lazy(() => import('./pages/Settings'))

export default function App() {
  const { profile, profileFailed, reloadProfile, session, t, touring } = useApp()
  const { pathname } = useLocation()

  if (!profile) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        {profileFailed ? <ErrorState onRetry={reloadProfile} /> : <PageSkeleton />}
      </main>
    )
  }

  const page = (
    // Keyed by session and page: switching data sets remounts, and one broken page cannot break the next.
    <ErrorBoundary key={`${session}${pathname}`} message={t.errors.crash} retry={t.common.retry}>
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/appliances" element={<Appliances />} />
          <Route path="/bill" element={<Bill />} />
          <Route path="/save" element={<Save />} />
          <Route path="/usage" element={<Usage />} />
          <Route path="/backup" element={<Backup />} />
          <Route path="/outages" element={<Outages />} />
          <Route path="/solar" element={<Solar />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/guide" element={<Guide />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )

  return (
    <>
      <Routes>
        <Route path="/welcome" element={<Welcome />} />
        <Route
          path="/onboarding"
          element={
            <Suspense fallback={<PageSkeleton />}>
              <Onboarding />
            </Suspense>
          }
        />
        <Route path="*" element={profile.onboarded ? <Layout>{page}</Layout> : <Navigate to="/welcome" replace />} />
      </Routes>
      {pathname !== '/onboarding' && <FirstVisit />}
      {touring && profile.onboarded && <Tour />}
      <ToastView />
    </>
  )
}
