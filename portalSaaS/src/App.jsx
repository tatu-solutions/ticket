import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { useEffect } from 'react';
import { Home as HomeIcon, ArrowLeft } from 'lucide-react';
import ThemedToaster from './components/ThemedToaster';
import PageTitleManager from './components/PageTitleManager';

// Layout
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';

// Pages
import Home from './pages/Home';
import Features from './pages/Features';
import Pricing from './pages/Pricing';
import Products from './pages/Products';
import OnboardingNew from './pages/OnboardingNew';
import About from './pages/About';
import Contact from './pages/Contact';

// Store
import useSaasStore from './store/saasStore';

function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full text-center bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-lg p-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2">
          Erro 404
        </p>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">
          Página não encontrada
        </h1>
        <p className="text-gray-600 dark:text-slate-400 mb-6 text-sm">
          O endereço que tentou aceder não existe ou foi movido.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            <HomeIcon className="w-4 h-4" />
            Voltar ao Início
          </Link>
          <Link
            to="/pricing"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Ver Preços
          </Link>
        </div>
      </div>
    </div>
  );
}

function App() {
  const { initFromStorage } = useSaasStore();

  useEffect(() => {
    initFromStorage();
  }, [initFromStorage]);

  return (
    <ErrorBoundary>
      <div className="App">
        <ThemedToaster />
        <BrowserRouter future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true
        }}>
          <PageTitleManager />
          <Routes>
            {/* Public Routes with Layout */}
            <Route path="/" element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="features" element={<Features />} />
              <Route path="pricing" element={<Pricing />} />
              <Route path="produtos" element={<Products />} />
              <Route path="about" element={<About />} />
              <Route path="contact" element={<Contact />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            {/* Trial redirects to Onboarding */}
            <Route path="/trial" element={<Navigate to="/onboarding" replace />} />

            {/* Onboarding without Layout */}
            <Route path="/onboarding" element={<OnboardingNew />} />

            {/* Legacy /saas/* redirects to home */}
            <Route path="/saas/*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </div>
    </ErrorBoundary>
  );
}

export default App;
