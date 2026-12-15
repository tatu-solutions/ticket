const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'meta',
  'link',
  'base',
  'svg',
  'math',
])

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction'])

const isSafeUrl = (value) => {
  const normalized = String(value || '')
    .replace(/[\u0000-\u0020]+/g, '')
    .toLowerCase()
  if (!normalized) return true
  if (normalized.startsWith('#') || normalized.startsWith('/')) return true
  return (
    normalized.startsWith('http://') ||
    normalized.startsWith('https://') ||
    normalized.startsWith('mailto:') ||
    normalized.startsWith('tel:') ||
    normalized.startsWith('data:image/')
  )
}

export const sanitizeHtml = (rawHtml) => {
  if (!rawHtml || typeof rawHtml !== 'string') return ''

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '')
      .replace(/\son\w+='[^']*'/gi, '')
      .replace(/javascript:/gi, '')
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(rawHtml, 'text/html')

  const walk = (node) => {
    const children = Array.from(node.childNodes)
    for (const child of children) {
      if (child.nodeType === 1) {
        const tagName = child.tagName.toLowerCase()
        if (BLOCKED_TAGS.has(tagName)) {
          child.remove()
          continue
        }

        const attrs = Array.from(child.attributes)
        for (const attr of attrs) {
          const name = attr.name.toLowerCase()
          const value = attr.value || ''
          if (name.startsWith('on') || name === 'srcdoc') {
            child.removeAttribute(attr.name)
            continue
          }
          if (URL_ATTRS.has(name) && !isSafeUrl(value)) {
            child.removeAttribute(attr.name)
            continue
          }
          if (name === 'style' && /expression\s*\(|javascript:|url\s*\(\s*['"]?\s*javascript:/i.test(value)) {
            child.removeAttribute(attr.name)
          }
        }

        if (tagName === 'a' && child.getAttribute('target') === '_blank') {
          child.setAttribute('rel', 'noopener noreferrer')
        }

        walk(child)
      }
    }
  }

  walk(doc.body)
  return doc.body.innerHTML
}

export default sanitizeHtml
