import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL

const authApi = axios.create({
  baseURL: `${API_URL}/api/user/auth`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
})

// Add interceptor to include Authorization header from localStorage
authApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const sendSignupOTP = async (email) => {
  const response = await authApi.post(
    '/send-signup-otp',
    {
      email
    }
  )

  return response.data
}


export const verifySignupOTP = async (
  email,
  otp
) => {
  const response = await authApi.post(
    '/verify-signup-otp',
    {
      email,
      otp
    }
  )

  return response.data
}


export const signup = async (data) => {
  const response = await authApi.post(
    '/signup',
    data
  )

  return response.data
}


export const login = async (
  email,
  password
) => {
  const response = await authApi.post(
    '/login',
    {
      email,
      password
    }
  )

  return response.data
}


export const logout = async () => {
  const response = await authApi.post(
    '/logout'
  )

  return response.data
}


export const getMe = async () => {
  const response = await authApi.get(
    '/me'
  )

  return response.data
}


export const forgotPassword = async (
  email
) => {
  const response = await authApi.post(
    '/forgot-password',
    {
      email
    }
  )

  return response.data
}


export const resetPassword = async (
  token,
  password
) => {
  const response = await authApi.post(
    `/reset-password/${token}`,
    {
      password
    }
  )

  return response.data
}


export default authApi

// Customer dashboard: own requests/tickets/reviews, profile and password
export const getMyActivity = async () => (await authApi.get('/activity')).data
export const updateMyProfile = async (body) => (await authApi.put('/profile', body)).data
export const changeMyPassword = async (body) => (await authApi.put('/password', body)).data
