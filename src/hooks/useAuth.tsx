import { useContext, createContext, useState, ReactNode, useCallback } from 'react'
import { UserRole } from '@/types/common'
import { AuthUser, AuthContextType } from '@/types/user'
import {
  getAccessToken,
  storeSession, clearAccessToken,
  getAuthUser, isTokenExpired,
  setPinConfigured, detectClientType,
  getRefreshToken, getClientType, clearAll, verrouillerSession, setTokens, getUserPhone,
} from '@/lib/tokenStorage'
import { describeDevice } from '@/lib/device'
import { getAppareilId } from '@/lib/appareil'
import { viderCachesRuntime } from '@/pwa/miseAJour'
import api, { renouvelerJetons } from '@/services/api'

interface ExtendedAuthContextType extends AuthContextType {
  loginWithPin: (phone: string, pin: string) => Promise<AuthUser | null>
  /** B53 : avec le mot de passe, l'appareil devient de confiance (`true` renvoyé) */
  setupPin: (pin: string, confirmPin: string, motDePasse?: string) => Promise<boolean>
  /**
   * Renouvelle les jetons sans reconnexion (ex. : rôle gestionnaire obtenu après création d'une
   * tontine — B12). Renvoie false si le renouvellement échoue ; la session en cours reste valable.
   */
  refreshSession: () => Promise<boolean>
  /** Ouvre une session à partir de jetons déjà obtenus (connexion automatique après inscription) */
  ouvrirSession: (accessToken: string, refreshToken: string, phone: string, pinConfigured?: boolean) => void
  /** Déconnexion complète : ferme la session côté serveur et oublie l'appareil (téléphone, PIN) */
  logoutComplet: () => Promise<void>
}

