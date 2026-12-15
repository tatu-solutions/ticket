import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const mergeUserWithContext = (user, context) => {
  if (!user) return null
  if (!context) return user

  const clientId = user.clientId || context.clientId || (context.type === 'client' ? context.id : null) || null
  const organizationId = user.organizationId || context.organizationId || null
  const clientName = user.client?.name || user.clientName || context.clientName || null
  const organizationName = user.organization?.name || user.organizationName || context.organizationName || null

  return {
    ...user,
    organizationId,
    clientId,
    clientName,
    organizationName,
    client: user.client || (clientName ? { id: clientId, name: clientName } : undefined),
    organization: user.organization || (organizationName ? { id: organizationId, name: organizationName } : undefined),
  }
}

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      context: null,

      setAuth: (user, token, context = null) => set({
        user: mergeUserWithContext(user, context),
        token,
        context: context || null,
      }),

      logout: () => set({ user: null, token: null, context: null }),

      updateUser: (userData) => set((state) => ({
        user: mergeUserWithContext({ ...state.user, ...userData }, state.context),
      })),
    }),
    {
      name: 'client-auth-storage',
    }
  )
)
