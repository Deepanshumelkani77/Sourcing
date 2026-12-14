import axios from 'axios'

// Configure axios base URL for production
const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://courtly-papayawhip-coyote-22.hostingersite.com'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
})

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export default api
