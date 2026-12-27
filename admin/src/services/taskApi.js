import api from '../config/axios'

// Tasks the main admin assigns to employees
const BASE = '/api/admin/tasks'
const data = (p) => p.then((r) => r.data)

export const listTasks = (params) => data(api.get(BASE, { params }))
export const myTasks = (status = 'open') => data(api.get(`${BASE}/my`, { params: { status } }))
export const createTask = (body) => data(api.post(BASE, body))
export const updateTask = (id, body) => data(api.put(`${BASE}/${id}`, body))
export const deleteTask = (id) => data(api.delete(`${BASE}/${id}`))
export const setTaskStatus = (id, status, note = '') => data(api.patch(`${BASE}/${id}/status`, { status, note }))
export const commentOnTask = (id, note) => data(api.post(`${BASE}/${id}/comments`, { note }))
export const teamWorkload = () => data(api.get(`${BASE}/workload`))
export const employeeWorkload = (id) => data(api.get(`${BASE}/workload/${id}`))

export const apiMessage = (err, fallback = 'Something went wrong') => err?.response?.data?.message || err?.message || fallback
