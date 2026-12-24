import { useState } from 'react'
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Eye,
  Wrench,
  GripVertical,
  CheckSquare
} from 'lucide-react'

export const FIELD_TYPES = [
  { value: 'text', label: 'Texto curto' },
  { value: 'textarea', label: 'Texto longo' },
  { value: 'number', label: 'Número' },
  { value: 'select', label: 'Lista de seleção (1 opção)' },
  { value: 'multiselect', label: 'Seleção múltipla' },
  { value: 'radio', label: 'Escolha única (Radio)' },
  { value: 'checkbox', label: 'Caixa de confirmação (Sim/Não)' },
  { value: 'date', label: 'Data' },
  { value: 'email', label: 'Email' },
  { value: 'tel', label: 'Telefone' },
  { value: 'url', label: 'Link / URL' }
]

const TYPES_WITH_OPTIONS = new Set(['select', 'multiselect', 'radio'])

export const slugifyFieldName = (label = '', fallbackIndex = 1) => {
  const slug = String(label || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return slug || `campo_${fallbackIndex}`
}

export const createEmptyField = (index = 1) => ({
  name: `campo_${index}`,
  label: `Novo Campo ${index}`,
  type: 'text',
  required: false,
  placeholder: '',
  description: '',
  options: []
})

/**
 * Normaliza e garante nomes únicos válidos antes de persistir na BD.
 */
export const normalizeCustomFields = (fields = []) => {
  if (!Array.isArray(fields)) return []
  const usedNames = new Set()

  return fields
    .filter((f) => f && (f.label?.trim() || f.name?.trim()))
    .map((field, idx) => {
      const label = String(field.label || field.name || `Campo ${idx + 1}`).trim()
      let baseName = slugifyFieldName(field.name || label, idx + 1)
      let uniqueName = baseName
      let suffix = 2
      while (usedNames.has(uniqueName)) {
        uniqueName = `${baseName}_${suffix++}`
      }
      usedNames.add(uniqueName)

      const type = FIELD_TYPES.some((t) => t.value === field.type) ? field.type : 'text'
      const normalized = {
        name: uniqueName,
        label,
        type,
        required: Boolean(field.required),
        placeholder: String(field.placeholder || '').trim(),
        description: String(field.description || '').trim()
      }

      if (TYPES_WITH_OPTIONS.has(type)) {
        const rawOptions = Array.isArray(field.options) ? field.options : []
        normalized.options = rawOptions
          .map((opt) => {
            if (typeof opt === 'string') {
              const clean = opt.trim()
              return clean ? { value: slugifyFieldName(clean, 1), label: clean } : null
            }
            if (opt && typeof opt === 'object') {
              const lbl = String(opt.label || opt.value || '').trim()
              if (!lbl) return null
              return { value: String(opt.value || slugifyFieldName(lbl, 1)).trim(), label: lbl }
            }
            return null
          })
          .filter(Boolean)
      }

      if (type === 'number') {
        if (field.min !== '' && field.min !== undefined && field.min !== null) {
          normalized.min = Number(field.min)
        }
        if (field.max !== '' && field.max !== undefined && field.max !== null) {
          normalized.max = Number(field.max)
        }
      }

      return normalized
    })
}

const CatalogFormBuilder = ({ fields = [], onChange }) => {
  const [viewMode, setViewMode] = useState('builder') // 'builder' | 'preview'
  const [previewValues, setPreviewValues] = useState({})

  const safeFields = Array.isArray(fields) ? fields : []

  const updateFields = (next) => {
    onChange?.(next)
  }

  const handleAddField = () => {
    const next = [...safeFields, createEmptyField(safeFields.length + 1)]
    updateFields(next)
    setViewMode('builder')
  }

  const handleUpdateField = (index, patch) => {
    const next = safeFields.map((field, idx) => {
      if (idx !== index) return field
      const updated = { ...field, ...patch }
      // Atualizar name automaticamente se ainda estiver no padrão campo_N
      if (patch.label !== undefined && (!field.name || /^campo_\d+$/.test(field.name))) {
        updated.name = slugifyFieldName(patch.label, idx + 1)
      }
      if (patch.type && TYPES_WITH_OPTIONS.has(patch.type) && (!Array.isArray(updated.options) || updated.options.length === 0)) {
        updated.options = [
          { value: 'opcao_1', label: 'Opção 1' },
          { value: 'opcao_2', label: 'Opção 2' }
        ]
      }
      return updated
    })
    updateFields(next)
  }

  const handleMove = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= safeFields.length) return
    const next = [...safeFields]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    updateFields(next)
  }

  const handleDuplicate = (index) => {
    const orig = safeFields[index]
    const copy = {
      ...orig,
      label: `${orig.label || 'Campo'} (Cópia)`,
      name: `${orig.name || `campo_${index + 1}`}_copia`,
      options: Array.isArray(orig.options) ? orig.options.map((o) => (typeof o === 'object' ? { ...o } : o)) : []
    }
    const next = [...safeFields]
    next.splice(index + 1, 0, copy)
    updateFields(next)
  }

  const handleDelete = (index) => {
    updateFields(safeFields.filter((_, idx) => idx !== index))
  }

  const handleOptionsTextChange = (index, text) => {
    const lines = text.split('\n')
    const parsed = lines.map((line) => {
      const clean = line.trim()
      return { value: slugifyFieldName(clean, 1), label: clean }
    })
    handleUpdateField(index, { options: parsed })
  }

  const formatOptionsToText = (options = []) =>
    (Array.isArray(options) ? options : [])
      .map((opt) => (typeof opt === 'object' ? opt.label || opt.value || '' : String(opt)))
      .join('\n')

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold flex items-center gap-2 text-blue-600 dark:text-blue-400">
            <Wrench className="w-5 h-5" />
            Construtor de Formulário Dinâmico ({safeFields.length} campo{safeFields.length !== 1 ? 's' : ''})
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Defina os campos que o solicitante deve preencher ao pedir este serviço.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-700 p-0.5 border border-gray-200 dark:border-gray-600">
            <button
              type="button"
              onClick={() => setViewMode('builder')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'builder'
                  ? 'bg-white dark:bg-gray-800 text-primary-600 dark:text-primary-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              Editor
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-gray-800 text-primary-600 dark:text-primary-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Pré-visualização
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddField}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Adicionar Campo
          </button>
        </div>
      </div>

      {safeFields.length === 0 ? (
        <div className="text-center py-8 bg-gray-50 dark:bg-gray-900/40 rounded-lg border border-dashed border-gray-300 dark:border-gray-600">
          <CheckSquare className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Nenhum campo personalizado configurado
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-3">
            O solicitante verá apenas os campos padrão (Detalhes Adicionais, Anexos e Urgência).
          </p>
          <button
            type="button"
            onClick={handleAddField}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Criar Primeiro Campo
          </button>
        </div>
      ) : viewMode === 'preview' ? (
        /* PREVIEW AO VIVO */
        <div className="bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-primary-400">
              Pré-visualização ao vivo (visão do solicitante)
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">Interativo — sem envio real</span>
          </div>

          <div className="space-y-4">
            {safeFields.map((field, idx) => {
              const key = field.name || `preview_${idx}`
              const val = previewValues[key] ?? ''
              const inputClass =
                'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
              const opts = (Array.isArray(field.options) ? field.options : []).filter((o) =>
                typeof o === 'object' ? o.label || o.value : String(o).trim()
              )

              return (
                <div key={key} className="space-y-1">
                  {field.type !== 'checkbox' && (
                    <label className="block text-sm font-medium text-gray-800 dark:text-gray-200">
                      {field.label || `Campo ${idx + 1}`}
                      {field.required && <span className="text-red-500 ml-1">*</span>}
                    </label>
                  )}
                  {field.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">{field.description}</p>
                  )}

                  {field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={val}
                      onChange={(e) => setPreviewValues({ ...previewValues, [key]: e.target.value })}
                      placeholder={field.placeholder || 'Escreva aqui...'}
                      className={inputClass}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      value={val}
                      onChange={(e) => setPreviewValues({ ...previewValues, [key]: e.target.value })}
                      className={inputClass}
                    >
                      <option value="">Selecione...</option>
                      {opts.map((opt, i) => {
                        const v = typeof opt === 'object' ? opt.value : opt
                        const l = typeof opt === 'object' ? opt.label : opt
                        return (
                          <option key={v || i} value={v}>
                            {l}
                          </option>
                        )
                      })}
                    </select>
                  ) : field.type === 'multiselect' ? (
                    <div className="flex flex-wrap gap-2">
                      {opts.map((opt, i) => {
                        const v = typeof opt === 'object' ? opt.value : opt
                        const l = typeof opt === 'object' ? opt.label : opt
                        const arr = Array.isArray(val) ? val : []
                        const checked = arr.includes(v)
                        return (
                          <label
                            key={v || i}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const nextArr = checked ? arr.filter((x) => x !== v) : [...arr, v]
                                setPreviewValues({ ...previewValues, [key]: nextArr })
                              }}
                              className="rounded text-primary-600"
                            />
                            <span>{l}</span>
                          </label>
                        )
                      })}
                    </div>
                  ) : field.type === 'radio' ? (
                    <div className="flex flex-wrap gap-3">
                      {opts.map((opt, i) => {
                        const v = typeof opt === 'object' ? opt.value : opt
                        const l = typeof opt === 'object' ? opt.label : opt
                        return (
                          <label key={v || i} className="inline-flex items-center gap-1.5 text-sm cursor-pointer">
                            <input
                              type="radio"
                              name={`preview_radio_${key}`}
                              checked={val === v}
                              onChange={() => setPreviewValues({ ...previewValues, [key]: v })}
                              className="text-primary-600"
                            />
                            <span>{l}</span>
                          </label>
                        )
                      })}
                    </div>
                  ) : field.type === 'checkbox' ? (
                    <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setPreviewValues({ ...previewValues, [key]: e.target.checked })}
                        className="rounded text-primary-600"
                      />
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {field.label || `Campo ${idx + 1}`}
                        {field.required && <span className="text-red-500 ml-1">*</span>}
                      </span>
                    </label>
                  ) : (
                    <input
                      type={field.type === 'number' || field.type === 'date' || field.type === 'email' || field.type === 'tel' || field.type === 'url' ? field.type : 'text'}
                      value={val}
                      min={field.min}
                      max={field.max}
                      onChange={(e) => setPreviewValues({ ...previewValues, [key]: e.target.value })}
                      placeholder={field.placeholder || ''}
                      className={inputClass}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /* EDITOR VISUAL */
        <div className="space-y-3">
          {safeFields.map((field, index) => (
            <div
              key={`${field.name || 'field'}-${index}`}
              className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  <GripVertical className="w-4 h-4 text-gray-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Campo #{index + 1}
                  </span>
                  {field.required && (
                    <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                      Obrigatório
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMove(index, -1)}
                    className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40"
                    title="Mover para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === safeFields.length - 1}
                    onClick={() => handleMove(index, 1)}
                    className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-40"
                    title="Mover para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(index)}
                    className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
                    title="Duplicar campo"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(index)}
                    className="p-1.5 rounded text-red-600 hover:bg-red-100 dark:hover:bg-red-900/30"
                    title="Remover campo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Rótulo (Label) *
                  </label>
                  <input
                    type="text"
                    value={field.label || ''}
                    onChange={(e) => handleUpdateField(index, { label: e.target.value })}
                    placeholder="Ex: Número de Património"
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Tipo de Campo
                  </label>
                  <select
                    value={field.type || 'text'}
                    onChange={(e) => handleUpdateField(index, { type: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  >
                    {FIELD_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Identificador Técnico
                  </label>
                  <input
                    type="text"
                    value={field.name || ''}
                    onChange={(e) => handleUpdateField(index, { name: e.target.value })}
                    placeholder="numero_patrimonio"
                    className="w-full px-3 py-2 text-sm font-mono border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Placeholder (opcional)
                  </label>
                  <input
                    type="text"
                    value={field.placeholder || ''}
                    onChange={(e) => handleUpdateField(index, { placeholder: e.target.value })}
                    placeholder="Ex: PAT-00123"
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Texto de Ajuda (opcional)
                  </label>
                  <input
                    type="text"
                    value={field.description || ''}
                    onChange={(e) => handleUpdateField(index, { description: e.target.value })}
                    placeholder="Instruções breves para o utilizador..."
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              {TYPES_WITH_OPTIONS.has(field.type) && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Opções (uma por linha)
                  </label>
                  <textarea
                    rows={3}
                    value={formatOptionsToText(field.options)}
                    onChange={(e) => handleOptionsTextChange(index, e.target.value)}
                    placeholder={'Opção 1\nOpção 2\nOpção 3'}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                  />
                </div>
              )}

              {field.type === 'number' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Mínimo</label>
                    <input
                      type="number"
                      value={field.min ?? ''}
                      onChange={(e) => handleUpdateField(index, { min: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Máximo</label>
                    <input
                      type="number"
                      value={field.max ?? ''}
                      onChange={(e) => handleUpdateField(index, { max: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(field.required)}
                  onChange={(e) => handleUpdateField(index, { required: e.target.checked })}
                  className="rounded text-primary-600 focus:ring-primary-500"
                />
                <span>Campo de preenchimento obrigatório</span>
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default CatalogFormBuilder
