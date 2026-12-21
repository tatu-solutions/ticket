import { useState, useEffect } from 'react'
import Sidebar from './Sidebar'
import Header from './Header'
import SubscriptionAlert from './SubscriptionAlert'
import CommandPalette from './CommandPalette'

const SIDEBAR_STORAGE_KEY = 'tdesk-org-sidebar-collapsed'

const readDesktopCollapsedPref = () => {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024
      setIsMobile(mobile)
      if (!mobile) {
        setSidebarOpen(!readDesktopCollapsedPref())
      } else {
        setSidebarOpen(false)
      }
    }

    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  const handleSetSidebarOpen = (nextValue) => {
    setSidebarOpen((prev) => {
      const resolved = typeof nextValue === 'function' ? nextValue(prev) : nextValue
      if (!isMobile) {
        try {
          localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!resolved))
        } catch {
          // Ignorar erro de localStorage
        }
      }
      return resolved
    })
  }

  const handleSidebarToggle = () => {
    handleSetSidebarOpen((prev) => !prev)
  }

  const handleCloseSidebar = () => {
    if (isMobile) {
      setSidebarOpen(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <CommandPalette />
      {/* Overlay para mobile */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={handleCloseSidebar}
        />
      )}

      <Sidebar
        isOpen={sidebarOpen}
        setIsOpen={handleSetSidebarOpen}
        isMobile={isMobile}
        onClose={handleCloseSidebar}
      />

      <div className={`${sidebarOpen && !isMobile ? 'pl-64' : 'pl-0 lg:pl-20'} transition-all duration-300`}>
        <Header toggleSidebar={handleSidebarToggle} />

        <main className="p-3 sm:p-4 md:p-6">
          <div className="max-w-7xl mx-auto">
            {/* Alerta de Subscrição */}
            <SubscriptionAlert />

            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

export default Layout
