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

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Tickets = lazy(() => import('./pages/Tickets'))
const TicketsKanban = lazy(() => import('./pages/TicketsKanban'))
const TicketDetail = lazy(() => import('./pages/TicketDetail'))
const NewTicket = lazy(() => import('./pages/NewTicket'))
const Clients = lazy(() => import('./pages/Clients'))
const ClientDetails = lazy(() => import('./pages/ClientDetails'))
const Users = lazy(() => import('./pages/Users'))
const Departments = lazy(() => import('./pages/Departments'))
const Sections = lazy(() => import('./pages/Sections'))
const Directions = lazy(() => import('./pages/Directions'))
const Categories = lazy(() => import('./pages/Categories'))
const Knowledge = lazy(() => import('./pages/Knowledge'))
const SLAs = lazy(() => import('./pages/SLAs'))
const Priorities = lazy(() => import('./pages/Priorities'))
const Types = lazy(() => import('./pages/Types'))
const HoursBank = lazy(() => import('./pages/HoursBank'))
const Settings = lazy(() => import('./pages/Settings'))
const Profile = lazy(() => import('./pages/Profile'))
const ServiceCatalog = lazy(() => import('./pages/ServiceCatalog'))
const CatalogCategories = lazy(() => import('./pages/CatalogCategories'))
const CatalogApprovals = lazy(() => import('./pages/CatalogApprovals'))
const CatalogAnalytics = lazy(() => import('./pages/CatalogAnalytics'))
const Tags = lazy(() => import('./pages/Tags'))
const Templates = lazy(() => import('./pages/Templates'))
const Inventory = lazy(() => import('./pages/Inventory'))
const InventoryDashboard = lazy(() => import('./pages/InventoryDashboard'))
const InventoryDetail = lazy(() => import('./pages/InventoryDetail'))
const AssetForm = lazy(() => import('./pages/AssetForm'))
const Licenses = lazy(() => import('./pages/Licenses'))
const LicenseForm = lazy(() => import('./pages/LicenseForm'))
const OrganizationInventory = lazy(() => import('./pages/OrganizationInventory'))
const ClientsInventory = lazy(() => import('./pages/ClientsInventory'))
const UserInventoryDetail = lazy(() => import('./pages/UserInventoryDetail'))
const ClientInventoryDetail = lazy(() => import('./pages/ClientInventoryDetail'))
const Reports = lazy(() => import('./pages/Reports'))
const RoleManagement = lazy(() => import('./pages/Settings/RoleManagement'))
const DesktopAgent = lazy(() => import('./pages/DesktopAgent'))
const Projects = lazy(() => import('./pages/Projects'))
const ProjectForm = lazy(() => import('./pages/ProjectForm'))
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'))
const ProjectKanban = lazy(() => import('./pages/ProjectKanban'))
const TimeReports = lazy(() => import('./pages/TimeReports'))
const ReportsDashboard = lazy(() => import('./pages/ReportsDashboard'))
const AdvancedAnalytics = lazy(() => import('./pages/AdvancedAnalytics'))
const ProjectGantt = lazy(() => import('./pages/ProjectGantt'))
const ProjectReports = lazy(() => import('./pages/ProjectReports'))
const TodoList = lazy(() => import('./pages/TodoList'))
const Subscription = lazy(() => import('./pages/Subscription'))
const Problems = lazy(() => import('./pages/Problems'))
const Changes = lazy(() => import('./pages/Changes'))

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[45vh]">
    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600" />
  </div>
)

