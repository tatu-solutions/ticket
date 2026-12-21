import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ThemedToaster from './components/common/ThemedToaster';
import PageTitleManager from './components/common/PageTitleManager';
import Layout from './components/layout/Layout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import Login from './pages/Login';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const OrganizationsList = lazy(() => import('./pages/Organizations/OrganizationsList'));
const OrganizationDetail = lazy(() => import('./pages/Organizations/OrganizationDetail'));
const CreateOrganization = lazy(() => import('./pages/Organizations/CreateOrganization'));
const EditOrganization = lazy(() => import('./pages/Organizations/EditOrganization'));
const UsersList = lazy(() => import('./pages/Users/UsersList'));
const CreateUser = lazy(() => import('./pages/Users/CreateUser'));
const EditUser = lazy(() => import('./pages/Users/EditUser'));
const PlansList = lazy(() => import('./pages/Plans/PlansList'));
const CreatePlan = lazy(() => import('./pages/Plans/CreatePlan'));
const EditPlan = lazy(() => import('./pages/Plans/EditPlan'));
const SystemStatus = lazy(() => import('./pages/Monitoring/SystemStatus'));
const Logs = lazy(() => import('./pages/Monitoring/Logs'));
const Performance = lazy(() => import('./pages/Monitoring/Performance'));
const UsageReports = lazy(() => import('./pages/Reports/UsageReports'));
const FinancialReports = lazy(() => import('./pages/Reports/FinancialReports'));
const SupportReports = lazy(() => import('./pages/Reports/SupportReports'));
const GeneralSettings = lazy(() => import('./pages/Settings/GeneralSettings'));
const EmailSettings = lazy(() => import('./pages/Settings/EmailSettings'));
const SecuritySettings = lazy(() => import('./pages/Settings/SecuritySettings'));
const IntegrationSettings = lazy(() => import('./pages/Settings/IntegrationSettings'));
const LandingPage = lazy(() => import('./pages/Settings/LandingPage'));
const AuditLogs = lazy(() => import('./pages/Audit/AuditLogs'));
const ChangeHistory = lazy(() => import('./pages/Audit/ChangeHistory'));
const SubscriptionsList = lazy(() => import('./pages/Subscriptions/SubscriptionsList'));
const PendingApprovals = lazy(() => import('./pages/Subscriptions/PendingApprovals'));
const DesktopAgentDownload = lazy(() => import('./pages/Downloads/DesktopAgentDownload'));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[45vh]">
    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600" />
  </div>
);

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <PageTitleManager />
      <ThemedToaster />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<Login />} />

          {/* Protected Routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />

            {/* Organizations */}
            <Route path="organizations">
              <Route index element={<OrganizationsList />} />
              <Route path="new" element={<CreateOrganization />} />
              <Route path=":id" element={<OrganizationDetail />} />
              <Route path=":id/edit" element={<EditOrganization />} />
            </Route>

            {/* Users */}
            <Route path="users">
              <Route index element={<UsersList />} />
              <Route path="new" element={<CreateUser />} />
              <Route path=":id/edit" element={<EditUser />} />
            </Route>

            {/* Plans */}
            <Route path="plans">
              <Route index element={<PlansList />} />
              <Route path="new" element={<CreatePlan />} />
              <Route path=":id/edit" element={<EditPlan />} />
            </Route>

            {/* Subscriptions */}
            <Route path="subscriptions">
              <Route index element={<SubscriptionsList />} />
              <Route path="pending" element={<PendingApprovals />} />
            </Route>

            {/* Monitoring */}
            <Route path="monitoring">
              <Route index element={<SystemStatus />} />
              <Route path="logs" element={<Logs />} />
              <Route path="performance" element={<Performance />} />
            </Route>

            {/* Reports */}
            <Route path="reports">
              <Route index element={<UsageReports />} />
              <Route path="financial" element={<FinancialReports />} />
              <Route path="support" element={<SupportReports />} />
            </Route>

            {/* Settings */}
            <Route path="settings">
              <Route index element={<GeneralSettings />} />
              <Route path="email" element={<EmailSettings />} />
              <Route path="security" element={<SecuritySettings />} />
              <Route path="integrations" element={<IntegrationSettings />} />
              <Route path="landing-page" element={<LandingPage />} />
            </Route>

            {/* Audit */}
            <Route path="audit">
              <Route index element={<AuditLogs />} />
              <Route path="history" element={<ChangeHistory />} />
            </Route>

            {/* Downloads */}
            <Route path="downloads">
              <Route path="desktop-agent" element={<DesktopAgentDownload />} />
            </Route>
          </Route>

          {/* 404 */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
