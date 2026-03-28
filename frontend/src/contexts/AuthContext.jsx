import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from '../lib/api'
import { createSocket, disconnectSocket } from '../lib/socket'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [workspaces, setWorkspaces] = useState([])
  const [activeWorkspace, setActiveWorkspace] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (token) {
      api.get('/auth/me')
        .then(res => {
          setUser(res.data.user)
          createSocket(token)
          return api.get('/workspaces')
        })
        .then(res => {
          setWorkspaces(res.data.workspaces)
          if (res.data.workspaces.length > 0) {
            setActiveWorkspace(res.data.workspaces[0])
          }
        })
        .catch(() => {
          localStorage.removeItem('accessToken')
          localStorage.removeItem('refreshToken')
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('accessToken', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    setUser(data.user)
    setWorkspaces(data.workspaces || [])
    if (data.workspaces?.length > 0) {
      setActiveWorkspace(data.workspaces[0])
    }
    createSocket(data.accessToken)
    return data
  }, [])

  const register = useCallback(async (email, password, displayName) => {
    const { data } = await api.post('/auth/register', { email, password, displayName })
    localStorage.setItem('accessToken', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    setUser(data.user)
    if (data.workspace) {
      setWorkspaces([data.workspace])
      setActiveWorkspace(data.workspace)
    }
    createSocket(data.accessToken)
    return data
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {}
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    setUser(null)
    setWorkspaces([])
    setActiveWorkspace(null)
    disconnectSocket()
  }, [])

  const refreshWorkspaces = useCallback(async () => {
    const { data } = await api.get('/workspaces')
    setWorkspaces(data.workspaces)
    return data.workspaces
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      workspaces,
      activeWorkspace,
      setActiveWorkspace,
      loading,
      login,
      register,
      logout,
      refreshWorkspaces,
      isAuthenticated: !!user
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
