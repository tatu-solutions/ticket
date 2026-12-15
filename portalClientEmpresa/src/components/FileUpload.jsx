import { useState, useRef, useEffect } from 'react'
import { Upload, X, File, Image as ImageIcon, FileText, Film } from 'lucide-react'
import toast from 'react-hot-toast'

const FileUpload = ({ onFilesChange, maxSize = 20, maxFiles = 5, accept = "*/*", resetTrigger = 0 }) => {
  const [files, setFiles] = useState([])
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef(null)
  const filesRef = useRef([])

  useEffect(() => {
    filesRef.current = files
  }, [files])

  // Limpar lista interna, object URLs e input file quando resetTrigger mudar
  useEffect(() => {
    if (resetTrigger > 0) {
      filesRef.current.forEach((f) => {
        if (f.preview) URL.revokeObjectURL(f.preview)
      })
      setFiles([])
      if (inputRef.current) {
        inputRef.current.value = ''
      }
      onFilesChange?.([])
    }
  }, [resetTrigger])

  // Cleanup de previews ao desmontar
  useEffect(() => {
    return () => {
      filesRef.current.forEach((f) => {
        if (f.preview) URL.revokeObjectURL(f.preview)
      })
    }
  }, [])

  const maxSizeBytes = maxSize * 1024 * 1024 // Convert MB to bytes

  const validateFile = (file) => {
    if (file.size > maxSizeBytes) {
      toast.error(`Arquivo ${file.name} excede o tamanho máximo de ${maxSize}MB`)
      return false
    }
    return true
  }

  const handleFiles = (newFiles) => {
    const validFiles = Array.from(newFiles).filter(validateFile)
    
    if (files.length + validFiles.length > maxFiles) {
      toast.error(`Máximo de ${maxFiles} arquivos permitidos`)
      return
    }

    const filesWithPreview = validFiles.map(file => ({
      file,
      id: Math.random().toString(36).substring(7),
      name: file.name,
      size: file.size,
      type: file.type,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    }))

    const updatedFiles = [...files, ...filesWithPreview]
    setFiles(updatedFiles)
    onFilesChange?.(updatedFiles.map(f => f.file))
  }

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files)
    }
  }

  const handleChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files)
      // Permitir selecionar novamente o mesmo ficheiro se removido
      e.target.value = ''
    }
  }

  const removeFile = (id) => {
    const target = files.find(f => f.id === id)
    if (target?.preview) {
      URL.revokeObjectURL(target.preview)
    }
    const updatedFiles = files.filter(f => f.id !== id)
    setFiles(updatedFiles)
    onFilesChange?.(updatedFiles.map(f => f.file))
  }

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
  }

  const getFileIcon = (type) => {
    if (type.startsWith('image/')) return <ImageIcon className="w-8 h-8" />
    if (type.startsWith('video/')) return <Film className="w-8 h-8" />
    if (type.includes('pdf') || type.includes('document')) return <FileText className="w-8 h-8" />
    return <File className="w-8 h-8" />
  }

  return (
    <div className="space-y-3">
      {/* Compact Drop Zone */}
      <div
        className={`relative border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
          dragActive
            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/10'
            : 'border-gray-300 dark:border-gray-600 hover:border-primary-400'
        }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accept}
          onChange={handleChange}
          className="hidden"
        />

        <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
        
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-primary-600 hover:text-primary-700 font-medium"
          >
            Clique para selecionar ficheiros
          </button>
          {' '}ou arraste aqui
        </p>
        
        <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
          Máximo {maxSize}MB por ficheiro. Formatos aceites: imagens, PDF, Word, Excel, texto
        </p>
      </div>

      {/* File List - Compact */}
      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700"
            >
              {/* Icon */}
              <div className="flex-shrink-0 text-gray-400">
                <File className="w-4 h-4" />
              </div>

              {/* File Info */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                  {file.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {formatFileSize(file.size)}
                </p>
              </div>

              {/* Remove Button */}
              <button
                type="button"
                onClick={() => removeFile(file.id)}
                className="flex-shrink-0 p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
                title="Remover"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default FileUpload
