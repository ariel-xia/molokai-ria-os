// ─────────────────────────────────────────────────────────────
// src/types/auth.ts
// Authentication and authorization types
// ─────────────────────────────────────────────────────────────

export enum UserRole {
  CLIENT = 'CLIENT',
  ADVISOR = 'ADVISOR',
  COMPLIANCE_OFFICER = 'COMPLIANCE_OFFICER',
  ADMIN = 'ADMIN',
}

export type Permission =
  | 'read:own_portfolio'
  | 'read:client_portfolio'
  | 'read:all_portfolios'
  | 'write:client_data'
  | 'write:compliance_flags'
  | 'read:compliance_flags'
  | 'read:audit_log'
  | 'write:audit_log'
  | 'approve:agent_actions'
  | 'read:usage_stats'
  | 'write:usage_limits'
  | 'admin:users'
  | 'admin:firm'
  | 'read:documents'
  | 'write:documents'
  | 'read:goals'
  | 'write:goals'
  | 'chat:client_agent'
  | 'chat:advisor_agent';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  repId?: string; // only for ADVISOR role
  firmId: string;
  permissions: Permission[];
}

export interface TokenPayload {
  // Standard JWT claims
  sub: string; // userId
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  jti: string;
  // Molokai custom claims
  email: string;
  displayName: string;
  role: UserRole;
  repId?: string;
  firmId: string;
  permissions: Permission[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: Omit<AuthUser, 'permissions'>;
}

export interface B2CTokenClaims {
  oid: string;
  sub: string;
  email?: string;
  preferred_username?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  'extension_role'?: string;
  'extension_repId'?: string;
  'extension_firmId'?: string;
  tfp?: string; // policy
  scp?: string; // scopes
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  nbf: number;
}

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.CLIENT]: [
    'read:own_portfolio',
    'read:documents',
    'read:goals',
    'write:goals',
    'chat:client_agent',
  ],
  [UserRole.ADVISOR]: [
    'read:client_portfolio',
    'write:client_data',
    'read:compliance_flags',
    'approve:agent_actions',
    'read:usage_stats',
    'read:documents',
    'write:documents',
    'read:goals',
    'write:goals',
    'chat:advisor_agent',
  ],
  [UserRole.COMPLIANCE_OFFICER]: [
    'read:all_portfolios',
    'read:compliance_flags',
    'write:compliance_flags',
    'read:audit_log',
    'write:audit_log',
    'read:usage_stats',
    'read:documents',
  ],
  [UserRole.ADMIN]: [
    'read:own_portfolio',
    'read:client_portfolio',
    'read:all_portfolios',
    'write:client_data',
    'write:compliance_flags',
    'read:compliance_flags',
    'read:audit_log',
    'write:audit_log',
    'approve:agent_actions',
    'read:usage_stats',
    'write:usage_limits',
    'admin:users',
    'admin:firm',
    'read:documents',
    'write:documents',
    'read:goals',
    'write:goals',
    'chat:client_agent',
    'chat:advisor_agent',
  ],
};
