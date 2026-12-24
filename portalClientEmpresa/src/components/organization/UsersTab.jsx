import { useState, useEffect } from 'react'
import { Plus, Search, Edit, X, Save, UserPlus, Mail, Phone, Shield, ChevronLeft, ChevronRight, Power, KeyRound, Lock, CheckCircle2 } from 'lucide-react'
import Modal from '../Modal'
import PasswordInput from '../PasswordInput'
import Swal from 'sweetalert2'
import { confirmAction } from '../../utils/alerts'
import { usePermissions } from '../../hooks/usePermissions'
import organizationService from '../../services/organizationService'
import toast from 'react-hot-toast'

const UsersTab = () => {
  const { can } = usePermissions()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'client-user',
    canApprove: false,
    directionId: '',
    departmentId: '',
    sectionId: ''
  })
  const [saving, setSaving] = useState(false)

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(5)

  // Organizational data
  const [directions, setDirections] = useState([])
  const [departments, setDepartments] = useState([])
  const [sections, setSections] = useState([])
  const [allDepartments, setAllDepartments] = useState([])
  const [allSections, setAllSections] = useState([])

  useEffect(() => {
    loadUsers()
    loadOrganizationalData()
    
    // Cleanup function para restaurar scroll se o componente for desmontado
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [])

  // Effect para controlar modal
  useEffect(() => {
    if (showModal) {
      // Prevenir scroll quando modal está aberto
      document.body.style.overflow = 'hidden'
      
      // Handler para ESC
      const handleEscape = (e) => {
        if (e.key === 'Escape') {
          handleCloseModal()
        }
      }
      
      document.addEventListener('keydown', handleEscape)
      
      return () => {
        document.body.style.overflow = 'unset'
        document.removeEventListener('keydown', handleEscape)
      }
    }
  }, [showModal])

  const loadOrganizationalData = async () => {
    try {
      const [directionsRes, departmentsRes, sectionsRes] = await Promise.all([
        organizationService.getDirections(),
        organizationService.getDepartments(),
        organizationService.getSections()
      ])
      setDirections(directionsRes.data.directions || [])
      setAllDepartments(departmentsRes.data.departments || [])
      setAllSections(sectionsRes.data.sections || [])
    } catch (error) {
      console.error('Erro ao carregar dados organizacionais:', error)
    }
  }

  const loadUsers = async () => {
    setLoading(true)
    try {
      const response = await organizationService.getClientUsers()
      setUsers(response.data.users || [])
    } catch (error) {
      console.error('Erro ao carregar utilizadores:', error)
      toast.error('Erro ao carregar utilizadores')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenModal = (user = null) => {
    if (user) {
      setEditingUser(user)
      const userData = {
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        password: '',
        role: user.role,
        canApprove: Boolean(
          user.role === 'client-admin' ||
          user.settings?.canApprove ||
          user.permissions?.canApproveRequests
        ),
        directionId: user.directionId || '',
        departmentId: user.departmentId || '',
        sectionId: user.sectionId || ''
      }
      setFormData(userData)

      // Load dependent dropdowns
      if (userData.directionId) {
        filterDepartmentsByDirection(userData.directionId)
      }
      if (userData.departmentId) {
        filterSectionsByDepartment(userData.departmentId)
      }
    } else {
      setEditingUser(null)
      setFormData({
        name: '',
        email: '',
        phone: '',
        password: '',
        role: 'client-user',
        canApprove: false,
        directionId: '',
        departmentId: '',
        sectionId: ''
      })
      setDepartments([])
      setSections([])
    }
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingUser(null)
    setFormData({ name: '', email: '', phone: '', password: '', role: 'client-user', canApprove: false, directionId: '', departmentId: '', sectionId: '' })
    setDepartments([])
    setSections([])
  }

  const filterDepartmentsByDirection = (directionId) => {
    if (directionId) {
      const filtered = allDepartments.filter(d => String(d.directionId) === String(directionId))
      setDepartments(filtered)
    } else {
      setDepartments([])
    }
  }

  const filterSectionsByDepartment = (departmentId) => {
    if (departmentId) {
      const filtered = allSections.filter(s => String(s.departmentId) === String(departmentId))
      setSections(filtered)
    } else {
      setSections([])
    }
  }

  const handleDirectionChange = (directionId) => {
    setFormData({
      ...formData,
      directionId,
      departmentId: '',
      sectionId: ''
    })
    filterDepartmentsByDirection(directionId)
    setSections([])
  }

  const handleDepartmentChange = (departmentId) => {
    setFormData({
      ...formData,
      departmentId,
      sectionId: ''
    })
    filterSectionsByDepartment(departmentId)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    const trimmedPassword = formData.password?.trim() || ''
    if (!editingUser && trimmedPassword && trimmedPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres')
      return
    }

    setSaving(true)

    const payload = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone?.trim() || null,
      role: formData.role,
      canApprove: formData.role === 'client-admin' ? true : Boolean(formData.canApprove),
      directionId: formData.directionId ? formData.directionId : null,
      departmentId: formData.departmentId ? formData.departmentId : null,
      sectionId: formData.sectionId ? formData.sectionId : null,
      ...(!editingUser && trimmedPassword ? { password: trimmedPassword } : {})
    }

    try {
      if (editingUser) {
        await organizationService.updateClientUser(editingUser.id, payload)
        toast.success('Utilizador atualizado com sucesso!')
      } else {
        const response = await organizationService.createClientUser(payload)
        const tempPassword = response.data?.user?.tempPassword
        if (tempPassword) {
          const isDark = document.documentElement.classList.contains('dark')
          await Swal.fire({
            icon: 'success',
            title: 'Utilizador criado!',
            html: `<p class="text-sm mb-2">Guarde a senha temporária gerada para <strong>${payload.email}</strong>:</p><div class="p-3 rounded-lg font-mono text-base font-bold bg-gray-100 dark:bg-gray-700 select-all">${tempPassword}</div>`,
            confirmButtonText: 'Entendido',
            confirmButtonColor: '#3B82F6',
            background: isDark ? '#1f2937' : '#ffffff',
            color: isDark ? '#f3f4f6' : '#111827',
          })
        } else {
          toast.success('Utilizador criado com sucesso!')
        }
      }
      handleCloseModal()
      loadUsers()
    } catch (error) {
      console.error('Erro ao salvar utilizador:', error)
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Erro ao salvar utilizador')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (user) => {
    const isActive = user.isActive !== false
    const action = isActive ? 'desativar' : 'reativar'
    const confirmed = await confirmAction(
      `${isActive ? 'Desativar' : 'Reativar'} utilizador?`,
      `Tem certeza que deseja ${action} o utilizador "${user.name}"?`
    )

    if (!confirmed) return

    try {
      if (isActive) {
        await organizationService.deleteClientUser(user.id)
        toast.success('Utilizador desativado com sucesso!')
      } else {
        await organizationService.activateClientUser(user.id)
        toast.success('Utilizador reativado com sucesso!')
      }
      loadUsers()
    } catch (error) {
      console.error(`Erro ao ${action} utilizador:`, error)
      toast.error(error.response?.data?.error || error.response?.data?.message || `Erro ao ${action} utilizador`)
    }
  }

  const handleResetPassword = async (user) => {
    const isDark = document.documentElement.classList.contains('dark')
    const result = await Swal.fire({
      title: `Redefinir senha de ${user.name}`,
      text: 'Digite uma nova senha (mín. 6 caracteres) ou deixe em branco para gerar uma senha temporária automática:',
      input: 'password',
      inputPlaceholder: 'Nova senha (opcional)',
      inputAttributes: {
        minlength: 6,
        autocapitalize: 'off',
        autocorrect: 'off'
      },
      showCancelButton: true,
      confirmButtonText: 'Redefinir Senha',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      confirmButtonColor: '#3B82F6',
      cancelButtonColor: '#6b7280',
      background: isDark ? '#1f2937' : '#ffffff',
      color: isDark ? '#f3f4f6' : '#111827',
      preConfirm: (value) => {
        const trimmed = (value || '').trim()
        if (trimmed && trimmed.length < 6) {
          Swal.showValidationMessage('A senha deve ter no mínimo 6 caracteres')
          return false
        }
        return trimmed
      }
    })

    if (!result.isConfirmed) return

    try {
      const response = await organizationService.resetClientUserPassword(
        user.id,
        result.value ? { newPassword: result.value } : {}
      )
      const tempPassword = response.data?.tempPassword
      if (tempPassword) {
        await Swal.fire({
          icon: 'success',
          title: 'Senha redefinida!',
          html: `<p class="text-sm mb-2">Nova senha temporária para <strong>${user.email}</strong>:</p><div class="p-3 rounded-lg font-mono text-base font-bold bg-gray-100 dark:bg-gray-700 select-all">${tempPassword}</div>`,
          confirmButtonText: 'Entendido',
          confirmButtonColor: '#3B82F6',
          background: isDark ? '#1f2937' : '#ffffff',
          color: isDark ? '#f3f4f6' : '#111827',
        })
      } else {
        toast.success('Senha redefinida com sucesso!')
      }
    } catch (error) {
      console.error('Erro ao redefinir senha:', error)
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Erro ao redefinir senha')
    }
  }

  const filteredUsers = users.filter(user => {
    const matchesSearch =
      user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchTerm.toLowerCase())
    const isActive = user.isActive !== false
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && isActive) ||
      (statusFilter === 'inactive' && !isActive)
    return matchesSearch && matchesStatus
  })

  // Pagination logic
  const indexOfLastItem = currentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const currentUsers = filteredUsers.slice(indexOfFirstItem, indexOfLastItem)
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage)

  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber)
  }

  // Reset to page 1 when search, status filter or items per page changes
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, statusFilter, itemsPerPage])

  const handleItemsPerPageChange = (newItemsPerPage) => {
    setItemsPerPage(newItemsPerPage)
  }

  if (loading) {
    return <div className="text-center py-8">A carregar...</div>
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Pesquisar utilizadores..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-primary-500 dark:bg-gray-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm focus:ring-2 focus:ring-primary-500"
        >
          <option value="all">Todos os estados</option>
          <option value="active">Apenas ativos</option>
          <option value="inactive">Apenas inativos</option>
        </select>
        {can('client_users', 'create') && (
          <button
            onClick={() => handleOpenModal()}
            className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-5 h-5" />
            Novo Utilizador
          </button>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden lg:block bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Nome</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Email</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Telefone</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Organização</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Perfil</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {currentUsers.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-8 text-center text-gray-500">
                    Nenhum utilizador encontrado
                  </td>
                </tr>
              ) : (
                currentUsers.map((user) => {
                  const isActive = user.isActive !== false
                  return (
                    <tr key={user.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 ${!isActive ? 'opacity-60' : ''}`}>
                      <td className="px-6 py-4 font-medium">
                        <div className="flex items-center gap-2">
                          <span>{user.name}</span>
                          {!isActive && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded">
                              Inativo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{user.email}</td>
                      <td className="px-6 py-4 text-gray-600 dark:text-gray-300">{user.phone || '-'}</td>
                      <td className="px-6 py-4 text-xs">
                        {user.direction && (
                          <div className="text-blue-600 dark:text-blue-400">📍 {user.direction.name}</div>
                        )}
                        {user.department && (
                          <div className="text-orange-600 dark:text-orange-400">🏢 {user.department.name}</div>
                        )}
                        {user.section && (
                          <div className="text-green-600 dark:text-green-400">📁 {user.section.name}</div>
                        )}
                        {!user.direction && !user.department && !user.section && '-'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-1 text-xs rounded-full ${user.role === 'client-admin'
                              ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                            }`}>
                            {user.role === 'client-admin' ? 'Administrador' : 'Utilizador'}
                          </span>
                          {(user.role === 'client-admin' || user.settings?.canApprove || user.permissions?.canApproveRequests) && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                              title="Pode aprovar solicitações da empresa"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Aprovador
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5">
                          {can('client_users', 'update') && (
                            <>
                              <button
                                onClick={() => handleOpenModal(user)}
                                className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                                title="Editar"
                              >
                                <Edit className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                              </button>
                              <button
                                onClick={() => handleResetPassword(user)}
                                className="p-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded"
                                title="Redefinir senha"
                              >
                                <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                              </button>
                            </>
                          )}
                          {(isActive ? can('client_users', 'delete') : can('client_users', 'update')) && (
                            <button
                              onClick={() => handleToggleActive(user)}
                              className={`p-1.5 rounded ${isActive
                                ? 'hover:bg-red-100 dark:hover:bg-red-900/30'
                                : 'hover:bg-green-100 dark:hover:bg-green-900/30'
                              }`}
                              title={isActive ? 'Desativar' : 'Reativar'}
                            >
                              <Power className={`w-4 h-4 ${isActive ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`} />
                            </button>
                          )}
                          {!can('client_users', 'update') && !can('client_users', 'delete') && (
                            <span className="text-xs text-gray-400">Sem ações</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="lg:hidden space-y-3">
        {currentUsers.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-8 text-center text-gray-500">
            Nenhum utilizador encontrado
          </div>
        ) : (
          currentUsers.map((user) => {
            const isActive = user.isActive !== false
            return (
              <div key={user.id} className={`bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 ${!isActive ? 'opacity-65' : ''}`}>
                <div className="flex items-start justify-between mb-3 gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-lg">{user.name}</h3>
                      {!isActive && (
                        <span className="px-2 py-0.5 text-xs font-medium bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded">
                          Inativo
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 truncate">{user.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 justify-end">
                    <span className={`px-2 py-1 text-xs rounded-full whitespace-nowrap ${user.role === 'client-admin'
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                      }`}>
                      {user.role === 'client-admin' ? 'Administrador' : 'Utilizador'}
                    </span>
                    {(user.role === 'client-admin' || user.settings?.canApprove || user.permissions?.canApproveRequests) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        Aprovador
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  {user.phone && (
                    <div className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
                      <Phone className="w-4 h-4" />
                      <span>{user.phone}</span>
                    </div>
                  )}

                  {(user.direction || user.department || user.section) && (
                    <div className="space-y-1">
                      {user.direction && (
                        <div className="text-blue-600 dark:text-blue-400 text-xs">📍 {user.direction.name}</div>
                      )}
                      {user.department && (
                        <div className="text-orange-600 dark:text-orange-400 text-xs">🏢 {user.department.name}</div>
                      )}
                      {user.section && (
                        <div className="text-green-600 dark:text-green-400 text-xs">📁 {user.section.name}</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-gray-200 dark:border-gray-700">
                  {can('client_users', 'update') && (
                    <>
                      <button
                        onClick={() => handleOpenModal(user)}
                        className="flex-1 px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg flex items-center justify-center gap-2 text-sm"
                      >
                        <Edit className="w-4 h-4" />
                        Editar
                      </button>
                      <button
                        onClick={() => handleResetPassword(user)}
                        className="flex-1 px-3 py-2 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-300 rounded-lg flex items-center justify-center gap-2 text-sm"
                      >
                        <KeyRound className="w-4 h-4" />
                        Senha
                      </button>
                    </>
                  )}
                  {(isActive ? can('client_users', 'delete') : can('client_users', 'update')) && (
                    <button
                      onClick={() => handleToggleActive(user)}
                      className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center gap-2 text-sm ${isActive
                        ? 'bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400'
                        : 'bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30 text-green-600 dark:text-green-400'
                      }`}
                    >
                      <Power className="w-4 h-4" />
                      {isActive ? 'Desativar' : 'Reativar'}
                    </button>
                  )}
                  {!can('client_users', 'update') && !can('client_users', 'delete') && (
                    <div className="flex-1 text-center text-xs text-gray-400">Sem ações disponíveis</div>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Pagination - Always show if there are users */}
      {filteredUsers.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 px-4 py-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Items per page selector */}
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-600 dark:text-gray-400">Mostrar:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
                className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1 text-sm bg-white dark:bg-gray-700 focus:ring-2 focus:ring-primary-500"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="text-gray-600 dark:text-gray-400">por página</span>
            </div>

            {/* Page info */}
            <div className="text-sm text-gray-600 dark:text-gray-400">
              A mostrar {indexOfFirstItem + 1} a {Math.min(indexOfLastItem, filteredUsers.length)} de {filteredUsers.length} utilizadores
            </div>

            {/* Navigation */}
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePageChange(1)}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Primeira página"
                >
                  ««
                </button>
                
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                
                <div className="flex items-center gap-1">
                  {[...Array(totalPages)].map((_, index) => {
                    const pageNumber = index + 1
                    // Show first page, last page, current page, and pages around current
                    if (
                      pageNumber === 1 ||
                      pageNumber === totalPages ||
                      (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                    ) {
                      return (
                        <button
                          key={pageNumber}
                          onClick={() => handlePageChange(pageNumber)}
                          className={`px-3 py-1 rounded-lg text-sm min-w-[32px] ${
                            currentPage === pageNumber
                              ? 'bg-primary-600 text-white'
                              : 'border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          {pageNumber}
                        </button>
                      )
                    } else if (
                      pageNumber === currentPage - 2 ||
                      pageNumber === currentPage + 2
                    ) {
                      return <span key={pageNumber} className="px-2 text-gray-400">...</span>
                    }
                    return null
                  })}
                </div>

                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Próxima página"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handlePageChange(totalPages)}
                  disabled={currentPage === totalPages}
                  className="px-2 py-1 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Última página"
                >
                  »»
                </button>
              </div>
            )}
          </div>

          {/* Mobile pagination - simplified */}
          {totalPages > 1 && (
            <div className="sm:hidden mt-3 flex items-center justify-between">
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>

              <span className="text-sm text-gray-600 dark:text-gray-400">
                Página {currentPage} de {totalPages}
              </span>

              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="flex items-center gap-2 px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Próxima
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal Criar/Editar */}
      <Modal
        isOpen={showModal}
        onClose={handleCloseModal}
        ariaLabel={editingUser ? 'Editar Utilizador' : 'Novo Utilizador'}
      >
          <div
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[calc(100vh-24px)] overflow-hidden"
          >
            
            {/* Header com gradiente */}
            <div className="bg-gradient-to-r from-primary-500 to-primary-600 text-white px-6 py-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold flex items-center gap-2">
                    {editingUser ? <Edit className="w-6 h-6" /> : <UserPlus className="w-6 h-6" />}
                    {editingUser ? 'Editar Utilizador' : 'Novo Utilizador'}
                  </h2>
                  <p className="text-primary-100 text-sm mt-1">
                    {editingUser
                      ? 'Atualize as informações do utilizador do cliente'
                      : 'Adicione um novo utilizador ao cliente'
                    }
                  </p>
                </div>
                <button
                  onClick={handleCloseModal}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                  title="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto max-h-[calc(90vh-220px)]">
              <div className="bg-gray-50 dark:bg-gray-900 p-6">
                <form id="userForm" onSubmit={handleSubmit} className="space-y-5">
                  {/* Card: Informações Básicas */}
                  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                      <UserPlus className="w-5 h-5 text-primary-500" />
                      Informações Básicas
                    </h3>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Nome Completo *</label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        required
                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                        placeholder="Ex: João Silva"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1">
                        <Mail className="w-4 h-4 text-gray-400" />
                        Email *
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        required
                        disabled={!!editingUser}
                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        placeholder="joao.silva@empresa.com"
                      />
                      {editingUser && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">O email não pode ser alterado</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1">
                        <Phone className="w-4 h-4 text-gray-400" />
                        Telefone
                      </label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+244 9XX XXX XXX"
                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  {/* Card: Perfil */}
                  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                      <Shield className="w-5 h-5 text-primary-500" />
                      Perfil e Função
                    </h3>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Perfil *</label>
                      <select
                        value={formData.role}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            role: e.target.value,
                            canApprove: e.target.value === 'client-admin' ? true : formData.canApprove
                          })
                        }
                        required
                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                      >
                        <option value="client-user">Utilizador</option>
                        <option value="client-admin">Administrador</option>
                      </select>
                    </div>

                    <label
                      className={`flex items-start gap-3 px-4 py-3 border-2 rounded-lg transition-colors ${
                        formData.role === 'client-admin'
                          ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-900/20 cursor-not-allowed'
                          : 'border-gray-300 dark:border-gray-600 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={formData.role === 'client-admin' || Boolean(formData.canApprove)}
                        disabled={formData.role === 'client-admin'}
                        onChange={(e) => setFormData({ ...formData, canApprove: e.target.checked })}
                        className="w-5 h-5 mt-0.5 text-emerald-600 rounded focus:ring-2 focus:ring-emerald-500"
                      />
                      <div className="flex-1">
                        <span className="font-medium flex items-center gap-1.5 text-gray-900 dark:text-white">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Permissão de Aprovador de Solicitações
                        </span>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {formData.role === 'client-admin'
                            ? 'Administradores já possuem autoridade automática para aprovar solicitações da empresa.'
                            : 'Permite aprovar ou rejeitar solicitações de serviço pendentes desta empresa no Portal Cliente.'}
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* Card: Estrutura Organizacional */}
                  <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                      <Shield className="w-5 h-5 text-primary-500" />
                      Estrutura Organizacional (Opcional)
                    </h3>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Direção</label>
                      <select
                        value={formData.directionId}
                        onChange={(e) => handleDirectionChange(e.target.value)}
                        className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                      >
                        <option value="">Selecione uma direção</option>
                        {directions.map(dir => (
                          <option key={dir.id} value={dir.id}>{dir.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Departamento</label>
                        <select
                          value={formData.departmentId}
                          onChange={(e) => handleDepartmentChange(e.target.value)}
                          className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!formData.directionId || departments.length === 0}
                        >
                          <option value="">Selecione um departamento</option>
                          {departments.map(dept => (
                            <option key={dept.id} value={dept.id}>{dept.name}</option>
                          ))}
                        </select>
                        {formData.directionId && departments.length === 0 && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Nenhum departamento disponível nesta direção</p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Secção</label>
                        <select
                          value={formData.sectionId}
                          onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                          className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          disabled={!formData.departmentId || sections.length === 0}
                        >
                          <option value="">Selecione uma secção</option>
                          {sections.map(sec => (
                            <option key={sec.id} value={sec.id}>{sec.name}</option>
                          ))}
                        </select>
                        {formData.departmentId && sections.length === 0 && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Nenhuma secção disponível neste departamento</p>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-gray-500 dark:text-gray-400">Defina a hierarquia organizacional do utilizador: Direção → Departamento → Secção</p>
                  </div>

                  {/* Card: Credenciais (apenas na criação) */}
                  {!editingUser && (
                    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                        <Lock className="w-5 h-5 text-primary-500" />
                        Credenciais de Acesso
                      </h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Senha Inicial (Opcional)
                        </label>
                        <PasswordInput
                          value={formData.password}
                          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                          minLength={6}
                          showStrength
                          autoComplete="new-password"
                          placeholder="Mínimo 6 caracteres (ou deixe vazio para gerar automaticamente)"
                          className="py-3"
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Se deixar em branco, uma senha temporária será gerada automaticamente e exibida após a criação.
                        </p>
                      </div>
                    </div>
                  )}

                </form>
              </div>
            </div>

            {/* Footer fixo com botões */}
            <div className="bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 px-6 py-4">
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 px-5 py-2.5 border-2 border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 font-medium transition-colors"
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="userForm"
                  disabled={saving}
                  className="flex-1 px-5 py-2.5 bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-5 h-5" />
                  {saving ? 'A guardar...' : (editingUser ? 'Atualizar' : 'Criar')} Utilizador
                </button>
              </div>
            </div>
          </div>
      </Modal>
    </div>
  )
}

export default UsersTab