// Componente de rota protegida básica (apenas autenticação)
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
                  primary: '#10B981',
                  secondary: '#fff',
                },
              },
              error: {
                iconTheme: {
                  primary: '#EF4444',
                  secondary: '#fff',
                },
              },
            }}
          />

          <Routes>
            <Route path="/login" element={<Login />} />

            <Route
              path="/*"
              element={
                <PrivateRoute>
                  <Layout>
                    <Suspense fallback={<PageLoader />}>
                      <Routes>
                        <Route path="/" element={<ProtectedRoute permission="dashboard.view"><Dashboard /></ProtectedRoute>} />
                        <Route path="/tickets" element={<ProtectedRoute permission="tickets.view"><Tickets /></ProtectedRoute>} />
                        <Route path="/tickets/kanban" element={<ProtectedRoute permission="tickets.view"><TicketsKanban /></ProtectedRoute>} />
                        <Route path="/tickets/new" element={<ProtectedRoute permission="tickets.create"><NewTicket /></ProtectedRoute>} />
                        <Route path="/tickets/:id" element={<ProtectedRoute permission="tickets.view"><TicketDetail /></ProtectedRoute>} />
                        <Route path="/clients" element={<ProtectedRoute permission="clients.view"><Clients /></ProtectedRoute>} />
                        <Route path="/clients/:id" element={<ProtectedRoute permission="clients.view"><ClientDetails /></ProtectedRoute>} />
                        <Route path="/users" element={<ProtectedRoute permission="users.view"><Users /></ProtectedRoute>} />
                        <Route path="/directions" element={<ProtectedRoute permission="directions.view"><Directions /></ProtectedRoute>} />
                        <Route path="/departments" element={<ProtectedRoute permission="departments.view"><Departments /></ProtectedRoute>} />
                        <Route path="/sections" element={<ProtectedRoute permission="sections.view"><Sections /></ProtectedRoute>} />
                        {/* Rotas antigas (compatibilidade) */}
                        <Route path="/categories" element={<ProtectedRoute permission="categories.view"><Categories /></ProtectedRoute>} />
                        <Route path="/slas" element={<ProtectedRoute permission="slas.view"><SLAs /></ProtectedRoute>} />
                        <Route path="/priorities" element={<ProtectedRoute permission="priorities.view"><Priorities /></ProtectedRoute>} />
                        <Route path="/types" element={<ProtectedRoute permission="types.view"><Types /></ProtectedRoute>} />

                        {/* Rotas novas com prefixo /system/ */}
                        <Route path="/system/categories" element={<ProtectedRoute permission="categories.view"><Categories /></ProtectedRoute>} />
                        <Route path="/system/slas" element={<ProtectedRoute permission="slas.view"><SLAs /></ProtectedRoute>} />
                        <Route path="/system/priorities" element={<ProtectedRoute permission="priorities.view"><Priorities /></ProtectedRoute>} />
                        <Route path="/system/types" element={<ProtectedRoute permission="types.view"><Types /></ProtectedRoute>} />
                        <Route path="/system/roles" element={<ProtectedRoute permission="roles.view"><RoleManagement /></ProtectedRoute>} />

                        <Route path="/knowledge" element={<ProtectedRoute permission="knowledge.view"><Knowledge /></ProtectedRoute>} />
                        <Route path="/hours-bank" element={<ProtectedRoute permission="hours_bank.view"><HoursBank /></ProtectedRoute>} />
                        <Route path="/reports" element={<ProtectedRoute permission="reports.view"><Reports /></ProtectedRoute>} />
                        <Route path="/reports/dashboard" element={<ProtectedRoute permission="reports.view"><ReportsDashboard /></ProtectedRoute>} />
                        <Route path="/reports/analytics" element={<ProtectedRoute permission="reports.view"><AdvancedAnalytics /></ProtectedRoute>} />
                        <Route path="/reports/time" element={<ProtectedRoute permission="reports.view"><TimeReports /></ProtectedRoute>} />
                        <Route path="/catalog" element={<ProtectedRoute permission="catalog.view"><ServiceCatalog /></ProtectedRoute>} />
                        <Route path="/catalog/categories" element={<ProtectedRoute permission="catalog.view"><CatalogCategories /></ProtectedRoute>} />
                        <Route path="/catalog/approvals" element={<ProtectedRoute permission="catalog.approve"><CatalogApprovals /></ProtectedRoute>} />
                        <Route path="/catalog/analytics" element={<ProtectedRoute permission="catalog.view"><CatalogAnalytics /></ProtectedRoute>} />
                        <Route path="/tags" element={<ProtectedRoute permission="tags.view"><Tags /></ProtectedRoute>} />
                        <Route path="/templates" element={<ProtectedRoute permission="templates.view"><Templates /></ProtectedRoute>} />
                        <Route path="/inventory" element={<ProtectedRoute permission="inventory.view"><InventoryDashboard /></ProtectedRoute>} />
                        <Route path="/inventory/organization" element={<ProtectedRoute permission="inventory.view"><OrganizationInventory /></ProtectedRoute>} />
                        <Route path="/inventory/organization/:userId" element={<ProtectedRoute permission="inventory.view"><UserInventoryDetail /></ProtectedRoute>} />
                        <Route path="/inventory/clients" element={<ProtectedRoute permission="inventory.view"><ClientsInventory /></ProtectedRoute>} />
                        <Route path="/inventory/clients/:clientId" element={<ProtectedRoute permission="inventory.view"><ClientInventoryDetail /></ProtectedRoute>} />
                        <Route path="/inventory/clients/:clientId/users/:userId" element={<ProtectedRoute permission="inventory.view"><UserInventoryDetail /></ProtectedRoute>} />
                        <Route path="/inventory/assets" element={<ProtectedRoute permission="inventory.view"><Inventory /></ProtectedRoute>} />
                        <Route path="/inventory/new" element={<ProtectedRoute permission="inventory.create"><AssetForm /></ProtectedRoute>} />
                        <Route path="/inventory/licenses" element={<ProtectedRoute permission="licenses.view"><Licenses /></ProtectedRoute>} />
                        <Route path="/inventory/licenses/new" element={<ProtectedRoute permission="licenses.create"><LicenseForm /></ProtectedRoute>} />
                        <Route path="/inventory/licenses/:id/edit" element={<ProtectedRoute permission="licenses.update"><LicenseForm /></ProtectedRoute>} />
                        <Route path="/inventory/:id" element={<ProtectedRoute permission="inventory.view"><InventoryDetail /></ProtectedRoute>} />
                        <Route path="/inventory/:id/edit" element={<ProtectedRoute permission="inventory.update"><AssetForm /></ProtectedRoute>} />
                        <Route path="/settings" element={<ProtectedRoute permission="settings.view"><Settings /></ProtectedRoute>} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/desktop-agent" element={<ProtectedRoute permission="desktop_agent.view"><DesktopAgent /></ProtectedRoute>} />
                        <Route path="/projects" element={<ProtectedRoute permission="projects.view"><Projects /></ProtectedRoute>} />
                        <Route path="/projects/reports" element={<ProtectedRoute permission="projects.view"><ProjectReports /></ProtectedRoute>} />
                        <Route path="/projects/new" element={<ProtectedRoute permission="projects.create"><ProjectForm /></ProtectedRoute>} />
                        <Route path="/projects/:id" element={<ProtectedRoute permission="projects.view"><ProjectDetail /></ProtectedRoute>} />
                        <Route path="/projects/:id/edit" element={<ProtectedRoute permission="projects.update"><ProjectForm /></ProtectedRoute>} />
                        <Route path="/projects/:id/kanban" element={<ProtectedRoute permission="projects.view"><ProjectKanban /></ProtectedRoute>} />
                        <Route path="/projects/:id/gantt" element={<ProtectedRoute permission="projects.view"><ProjectGantt /></ProtectedRoute>} />
                        <Route path="/todos" element={<TodoList />} />
                        <Route path="/problems" element={<ProtectedRoute permission="tickets.view"><Problems /></ProtectedRoute>} />
                        <Route path="/changes" element={<ProtectedRoute permission="tickets.view"><Changes /></ProtectedRoute>} />
                        <Route path="/subscription" element={<ProtectedRoute permission="settings.view"><Subscription /></ProtectedRoute>} />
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
