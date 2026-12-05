import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface SecretHit {
  file: string;
  message: string;
}

const SECRET_KEY = /(?:^|[\s"'`])(password|passwd|secret|api[_-]?key|client_secret|access_token)\s*[:=]\s*['"]?([^\s'"]+)/i;

/**
 * Scan hub files for password-like literals. Env-var names (`QA_PREPROD_PASSWORD`)
 * and `$<password_env>` references are not literals.
 */
export function scanHubForSecrets(root: string): SecretHit[] {
  const files = [
    ...featureFiles(root),
    '03_ORCHESTRATOR/SUITE-REGISTRY.yaml',
    '01_ENV/ENV-PREPROD.yaml',
    '01_ENV/ENV-PROD.yaml',
  ];
  const hits: SecretHit[] = [];
  for (const file of files) {
    let text = '';
    try {
      text = readFileSync(join(root, file), 'utf8');
    } catch {
      continue;
    }
    const lines = text.split('\n');
    lines.forEach((line, index) => {
      const match = SECRET_KEY.exec(line);
      if (!match) return;
      const value = match[2] ?? '';
      if (isAllowedSecretToken(value)) return;
      hits.push({
        file,
        message: `${file}:${index + 1} has a literal ${match[1]} value`,
      });
    });
    const stepLiteral = /password\s+"[^"]+"/i.exec(text);
    if (stepLiteral) {
      hits.push({ file, message: `${file} step text contains a password literal` });
    }
  }
  return hits;
}

function featureFiles(root: string): string[] {
  try {
    return readdirSync(join(root, '02_SUITES'))
      .filter((name) => name.endsWith('.feature'))
      .map((name) => `02_SUITES/${name}`);
  } catch {
    return [];
  }
}

function isAllowedSecretToken(value: string): boolean {
  if (!value) return true;
  if (/^QA_[A-Z0-9_]+$/.test(value)) return true;
  if (value.startsWith('$') || value.startsWith('<')) return true;
  if (value === "''" || value === '""') return true;
  return false;
}

export function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  const unique = [...new Set(secrets.filter((secret) => secret.length >= 4))];
  unique.sort((a, b) => b.length - a.length);
  for (const secret of unique) out = out.split(secret).join('****');
  return out;
}
