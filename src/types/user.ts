import { UserRole } from './common'

// ─── Utilisateur authentifié (extrait du JWT) ─────────────────────────────────
export interface AuthUser {
  sub: string
  email: string
  firstName: string
  lastName: string
  phone: string
  roles: UserRole[]
}

// ─── Réponse admin utilisateur (SUPER_ADMIN) ─────────────────────────────────
export interface AdminUserResponse {
  id: string
  keycloakId: string
  firstName: string
  lastName: string
  phone: string
  email?: string
  avatarUrl?: string
  active: boolean
  pinConfigured: boolean
  roles: string[]
  /** PRE_ENROLLED = ajouté par un admin de tontine, pas encore inscrit */
  accountStatus: 'ACTIVE' | 'PRE_ENROLLED'
  createdAt: string
  updatedAt: string
}

// ─── Résultat recherche utilisateur par téléphone ────────────────────────────
export interface UserSearchResult {
  id: string
  firstName: string
  lastName: string
  phone: string
  accountStatus: string
}

// ─── Réponse inscription complète ────────────────────────────────────────────
export interface RegisterCompleteResponse {
  userId?: string
  keycloakId: string
  phone: string
  firstName: string
  lastName: string
  email?: string
  role: string
  /** B13 : connexion automatique (absents si elle a échoué → repli sur l'écran de connexion) */
  access_token?: string
  refresh_token?: string
  expires_in?: number
  pin_configured?: boolean
}

// ─── Profil utilisateur connecté ─────────────────────────────────────────────
export interface UserProfile {
  id: string
  firstName: string
  lastName: string
  phone: string
  email?: string
  avatarUrl?: string
  active: boolean
  pinConfigured: boolean
  roles: string[]
  createdAt: string
  updatedAt: string
}

// ─── Requêtes Auth ────────────────────────────────────────────────────────────
export interface LoginRequest {
  username: string
  password: string
  clientType: 'WEB' | 'MOBILE'
  deviceInfo?: string
  /** B53 : identifiant stable de l'appareil (session longue de confiance) */
  appareilId?: string
}

// ─── Réponse login (Keycloak snake_case) ─────────────────────────────────────
export interface LoginResponse {
  access_token: string
  refresh_token: string
  expires_in: number
  refresh_expires_in: number
  token_type: string
  session_state: string
  scope: string
}

export interface PinLoginRequest {
  phone: string
  pin: string
  clientType: 'WEB' | 'MOBILE'
  deviceInfo?: string
  /** B53 : seule la session de CET appareil est rejouée */
  appareilId?: string
}

export interface LogoutRequest {
  refreshToken: string
  clientType?: 'WEB' | 'MOBILE'
  /** B53 : déconnexion complète de cet appareil (révoque sa session de confiance) */
  appareilId?: string
}

export interface RefreshTokenRequest {
  refreshToken: string
}

// ─── Inscription (3 étapes OTP) ───────────────────────────────────────────────
export interface SendOtpRequest {
  phone: string
}

export interface VerifyOtpRequest {
  phone: string
  code: string
}

export interface RegisterCompleteRequest {
  phone: string
  firstName: string
  lastName: string
  password: string
  email?: string
  /** B13 : permet la connexion automatique après inscription */
  clientType?: 'WEB' | 'MOBILE'
  deviceInfo?: string
  /** B53 : identifiant stable de l'appareil */
  appareilId?: string
}

// ─── Reset mot de passe ───────────────────────────────────────────────────────
export interface ResetPasswordRequest {
  phone: string
  code: string
  newPassword: string
}

// ─── PIN ──────────────────────────────────────────────────────────────────────
export interface PinSetupRequest {
  pin: string
  confirmPin: string
  /** B53 : avec le mot de passe, cet appareil devient de confiance dès la création du PIN */
  motDePasse?: string
  appareilId?: string
  clientType?: 'WEB' | 'MOBILE'
  deviceInfo?: string
}

/** Réponse de `pin/setup` (B53, B55) */
export interface PinSetupResponse {
  /** true : cet appareil est de confiance, le PIN suffira pendant des mois */
  confiance?: boolean
  /** B55 : jetons de la nouvelle session hors ligne, présents seulement quand `confiance` = true */
  access_token?: string
  refresh_token?: string
}

export interface PinResetRequest {
  phone: string
  otp: string
  newPin: string
  confirmPin: string
}

// ─── Profil ───────────────────────────────────────────────────────────────────
export interface UpdateProfileRequest {
  firstName?: string
  lastName?: string
  email?: string
}

export interface PhoneChangeRequest {
  newPhone: string
}

export interface PhoneChangeVerifyRequest {
  newPhone: string
  code: string
}

// ─── Gestion des rôles (SUPER_ADMIN) ─────────────────────────────────────────
export interface UpdateUserRolesRequest {
  roles: string[]
}

// ─── Contexte Auth ────────────────────────────────────────────────────────────
export interface AuthContextType {
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (username: string, password: string) => Promise<{ user: AuthUser | null; pinConfigured?: boolean }>
  logout: () => Promise<void>
  hasRole: (role: UserRole) => boolean
  isSuperAdmin: () => boolean
  isAdmin: () => boolean
  isMember: () => boolean
}
