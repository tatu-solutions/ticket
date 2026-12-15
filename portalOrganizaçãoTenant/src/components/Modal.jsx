import { useEffect } from 'react'
import { createPortal } from 'react-dom'

/**
 * Componente Modal que renderiza usando Portal
 * Garante que o modal sempre apareça acima de todos os elementos
 */
const Modal = ({ isOpen, onClose, children }) => {
  // Prevenir scroll quando modal está aberto
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  // Fechar com ESC
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isOpen && onClose) {
        onClose()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const modalRoot = document.getElementById('modal-root') || document.body

  return createPortal(
    <div
      onClick={onClose}
      className="fixed top-0 left-0 right-0 bottom-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 sm:p-6 md:p-8 animate-in fade-in duration-200"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full flex items-center justify-center">
        {children}
      </div>
    </div>,
    modalRoot
  )
}

export default Modal
