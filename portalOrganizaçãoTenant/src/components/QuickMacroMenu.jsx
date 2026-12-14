import { useEffect, useMemo, useState } from 'react'
import { Zap, Search, X } from 'lucide-react'
import api from '../services/api'

const BUILTIN_MACROS = [
  {
    id: 'builtin-saudacao',
    shortcut: 'saudacao',
    name: 'Saudação & Início de Análise',
    content: '<p>Olá {{client_name}},</p><p>Recebemos o seu ticket <strong>{{ticket_number}}</strong> ({{subject}}) e já estamos a analisar a situação. Assim que tivermos atualização, voltaremos a contactar.</p><p>Com os melhores cumprimentos,<br/>{{agent_name}}</p>',
    isBuiltin: true
  },
  {
    id: 'builtin-aguardando',
    shortcut: 'aguardando',
    name: 'Solicitar Informação Adicional',
    content: '<p>Olá {{client_name}},</p><p>Para avançarmos na resolução do ticket <strong>{{ticket_number}}</strong>, poderia por favor confirmar/enviar:</p><ul><li>Captura de ecrã do erro apresentado</li><li>Data e hora aproximada da ocorrência</li></ul><p>Ficamos a aguardar o seu retorno.<br/>{{agent_name}}</p>',
    isBuiltin: true
  },
  {
    id: 'builtin-resolvido',
    shortcut: 'resolvido',
    name: 'Confirmação de Resolução',
    content: '<p>Olá {{client_name}},</p><p>A intervenção referente ao ticket <strong>{{ticket_number}}</strong> foi concluída. Pedimos por favor que valide se tudo está operacional e confirme a resolução no portal.</p><p>Com os melhores cumprimentos,<br/>{{agent_name}}</p>',
    isBuiltin: true
  },
  {
    id: 'builtin-escalado',
    shortcut: 'escalado',
    name: 'Escalação para Equipa Especialista',
    content: '<p>Olá {{client_name}},</p><p>O ticket <strong>{{ticket_number}}</strong> foi escalado para a nossa equipa técnica de nível superior para análise aprofundada. Manteremos o acompanhamento prioritário.</p><p>{{agent_name}}</p>',
    isBuiltin: true
  }
]

const slugifyShortcut = (text = '') =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)

/**
 * Extrai um comando /atalho digitado no final do conteúdo HTML do editor.
 * Retorna null se o texto não terminar em /comando (ex: "/sla", "/").
 */
export const extractSlashCommand = (html = '') => {
  const plain = String(html || '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trimEnd()

  const match = plain.match(/(?:^|\s)\/([a-z0-9_-]{0,24})$/i)
  if (!match) return null
  return match[1].toLowerCase()
}

/**
 * Interpola variáveis dinâmicas do ticket e agente no texto da macro.
 */
export const interpolateMacroVariables = (template = '', context = {}) => {
  const map = {
    ticket_number: context.ticketNumber || '',
    subject: context.subject || '',
    client_name: context.clientName || 'Cliente',
    agent_name: context.agentName || 'Equipa de Suporte',
    status: context.status || '',
    priority: context.priority || ''
  }

  return String(template || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key) => {
    const k = String(key).toLowerCase()
    return map[k] !== undefined ? map[k] : `{{${key}}}`
  })
}

/**
 * Substitui o token /atalho no HTML atual pela macro renderizada (ou anexa ao final).
 */
export const applyMacroToCommentHtml = (currentHtml = '', renderedMacro = '') => {
  const html = String(currentHtml || '')
  const replaced = html.replace(/\/[a-z0-9_-]{0,24}(?=(\s|<\/p>|<br\s*\/?>)*$)/i, '')
  const trimmed = replaced.replace(/<p>\s*<\/p>$/i, '').trim()
  if (!trimmed || trimmed === '<p><br></p>') {
    return renderedMacro
  }
  return `${trimmed}${renderedMacro}`
}

