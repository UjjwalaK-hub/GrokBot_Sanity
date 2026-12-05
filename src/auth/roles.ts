import type { EnvConfig, RoleName } from '../config/types';

export interface ResolvedRole {
  role: RoleName;
  method: 'microsoft_sso' | 'email_password';
  usernameEnv: string;
  passwordEnv: string;
  storageStatePath: string;
}

export function resolveRole(env: EnvConfig, role: RoleName = 'admin'): ResolvedRole {
  const match = env.roles.find((item) => item.role === role);
  if (match) {
    return {
      role,
      method: match.method,
      usernameEnv: match.username_env,
      passwordEnv: match.password_env,
      storageStatePath: match.storage_state_path,
    };
  }
  return {
    role,
    method: env.auth.method,
    usernameEnv: env.auth.username_env,
    passwordEnv: env.auth.password_env,
    storageStatePath: env.auth.storage_state_path,
  };
}
