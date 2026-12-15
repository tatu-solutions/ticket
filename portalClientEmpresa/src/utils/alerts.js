import toast from 'react-hot-toast'
import Swal from 'sweetalert2'

const getSwalTheme = () => {
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  return {
    background: isDark ? '#1f2937' : '#ffffff',
    color: isDark ? '#f3f4f6' : '#111827',
  }
}

// Alerta de confirmação de eliminação/desativação
export const confirmDelete = async (title = 'Tem certeza?', text = 'Esta ação não pode ser revertida!') => {
  const result = await Swal.fire({
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sim, confirmar',
    cancelButtonText: 'Cancelar',
    reverseButtons: true,
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#6b7280',
    ...getSwalTheme(),
  })
  return Boolean(result.isConfirmed)
}

// Alerta de sucesso
export const showSuccess = (title = 'Sucesso!', text = '') => {
  const message = text ? `${title}: ${text}` : title
  return toast.success(message, {
    duration: 2000,
    position: 'top-right',
  })
}

// Alerta de erro
export const showError = (title = 'Erro!', text = 'Algo correu mal.') => {
  const message = text ? `${title}: ${text}` : title
  return toast.error(message, {
    duration: 4000,
    position: 'top-right',
  })
}

// Alerta de informação
export const showInfo = (title, text) => {
  const message = text ? `${title}: ${text}` : title
  return toast(message, {
    duration: 3000,
    position: 'top-right',
    icon: 'ℹ️',
  })
}

// Confirmação genérica
export const confirmAction = async (title, text, confirmText = 'Confirmar', cancelText = 'Cancelar') => {
  const result = await Swal.fire({
    title,
    text,
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    confirmButtonColor: '#3b82f6',
    cancelButtonColor: '#6b7280',
    ...getSwalTheme(),
  })
  return Boolean(result.isConfirmed)
}

// Toast notification (mais discreto)
export const showToast = (message, icon = 'success') => {
  if (icon === 'success') {
    return toast.success(message, {
      duration: 3000,
      position: 'top-right',
    })
  } else if (icon === 'error') {
    return toast.error(message, {
      duration: 3000,
      position: 'top-right',
    })
  } else {
    return toast(message, {
      duration: 3000,
      position: 'top-right',
    })
  }
}

// Alerta de loading
export const showLoading = (title = 'A processar...') => {
  return toast.loading(title)
}

// Fechar loading
export const closeLoading = (toastId) => {
  if (toastId) {
    toast.dismiss(toastId)
  } else {
    toast.dismiss()
  }
}