const QuickMacroMenu = ({ commentHtml = '', ticket = null, user = null, onInsert }) => {
  const [templates, setTemplates] = useState([])
  const [manualOpen, setManualOpen] = useState(false)
  const [manualQuery, setManualQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)

  useEffect(() => {
    let active = true
    api.get('/templates')
      .then(({ data }) => {
        if (!active) return
        const orgTemplates = (data?.templates || []).map((t) => ({
          id: t.id,
          shortcut: t.shortcut || slugifyShortcut(t.name),
          name: t.name,
          content: t.content,
          usageCount: t.usageCount || 0,
          isBuiltin: false
        }))
        setTemplates(orgTemplates)
      })
      .catch(() => {
        if (active) setTemplates([])
      })
    return () => { active = false }
  }, [])

  const slashQuery = useMemo(() => extractSlashCommand(commentHtml), [commentHtml])
  const isOpen = manualOpen || slashQuery !== null
  const effectiveQuery = manualOpen ? manualQuery.trim().toLowerCase() : (slashQuery || '')

  const allMacros = useMemo(() => [...templates, ...BUILTIN_MACROS], [templates])

  const filteredMacros = useMemo(() => {
    if (!effectiveQuery) return allMacros.slice(0, 8)
    return allMacros
      .filter((m) =>
        m.name.toLowerCase().includes(effectiveQuery) ||
        String(m.shortcut || '').toLowerCase().includes(effectiveQuery) ||
        String(m.content || '').toLowerCase().includes(effectiveQuery)
      )
      .slice(0, 8)
  }, [allMacros, effectiveQuery])

  useEffect(() => {
    setSelectedIndex(0)
  }, [effectiveQuery, isOpen])

  const handleSelect = (macro) => {
    if (!macro) return
    const rendered = interpolateMacroVariables(macro.content, {
      ticketNumber: ticket?.ticketNumber,
      subject: ticket?.subject,
      clientName: ticket?.requester?.name || ticket?.requesterClientUser?.name || 'Cliente',
      agentName: user?.name || 'Equipa de Suporte',
      status: ticket?.status,
      priority: ticket?.priority
    })
    const nextHtml = applyMacroToCommentHtml(commentHtml, rendered)
    onInsert?.(nextHtml)
    setManualOpen(false)
    setManualQuery('')
  }

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setManualOpen(false)
      } else if (e.key === 'ArrowDown' && filteredMacros.length > 0) {
        if (manualOpen) e.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % filteredMacros.length)
      } else if (e.key === 'ArrowUp' && filteredMacros.length > 0) {
        if (manualOpen) e.preventDefault()
        setSelectedIndex((prev) => (prev - 1 + filteredMacros.length) % filteredMacros.length)
      } else if (e.key === 'Enter' && manualOpen && filteredMacros[selectedIndex]) {
        e.preventDefault()
        handleSelect(filteredMacros[selectedIndex])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, manualOpen, filteredMacros, selectedIndex])

  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Dica: digite <kbd className="px-1.5 py-0.5 text-[11px] bg-gray-100 dark:bg-gray-700 rounded border border-gray-300 dark:border-gray-600 font-mono">/atalho</kbd> no editor para inserir macros instantaneamente
        </span>
        <button
          type="button"
          onClick={() => setManualOpen((prev) => !prev)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
        >
          <Zap className="w-3.5 h-3.5" />
          /Macros
        </button>
      </div>

      {isOpen && (
        <div className="mb-2 bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-700 rounded-xl shadow-lg p-3 space-y-2 z-20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <Zap className="w-3.5 h-3.5" />
              <span>
                {slashQuery !== null ? `Atalho detetado: /${slashQuery}` : 'Inserir Macro Rápida (/atalho)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="p-0.5 text-gray-400 hover:text-gray-600"
              aria-label="Fechar macros"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {manualOpen && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Filtrar macro por /atalho ou nome..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700"
              />
            </div>
          )}

          {filteredMacros.length === 0 ? (
            <p className="text-xs text-gray-500 py-2 text-center">Nenhuma macro encontrada para &quot;/{effectiveQuery}&quot;</p>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700">
              {filteredMacros.map((macro, idx) => (
                <button
                  key={macro.id}
                  type="button"
                  onClick={() => handleSelect(macro)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                    idx === selectedIndex
                      ? 'bg-indigo-50 dark:bg-indigo-900/40'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">{macro.name}</span>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-indigo-600 dark:text-indigo-300">
                      /{macro.shortcut}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                    {String(macro.content || '').replace(/<[^>]*>/g, ' ').trim()}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default QuickMacroMenu
