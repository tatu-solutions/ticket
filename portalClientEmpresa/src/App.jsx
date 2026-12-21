import { lazy, Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useAuthStore } from './store/authStore'
import { SocketProvider } from './contexts/SocketContext'
import { NotificationProvider } from './contexts/NotificationContext'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import ErrorBoundary from './components/ErrorBoundary'
import Login from './pages/Login'
import Register from './pages/Register'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const TicketDetail = lazy(() => import('./pages/TicketDetail'))
const KnowledgeBase = lazy(() => import('./pages/KnowledgeBase'))
const Profile = lazy(() => import('./pages/Profile'))
const HoursBank = lazy(() => import('./pages/HoursBank'))
const ServiceCatalog = lazy(() => import('./pages/ServiceCatalog'))
const ServiceCatalogHierarchical = lazy(() => import('./pages/ServiceCatalogHierarchical'))
const CatalogAccessDenied = lazy(() => import('./pages/CatalogAccessDenied'))
const MyRequests = lazy(() => import('./pages/MyRequests'))
const RequestDetail = lazy(() => import('./pages/RequestDetail'))
const MyAssets = lazy(() => import('./pages/MyAssets'))
const MyAssetDetail = lazy(() => import('./pages/MyAssetDetail'))
const Organization = lazy(() => import('./pages/Organization'))
const DesktopAgent = lazy(() => import('./pages/DesktopAgent'))
const TodoList = lazy(() => import('./pages/TodoList'))
const MyProjects = lazy(() => import('./pages/MyProjects'))
const MyProjectDetail = lazy(() => import('./pages/MyProjectDetail'))

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[40vh]">
    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
  </div>
)

const PrivateRoute = ({ children }) => {
  const { token } = useAuthStore()
  return token ? children : <Navigate to="/login" />
}

function App() {
  return (
    <ErrorBoundary>
      <Router
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <SocketProvider>
        <NotificationProvider>
          <Toaster
            position="top-right"
            containerStyle={{
              zIndex: 99999,
            }}
            toastOptions={{
              duration: 3000,
              style: {
                background: '#363636',
                color: '#fff',
              },
              success: {
                iconTheme: {
                  primary: '#0ea5e9',
                  secondary: '#fff',
                },
              },
              error: {
                iconTheme: {
                  primary: '#ef4444',
                  secondary: '#fff',
                },
              },
            }}
          />

          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
              path="/*"
              element={
                <PrivateRoute>
                  <Layout>
                    <Suspense fallback={<PageLoader />}>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/tickets/:id" element={<TicketDetail />} />
                        <Route path="/knowledge" element={<KnowledgeBase />} />
                        <Route path="/profile" element={<Profile />} />
                        {/* Rotas legadas redirecionadas para Organização unificada */}
                        <Route path="/users" element={<Navigate to="/organization?tab=users" replace />} />
                        <Route path="/directions" element={<Navigate to="/organization?tab=directions" replace />} />
                        <Route path="/departments" element={<Navigate to="/organization?tab=departments" replace />} />
                        <Route path="/sections" element={<Navigate to="/organization?tab=sections" replace />} />
                        <Route
                          path="/hours-bank"
                          element={
                            <ProtectedRoute resource="hours_bank" action="view" showDenied>
                              <HoursBank />
                            </ProtectedRoute>
                          }
                        />
                        <Route path="/catalog" element={<ServiceCatalog />} />
                        <Route path="/catalog/access-denied" element={<CatalogAccessDenied />} />
                        <Route path="/service-catalog" element={<ServiceCatalogHierarchical />} />
                        <Route path="/my-requests" element={<MyRequests />} />
                        <Route path="/my-requests/:id" element={<RequestDetail />} />
                        <Route path="/todos" element={<TodoList />} />
                        <Route path="/my-projects" element={<MyProjects />} />
                        <Route path="/my-projects/:id" element={<MyProjectDetail />} />
                        <Route
                          path="/my-assets"
                          element={
                            <ProtectedRoute resource="assets" action="view" showDenied>
                              <MyAssets />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/my-assets/:id"
                          element={
                            <ProtectedRoute resource="assets" action="view" showDenied>
                              <MyAssetDetail />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/organization"
                          element={
                            <ProtectedRoute
                              adminOrPerm
                              anyPermissions={[
                                ['client_users', 'view'],
                                ['directions', 'view'],
                                ['departments', 'view'],
                                ['sections', 'view']
                              ]}
                              showDenied
                            >
                              <Organization />
                            </ProtectedRoute>
                          }
                        />
                        <Route path="/desktop-agent" element={<DesktopAgent />} />
                        <Route path="*" element={<Navigate to="/" />} />
                      </Routes>
                    </Suspense>
                  </Layout>
                </PrivateRoute>
              }
            />
          </Routes>
        </NotificationProvider>
      </SocketProvider>
    </Router>
    </ErrorBoundary>
  )
}

export default App
