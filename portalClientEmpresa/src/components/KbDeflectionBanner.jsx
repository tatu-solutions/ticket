import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lightbulb, BookOpen, CheckCircle2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api'
import sanitizeHtml from '../utils/sanitizeHtml'

const KbDeflectionBanner = ({ query = '', onResolved = null }) => {
  const navigate = useNavigate()
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(false)
  const [previewArticle, setPreviewArticle] = useState(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const clean = String(query || '').trim()
    if (clean.length < 4) {
      setSuggestions([])
      return undefined
    }
    setDismissed(false)
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const { data } = await api.get('/knowledge/suggest', { params: { q: clean, limit: 4 } })
        setSuggestions(data.suggestions || [])
      } catch {
        setSuggestions([])
      } finally {
        setLoading(false)
      }
    }, 350)

    return () => clearTimeout(timer)
  }, [query])

  const openArticle = async (articleId) => {
    try {
      const { data } = await api.get(`/knowledge/${articleId}`)
      setPreviewArticle(data.article || null)
    } catch {
      navigate('/knowledge')
    }
  }

  const handleResolvedSelfService = () => {
    setPreviewArticle(null)
    toast.success('Ótimo! Ficamos felizes por ter resolvido sem precisar de abrir ticket.')
    if (onResolved) {
      onResolved()
    } else {
      navigate('/')
    }
  }

  if (dismissed || (!loading && suggestions.length === 0)) return null

  return (
    <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-900/20 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold text-sm">
          <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Possíveis soluções rápidas na Base de Conhecimento</span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-amber-700 dark:text-amber-300 hover:opacity-75"
          aria-label="Fechar sugestões"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-amber-800 dark:text-amber-300">A procurar artigos relacionados...</p>
      ) : (
        <div className="space-y-2">
          {suggestions.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => openArticle(art.id)}
              className="w-full text-left p-3 rounded-lg bg-white dark:bg-gray-800 border border-amber-200/70 dark:border-gray-700 hover:border-primary-400 transition-colors"
            >
              <div className="flex items-center gap-2 font-medium text-sm text-gray-900 dark:text-white">
                <BookOpen className="w-4 h-4 text-primary-600 shrink-0" />
                <span>{art.title}</span>
              </div>
              {art.excerpt && (
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">{art.excerpt}</p>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Modal de Leitura Rápida */}
      {previewArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setPreviewArticle(null)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto border border-gray-200 dark:border-gray-700 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">{previewArticle.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              className="prose dark:prose-invert max-w-none text-sm text-gray-700 dark:text-gray-300"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewArticle.content || '') }}
            />
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg"
              >
                Ainda preciso de abrir ticket
              </button>
              <button
                type="button"
                onClick={handleResolvedSelfService}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
              >
                <CheckCircle2 className="w-4 h-4" />
                Isto resolveu o meu problema!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default KbDeflectionBanner
