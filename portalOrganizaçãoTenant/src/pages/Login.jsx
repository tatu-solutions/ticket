import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { authService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import toast from 'react-hot-toast'
import { LogIn, Mail, ArrowLeft } from 'lucide-react'
import ContextSelector from '../components/ContextSelector'
import ThemeToggle from '../components/ThemeToggle'
import PasswordInput from '../components/PasswordInput'

const resolveClientPortalUrl = () => {
  if (import.meta.env.VITE_CLIENT_PORTAL_URL) return import.meta.env.VITE_CLIENT_PORTAL_URL
  if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    return 'http://localhost:5174'
  }
  return 'https://tdesk-cliente.tatusolutions.com'
}

const Login = () => {
  const navigate = useNavigate()
  const { setAuth, token } = useAuthStore()
  const [loading, setLoading] = useState(false)
  const { register: registerLogin, handleSubmit: handleSubmitLogin, formState: { errors: loginErrors } } = useForm()
  const { register: registerRecoveryEmail, handleSubmit: handleSubmitRecoveryEmail, formState: { errors: recoveryErrors }, reset: resetRecoveryForm } = useForm()
  const { register: registerResetPassword, handleSubmit: handleSubmitResetPassword, formState: { errors: resetErrors }, reset: resetResetForm } = useForm()
  const [showRecovery, setShowRecovery] = useState(false)
  const [recoveryStep, setRecoveryStep] = useState(1)
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [recoveryLoading, setRecoveryLoading] = useState(false)
  
  // Context selection state
  const [showContextSelector, setShowContextSelector] = useState(false)
  const [availableContexts, setAvailableContexts] = useState([])
  const [loginCredentials, setLoginCredentials] = useState(null)
  
  // Se já estiver logado, redirecionar (apenas uma vez)
  useEffect(() => {
    if (token) {
      navigate('/', { replace: true })
    }
  }, [token, navigate])

  const mergeContextIntoUser = (userData, contextData) => {
    if (!userData) return userData
    if (!contextData) return userData
    return {
      ...userData,
      organizationId: userData.organizationId || contextData.organizationId,
      organizationName: userData.organizationName || contextData.organizationName,
      contextId: contextData.contextId || userData.contextId,
      contextType: contextData.contextType || contextData.type || userData.contextType,
      organization: userData.organization || (contextData.organizationName
        ? { id: contextData.organizationId, name: contextData.organizationName }
        : undefined),
    }
  }

  const onSubmit = async (data) => {
    if (loading) {
      return // Prevenir múltiplos submits
    }
    
    setLoading(true)
    
    try {
      const response = await authService.login(data.email, data.password)
      
      // Check if multiple contexts are available
      if (response.requiresContextSelection && response.contexts) {
        setAvailableContexts(response.contexts)
        setLoginCredentials({ email: data.email, password: data.password })
        setShowContextSelector(true)
        setLoading(false)
        return
      }
      
      // Single context - proceed with login
      if (!response || !response.user || !response.token) {
        throw new Error('Resposta inválida do servidor')
      }
      
      setAuth(mergeContextIntoUser(response.user, response.context), response.token)
      toast.success('Login realizado com sucesso!')
      navigate('/', { replace: true })
    } catch (error) {
      const errorMessage = error.response?.data?.error || 
                          error.response?.data?.message || 
                          error.message || 
                          'Erro ao fazer login. Verifique suas credenciais.'
      
      toast.error(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  const handleRequestReset = async ({ email }) => {
    try {
      setRecoveryLoading(true)
      await authService.requestPasswordReset(email, 'organization')
      toast.success('Se o email existir, enviámos um token de recuperação')
      setRecoveryEmail(email)
      setRecoveryStep(2)
    } catch (error) {
      const message = error.response?.data?.error || error.message || 'Erro ao solicitar recuperação'
      toast.error(message)
    } finally {
      setRecoveryLoading(false)
    }
  }

  const handleResetPassword = async ({ token, newPassword, confirmPassword }) => {
    if (!recoveryEmail) {
      toast.error('Solicite o token primeiro')
      return
    }

    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem')
      return
    }

    try {
      setRecoveryLoading(true)
      await authService.validatePasswordResetToken(recoveryEmail, token, 'organization')
      await authService.resetPasswordWithToken(recoveryEmail, token, newPassword, 'organization')
      toast.success('Senha redefinida com sucesso! Faça login novamente.')
      handleCloseRecovery()
    } catch (error) {
      const message = error.response?.data?.error || error.message || 'Erro ao redefinir senha'
      toast.error(message)
    } finally {
      setRecoveryLoading(false)
    }
  }

  const handleCloseRecovery = () => {
    setShowRecovery(false)
    setRecoveryStep(1)
    setRecoveryEmail('')
    resetRecoveryForm()
    resetResetForm()
    setRecoveryLoading(false)
  }

  const handleContextSelect = async (context) => {
    if (!loginCredentials) {
      toast.error('Credenciais não encontradas. Por favor, faça login novamente.')
      setShowContextSelector(false)
      return
    }

    setLoading(true)

    try {
      const response = await authService.selectContext(
        loginCredentials.email,
        loginCredentials.password,
        context.contextId,
        context.contextType
      )

      if (!response || !response.user || !response.token) {
        throw new Error('Resposta inválida do servidor')
      }

      setAuth(mergeContextIntoUser(response.user, response.context || context), response.token)

      toast.success(`Acesso a ${context.organizationName || context.clientName} realizado com sucesso!`)

      // Redirect to appropriate portal based on context type
      const ctxType = context.contextType || context.type
      if (ctxType === 'client') {
        window.location.href = resolveClientPortalUrl()
      } else {
        navigate('/', { replace: true })
      }
    } catch (error) {
      const errorMessage = error.response?.data?.error || 
                          error.response?.data?.message || 
                          error.message || 
                          'Erro ao selecionar contexto.'
      toast.error(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  const handleBackToLogin = () => {
    setShowContextSelector(false)
    setAvailableContexts([])
    setLoginCredentials(null)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-primary-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4 relative">
      <div className="fixed top-4 right-4 z-20 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm rounded-xl p-1 shadow-md border border-gray-200 dark:border-gray-700">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <img 
            src="/TDESK.png" 
            alt="T-Desk" 
            className="h-16 w-auto mx-auto mb-4"
          />
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Portal de Gestão Organizacional
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8">
          {showContextSelector ? (
            <>
              {/* Context Selector View */}
              <div className="mb-4">
                <button
                  type="button"
                  onClick={handleBackToLogin}
                  className="text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 flex items-center gap-2"
                  disabled={loading}
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar ao login
                </button>
              </div>
              <ContextSelector
                contexts={availableContexts}
                onSelect={handleContextSelect}
                loading={loading}
              />
            </>
          ) : (
            <>
              <div className="flex items-center justify-center mb-6">
                <div className="p-3 bg-primary-100 dark:bg-primary-900/20 rounded-full">
                  <LogIn className="w-6 h-6 text-primary-600 dark:text-primary-400" />
                </div>
              </div>

              {!showRecovery ? (
                <>
                  <h2 className="text-2xl font-bold text-center mb-6">Iniciar Sessão</h2>

                  <form onSubmit={handleSubmitLogin(onSubmit)} className="space-y-4">
                {/* Email */}
                <div>
                  <label className="block text-sm font-medium mb-2">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      autoComplete="email"
                      {...registerLogin('email', { 
                        required: 'Email é obrigatório',
                        pattern: {
                          value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                          message: 'Email inválido'
                        }
                      })}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-gray-700"
                      placeholder="seu@email.com"
                    />
                  </div>
                  {loginErrors.email && (
                    <p className="text-red-500 text-sm mt-1">{loginErrors.email.message}</p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-medium mb-2">Senha</label>
                  <PasswordInput
                    showLockIcon
                    autoComplete="current-password"
                    {...registerLogin('password', { required: 'Senha é obrigatória' })}
                    className="py-3"
                    placeholder="••••••••"
                  />
                  {loginErrors.password && (
                    <p className="text-red-500 text-sm mt-1">{loginErrors.password.message}</p>
                  )}
                </div>

                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    className="text-primary-600 hover:underline font-medium"
                    onClick={() => setShowRecovery(true)}
                  >
                    Esqueceu a sua senha?
                  </button>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary-600 hover:bg-primary-700 text-white font-medium py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'A entrar...' : 'Entrar'}
                </button>
              </form>
                </>
          ) : (
              <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold">Recuperar Senha</h2>
                <button
                  type="button"
                  onClick={handleCloseRecovery}
                  className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar ao login
                </button>
              </div>

              {recoveryStep === 1 ? (
                <form onSubmit={handleSubmitRecoveryEmail(handleRequestReset)} className="space-y-4">
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    Insira o email associado à sua conta. Enviaremos um token para validar a redefinição.
                  </p>
                  <div>
                    <label className="block text-sm font-medium mb-2">Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="email"
                        {...registerRecoveryEmail('email', {
                          required: 'Email é obrigatório',
                          pattern: {
                            value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                            message: 'Email inválido'
                          }
                        })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-gray-700"
                        placeholder="seu@email.com"
                      />
                    </div>
                    {recoveryErrors.email && (
                      <p className="text-red-500 text-sm mt-1">{recoveryErrors.email.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="w-full bg-primary-600 hover:bg-primary-700 text-white font-medium py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {recoveryLoading ? 'A enviar...' : 'Enviar token'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSubmitResetPassword(handleResetPassword)} className="space-y-4">
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    Introduza o token recebido em <strong>{recoveryEmail}</strong> e defina uma nova senha.
                  </p>

                  <div>
                    <label className="block text-sm font-medium mb-2">Token</label>
                    <input
                      type="text"
                      {...registerResetPassword('token', {
                        required: 'Token é obrigatório',
                        minLength: { value: 6, message: 'Token deve ter 6 caracteres' },
                        maxLength: { value: 6, message: 'Token deve ter 6 caracteres' }
                      })}
                      className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent dark:bg-gray-700 uppercase"
                      placeholder="EX1234"
                    />
                    {resetErrors.token && (
                      <p className="text-red-500 text-sm mt-1">{resetErrors.token.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Nova senha</label>
                    <PasswordInput
                      showLockIcon
                      showStrength
                      autoComplete="new-password"
                      {...registerResetPassword('newPassword', { required: 'Senha é obrigatória', minLength: { value: 6, message: 'Mínimo 6 caracteres' } })}
                      className="py-3"
                      placeholder="••••••••"
                    />
                    {resetErrors.newPassword && (
                      <p className="text-red-500 text-sm mt-1">{resetErrors.newPassword.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Confirmar senha</label>
                    <PasswordInput
                      showLockIcon
                      autoComplete="new-password"
                      {...registerResetPassword('confirmPassword', { required: 'Confirmação obrigatória' })}
                      className="py-3"
                      placeholder="••••••••"
                    />
                    {resetErrors.confirmPassword && (
                      <p className="text-red-500 text-sm mt-1">{resetErrors.confirmPassword.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="w-full bg-primary-600 hover:bg-primary-700 text-white font-medium py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {recoveryLoading ? 'Validando...' : 'Redefinir senha'}
                  </button>
                </form>
              )}
              </>
            )}
          </>
          )}
        </div>
      </div>
    </div>
  )
}

export default Login
