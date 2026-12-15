/**
 * Sanitiza HTML rico (Base de Conhecimento, Tickets, etc.) usando DOMParser
 * para impedir XSS (scripts, iframes, handlers inline e URLs javascript:).
 */
export function sanitizeHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return ''

  if (typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(rawHtml, 'text/html')

  const forbiddenTags = ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'meta', 'link', 'base']
  forbiddenTags.forEach((tag) => {
    doc.querySelectorAll(tag).forEach((el) => el.remove())
  })

  doc.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase()
      const value = (attr.value || '').trim().toLowerCase()
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name)
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href') &&
        (value.startsWith('javascript:') || value.startsWith('vbscript:') || value.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name)
      }
    })
    if (el.tagName === 'A' && el.getAttribute('target') === '_blank') {
      el.setAttribute('rel', 'noopener noreferrer')
    }
  })

  return doc.body.innerHTML
}

/**
 * Extrai texto plano de HTML usando DOMParser sem executar scripts nem disparar eventos onerror.
 */
export function stripHtmlSafe(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return ''

  if (typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(rawHtml, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}
