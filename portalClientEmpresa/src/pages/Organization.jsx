import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Users, Building2, Briefcase, Layers } from 'lucide-react'
import { usePermissions } from '../hooks/usePermissions'
import UsersTab from '../components/organization/UsersTab'
import DirectionsTab from '../components/organization/DirectionsTab'
import DepartmentsTab from '../components/organization/DepartmentsTab'
import SectionsTab from '../components/organization/SectionsTab'

const Organization = () => {
  const { can, isClientAdmin } = usePermissions()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab') || ''
  const [activeTab, setActiveTab] = useState(requestedTab)

  // Definir todas as tabs com suas permissões (read <-> view tratados por usePermissions)
  const allTabs = [
    { 
      id: 'users', 
      label: 'Utilizadores', 
      icon: Users, 
      component: UsersTab,
      permission: ['client_users', 'view']
    },
    { 
      id: 'directions', 
      label: 'Direções', 
      icon: Building2, 
      component: DirectionsTab,
      permission: ['directions', 'view']
    },
    { 
      id: 'departments', 
      label: 'Departamentos', 
      icon: Briefcase, 
      component: DepartmentsTab,
      permission: ['departments', 'view']
    },
    { 
      id: 'sections', 
      label: 'Secções', 
      icon: Layers, 
      component: SectionsTab,
      permission: ['sections', 'view']
    }
  ]

  // Filtrar tabs baseado em permissões (client-admin vê todas as abas da empresa)
  const tabs = allTabs.filter(tab => {
    if (isClientAdmin) return true
    if (!tab.permission) return true
    const [resource, action] = tab.permission
    return can(resource, action)
  })

  // Sincronizar tab ativa com query string (?tab=...) ou primeira tab disponível
  useEffect(() => {
    if (tabs.length === 0) return
    if (requestedTab && tabs.some(t => t.id === requestedTab)) {
      if (activeTab !== requestedTab) setActiveTab(requestedTab)
      return
    }
    if (!activeTab || !tabs.some(t => t.id === activeTab)) {
      setActiveTab(tabs[0].id)
    }
  }, [tabs, requestedTab, activeTab])

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId }, { replace: true })
  }

  // Se não há tabs disponíveis, mostrar mensagem
  if (tabs.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Organização</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Gerir estrutura organizacional e utilizadores
          </p>
        </div>
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
          <p className="text-yellow-800 dark:text-yellow-200">
            Não tem permissões para aceder a nenhuma secção desta página.
          </p>
        </div>
      </div>
    )
  }

  const ActiveComponent = tabs.find(t => t.id === activeTab)?.component

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Organização</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Gerir estrutura organizacional e utilizadores
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        <nav className="flex space-x-8 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => handleSelectTab(tab.id)}
                className={`
                  flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap
                  ${activeTab === tab.id
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:hover:text-gray-300'
                  }
                `}
              >
                <Icon className="w-5 h-5" />
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Tab Content */}
      <div>
        {ActiveComponent && <ActiveComponent />}
      </div>
    </div>
  )
}

export default Organization