const AuthContext = createContext<ExtendedAuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const token = getAccessToken()
    if (!token || isTokenExpired(token)) {
      clearAccessToken()
      return null
    }
    return getAuthUser(token)
  })
  const [isLoading, setIsLoading] = useState(false)

  // ─── Login mot de passe ────────────────────────────────────────────────────
  const login = useCallback(async (username: string, password: string): Promise<{ user: AuthUser | null; pinConfigured?: boolean }> => {
    setIsLoading(true)
    try {
      const { data } = await api.post<{
        data: { access_token: string; refresh_token: string; pin_configured?: boolean }
      }>('/v1/auth/login', {
        username,
        password,
        clientType: detectClientType(),
        deviceInfo: describeDevice(),
        appareilId: getAppareilId(),
      })

      const { access_token, refresh_token, pin_configured: pinConfigured } = data.data
      storeSession(access_token, refresh_token, username)

      if (pinConfigured !== undefined) setPinConfigured(pinConfigured)

      const authUser = getAuthUser(access_token)
      setUser(authUser)
      return { user: authUser, pinConfigured }
    } finally {
      setIsLoading(false)
    }
  }, [])

  // ─── Login PIN ─────────────────────────────────────────────────────────────
  // Pas de Bearer manuel — l'intercepteur Axios gère le refresh automatiquement
  // si l'access token est expiré, ce qui fournit le Bearer pour identifier la session.
  const loginWithPin = useCallback(async (phone: string, pin: string): Promise<AuthUser | null> => {
    setIsLoading(true)
    try {
      const { data } = await api.post<{ data: { access_token: string; refresh_token: string } }>(
        '/v1/auth/login-pin',
        {
          phone,
          pin,
          clientType: detectClientType(),
          deviceInfo: describeDevice(),
          appareilId: getAppareilId(),
        }
      )
      const { access_token, refresh_token } = data.data
      storeSession(access_token, refresh_token, phone)
      const authUser = getAuthUser(access_token)
      setUser(authUser)
      return authUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  // ─── Setup PIN ─────────────────────────────────────────────────────────────
  // B53 : avec le mot de passe, le backend ouvre une nouvelle session hors ligne pour cet appareil et révoque
  // celle du jeton reçu à la connexion, sans renvoyer de jetons. Le front se reconnecte donc aussitôt avec le PIN
  // qui vient d'être créé, sinon le prochain renouvellement échouerait et déconnecterait l'utilisateur.
  const setupPin = useCallback(async (pin: string, confirmPin: string, motDePasse?: string): Promise<boolean> => {
    const { data } = await api.post<{ data?: { confiance?: boolean; access_token?: string; refresh_token?: string } | null }>('/v1/auth/pin/setup', {
      pin,
      confirmPin,
      ...(motDePasse ? { motDePasse } : {}),
      appareilId: getAppareilId(),
      clientType: detectClientType(),
      deviceInfo: describeDevice(),
    })
    setPinConfigured(true)
    const reponse = data?.data
    const confiance = !!reponse?.confiance
    if (reponse?.access_token && reponse.refresh_token) {
      setTokens(reponse.access_token, reponse.refresh_token)
      setUser(getAuthUser(reponse.access_token))
    } else if (confiance) {
      const phone = getUserPhone()
      if (phone) {
        try {
          const { data: pinData } = await api.post<{ data: { access_token: string; refresh_token: string } }>('/v1/auth/login-pin', {
            phone, pin, clientType: detectClientType(), deviceInfo: describeDevice(), appareilId: getAppareilId(),
          })
          setTokens(pinData.data.access_token, pinData.data.refresh_token)
          setUser(getAuthUser(pinData.data.access_token))
        } catch { /* le PIN est créé ; au pire, le prochain renouvellement renverra vers la connexion */ }
      }
    }
    return confiance
  }, [])

  // ─── Renouvellement silencieux ─────────────────────────────────────────────
  // Même renouvellement que l'intercepteur (FR26) : un seul appel /v1/auth/refresh à la fois
  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const accessToken = await renouvelerJetons()
      setUser(getAuthUser(accessToken))
      return true
    } catch {
      return false
    }
  }, [])

  // ─── Session ouverte à partir de jetons (inscription → accueil sans reconnexion, B13) ──
  const ouvrirSession = useCallback((accessToken: string, refreshToken: string, phone: string, pinConfigured?: boolean) => {
    storeSession(accessToken, refreshToken, phone)
    if (pinConfigured !== undefined) setPinConfigured(pinConfigured)
    setUser(getAuthUser(accessToken))
  }, [])

  // ─── Logout complet (« Oublier cet appareil ») ──────────────────────────────
  const logoutComplet = useCallback(async (): Promise<void> => {
    const refreshToken = getRefreshToken()
    try {
      // B53 : révoque la session de confiance de cet appareil ; l'appareilId est gardé (clearAll n'y touche pas)
      if (refreshToken) await api.post('/v1/auth/logout', { refreshToken, clientType: getClientType(), appareilId: getAppareilId() })
    } catch { /* non bloquant */ }
    clearAll()
    setUser(null)
    window.location.href = '/login'
  }, [])

  // ─── Logout (soft) ────────────────────────────────────────────────────────
  // Ne termine pas la session Keycloak côté backend : refresh token + phone +
  // isPinConfigured restent en localStorage.
  // StartRoute voit phone+isPinConfigured=true → redirige vers /pin.
  // L'intercepteur Axios gère le refresh si l'access token est expiré.
  // Pour un logout complet (changer de compte), utiliser handleChangeAccount
  // sur l'écran PIN qui appelle /auth/logout + clearAll().
  const logout = useCallback(async (): Promise<void> => {
    clearAccessToken()
    verrouillerSession()
    void viderCachesRuntime()
    setUser(null)
    window.location.href = '/'
  }, [])

  const hasRole = (role: UserRole): boolean => user?.roles.includes(role) ?? false

  return (
    <AuthContext.Provider value={{
      user,
      isLoading,
      isAuthenticated: !!user,
      login,
      loginWithPin,
      setupPin,
      refreshSession,
      ouvrirSession,
      logoutComplet,
      logout,
      hasRole,
      isSuperAdmin: () => hasRole(UserRole.SUPER_ADMIN),
      isAdmin:      () => hasRole(UserRole.ADMIN),
      isMember:     () => hasRole(UserRole.MEMBER),
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): ExtendedAuthContextType {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
