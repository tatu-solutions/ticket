import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { authService } from '../services/authService';
import ThemeToggle from '../components/layout/ThemeToggle';
import { evaluatePasswordStrength } from '../components/common/Input';
import { ArrowLeft, KeyRound, Lock, Mail, Loader2, Eye, EyeOff, AlertTriangle } from 'lucide-react';

export default function Login() {
  const navigate = useNavigate();
  const { login, loading, error } = useAuthStore();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Fluxo de recuperação de senha
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState(1);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  const handleCapsLockEvent = (event) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(Boolean(event.getModifierState('CapsLock')));
    }
  };

  const resetPasswordStrength = evaluatePasswordStrength(newPassword);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await login(formData.email, formData.password);
      navigate('/');
    } catch (err) {
      console.error('Erro no login:', err);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const openRecovery = () => {
    setShowRecovery(true);
    setRecoveryStep(1);
    setRecoveryEmail(formData.email || '');
    setRecoveryToken('');
    setNewPassword('');
    setConfirmPassword('');
    setRecoveryError('');
  };

  const closeRecovery = () => {
    setShowRecovery(false);
    setRecoveryStep(1);
    setRecoveryToken('');
    setNewPassword('');
    setConfirmPassword('');
    setRecoveryError('');
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setRecoveryError('');
    try {
      setRecoveryLoading(true);
      await authService.requestPasswordReset(recoveryEmail.trim());
      toast.success('Se o email existir, enviámos um token de recuperação.');
      setRecoveryStep(2);
    } catch (err) {
      const message = err?.error || err?.message || 'Erro ao solicitar recuperação de senha';
      setRecoveryError(message);
      toast.error(message);
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setRecoveryError('');

    const normalizedToken = recoveryToken.trim().toUpperCase();
    if (normalizedToken.length !== 6) {
      const msg = 'O token deve ter 6 caracteres.';
      setRecoveryError(msg);
      toast.error(msg);
      return;
    }

    if (newPassword.length < 6) {
      const msg = 'A nova senha deve ter pelo menos 6 caracteres.';
      setRecoveryError(msg);
      toast.error(msg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = 'As senhas não coincidem.';
      setRecoveryError(msg);
      toast.error(msg);
      return;
    }

    try {
      setRecoveryLoading(true);
      await authService.validatePasswordResetToken(recoveryEmail.trim(), normalizedToken);
      await authService.resetPasswordWithToken(recoveryEmail.trim(), normalizedToken, newPassword);
      toast.success('Senha redefinida com sucesso! Já pode iniciar sessão.');
      setFormData((prev) => ({ ...prev, email: recoveryEmail.trim(), password: '' }));
      closeRecovery();
    } catch (err) {
      const message = err?.error || err?.message || 'Token inválido ou expirado';
      setRecoveryError(message);
      toast.error(message);
    } finally {
      setRecoveryLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex items-center justify-center p-4 relative transition-colors">
      {/* Seletor de Tema */}
      <div className="fixed top-4 right-4 z-20 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-xl p-1 shadow-lg border border-white/20 dark:border-gray-700">
        <ThemeToggle />
      </div>

      <div className="max-w-md w-full">
        {/* Logo e Título */}
        <div className="text-center mb-8">
          <img
            src="/TDESK.png"
            alt="T-Desk"
            className="h-14 sm:h-16 w-auto mx-auto mb-4"
          />
          <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">T-Desk Provider</h1>
          <p className="text-blue-100 dark:text-slate-300">Gestão de Organizações SaaS</p>
        </div>

        {/* Formulário */}
        <div className="bg-white dark:bg-gray-800 border border-transparent dark:border-gray-700 rounded-2xl shadow-2xl p-6 sm:p-8">
          {!showRecovery ? (
            <>
              <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-6">Iniciar Sessão</h2>

              {error && (
                <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Email */}
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      id="login-email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="seu@email.com"
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="login-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={openRecovery}
                      className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      onKeyUp={handleCapsLockEvent}
                      onKeyDown={handleCapsLockEvent}
                      className="w-full pl-10 pr-11 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="••••••••"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {capsLockOn && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                      Caps Lock está ativado
                    </p>
                  )}
                </div>

                {/* Botão */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      A entrar...
                    </>
                  ) : (
                    'Entrar'
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-white">
                  Recuperar Senha
                </h2>
                <button
                  type="button"
                  onClick={closeRecovery}
                  className="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar
                </button>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                {recoveryStep === 1
                  ? 'Insira o email associado à sua conta Provider. Enviaremos um token de 6 caracteres para redefinir a senha.'
                  : `Insira o token enviado para ${recoveryEmail} e defina a sua nova senha.`}
              </p>

              {recoveryError && (
                <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                  {recoveryError}
                </div>
              )}

              {recoveryStep === 1 ? (
                <form onSubmit={handleRequestReset} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="email"
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="seu@email.com"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    {recoveryLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        A enviar...
                      </>
                    ) : (
                      'Enviar token'
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Token de Recuperação
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="text"
                        value={recoveryToken}
                        onChange={(e) => setRecoveryToken(e.target.value.toUpperCase())}
                        maxLength={6}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent uppercase tracking-widest font-mono"
                        placeholder="XXXXXX"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Nova Senha
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        onKeyUp={handleCapsLockEvent}
                        onKeyDown={handleCapsLockEvent}
                        minLength={6}
                        autoComplete="new-password"
                        className="w-full pl-10 pr-11 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Mínimo 6 caracteres"
                        required
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        title={showNewPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        Caps Lock está ativado
                      </p>
                    )}
                    {newPassword && (
                      <div className="mt-2 space-y-1">
                        <div className="grid grid-cols-4 gap-1.5">
                          {[1, 2, 3, 4].map((level) => (
                            <div
                              key={level}
                              className={`h-1.5 rounded-full transition-colors ${
                                resetPasswordStrength.score >= level ? resetPasswordStrength.barColor : 'bg-gray-200 dark:bg-gray-700'
                              }`}
                            />
                          ))}
                        </div>
                        <p className={`text-xs font-medium ${resetPasswordStrength.textColor}`}>
                          Força da senha: {resetPasswordStrength.label}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Confirmar Nova Senha
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        onKeyUp={handleCapsLockEvent}
                        onKeyDown={handleCapsLockEvent}
                        minLength={6}
                        autoComplete="new-password"
                        className="w-full pl-10 pr-11 py-3 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Repita a nova senha"
                        required
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        title={showConfirmPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    {recoveryLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        A redefinir...
                      </>
                    ) : (
                      'Redefinir senha'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryStep(1);
                      setRecoveryError('');
                    }}
                    className="w-full text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 hover:underline pt-1"
                  >
                    Reenviar token ou alterar email
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-blue-100 dark:text-slate-400 text-sm mt-8">
          © {new Date().getFullYear()} T-Desk. Todos os direitos reservados.
        </p>
      </div>
    </div>
  );
}
