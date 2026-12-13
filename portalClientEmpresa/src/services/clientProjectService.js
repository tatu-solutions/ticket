import api from './api'

export const clientProjectService = {
  getAll: async (params = {}) => {
    const response = await api.get('/client/projects', { params })
    return response.data
  },

  getById: async (id) => {
    const response = await api.get(`/client/projects/${id}`)
    return response.data
  },

  downloadCalendarIcs: async (id, fileName = 'projeto.ics') => {
    const response = await api.get(`/client/projects/${id}/calendar.ics`, {
      responseType: 'blob'
    })
    const blob = new Blob([response.data], { type: 'text/calendar;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', fileName)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
    return true
  }
}

export default clientProjectService
