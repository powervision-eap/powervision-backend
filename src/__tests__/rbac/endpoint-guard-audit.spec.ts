/**
 * Endpoint Guard Audit — Every controller endpoint must have an access guard.
 *
 * Scans all *.controller.ts files and verifies each HTTP method handler
 * (@Get, @Post, @Patch, @Put, @Delete) has one of:
 *   1. @RequirePermission(module, action) — module-level RBAC
 *   2. @Public() — explicitly public (login, register, etc.)
 *   3. Documented intentional omission (comment with "No @RequirePermission" pattern)
 *
 * This test fails if ANY new endpoint is added without a guard, preventing
 * accidental security regressions.
 *
 * OWASP ASVS 4.1.1: Every access control decision must be enforced server-side.
 * SOC 2 CC6.1: Logical access controls restrict access to information assets.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC_ROOT = path.resolve(__dirname, '../../modules');

/** Endpoints that are INTENTIONALLY unguarded with documented reasons. */
const INTENTIONAL_EXCEPTIONS: Record<string, string[]> = {
  // Auth controller — personal endpoints scoped by @CurrentUser('sub')
  'auth/auth.controller.ts': [
    'change-password', // Own password — scoped by JWT sub
    'logout', // Own session — scoped by JWT sub
    'profile', // Own profile — scoped by JWT sub (GET + PATCH + POST photo + DELETE photo)
    'login-history', // Own login history — scoped by JWT sub
  ],
  // Reference data — read-only lookup used by forms across all modules
  'reference-data/reference-data.controller.ts': ['GET /reference-data'],
  // Accounts list — used as lookup dropdown across multiple modules
  'accounts/accounts.controller.ts': ['GET /accounts (findAll)'],
  // Service codes — GET :id is a lookup used by multiple views
  'service-codes/service-codes.controller.ts': ['GET :id'],
  // Roles — my-permissions is how the frontend loads the current user's own permissions
  'roles/roles.controller.ts': ['my-permissions'],
  // Settings — session-timeout GET is read by auth-store at login for all users
  'settings/settings.controller.ts': ['session-timeout GET'],
  // Cases — account/:id and employee/:id lookups used by detail pages
  'cases/cases.controller.ts': ['account/:accountId', 'employee/:employeeId'],
  // Sessions — provider/:id lookup used by provider detail pages
  'sessions/sessions.controller.ts': ['provider/:providerId'],
  // Custom fields — GET list used by forms
  'custom-fields/custom-fields.controller.ts': ['GET /custom-fields'],
  // Content — eap-scope used by mobile + CMS, FAQs read is public-facing
  'content/content.controller.ts': ['eap-scope', 'faqs GET'],
  // Surveys — pending and results are read by reports pages (already module-gated at page level)
  'surveys/surveys.controller.ts': ['pending', 'results'],
};

function findControllers(dir: string): string[] {
  const controllers: string[] = [];
  if (!fs.existsSync(dir)) return controllers;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      controllers.push(...findControllers(fullPath));
    } else if (entry.name.endsWith('.controller.ts') && !entry.name.endsWith('.spec.ts')) {
      controllers.push(fullPath);
    }
  }
  return controllers;
}

describe('Endpoint Guard Audit — Every endpoint must have access control', () => {
  const controllers = findControllers(SRC_ROOT);

  it('discovers at least 15 controllers', () => {
    expect(controllers.length).toBeGreaterThanOrEqual(15);
  });

  for (const controllerPath of controllers) {
    const relPath = path.relative(SRC_ROOT, controllerPath);
    const content = fs.readFileSync(controllerPath, 'utf-8');
    const lines = content.split('\n');

    // Find all HTTP method decorators
    const endpoints: Array<{ line: number; method: string; route: string }> = [];
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(/^\s*@(Get|Post|Patch|Put|Delete)\((?:'([^']*)'|"([^"]*)")?\)/);
      if (match) {
        endpoints.push({
          line: i + 1,
          method: match[1],
          route: match[2] || match[3] || '/',
        });
      }
    }

    if (endpoints.length === 0) continue;

    describe(relPath, () => {
      // Check for class-level guard
      const classSection = content.split(/class\s+\w+/)[0] || '';
      const hasClassGuard = classSection.includes('@RequirePermission');

      for (const ep of endpoints) {
        it(`${ep.method} ${ep.route} (line ${ep.line}) has a guard`, () => {
          // Check surrounding lines (5 above, 5 below) for guards
          const contextStart = Math.max(0, ep.line - 6);
          const contextEnd = Math.min(lines.length - 1, ep.line + 5);
          const context = lines.slice(contextStart, contextEnd).join('\n');

          const hasGuard =
            hasClassGuard || context.includes('@RequirePermission') || context.includes('@Public');

          // Check if it's an intentional exception
          const isException = Object.entries(INTENTIONAL_EXCEPTIONS).some(
            ([file, patterns]) =>
              relPath.includes(file) &&
              patterns.some((p) => ep.route.includes(p) || context.includes(p)),
          );

          // Check for documented intentional omission
          const hasDocComment =
            context.includes('No @RequirePermission') ||
            context.includes('Any authenticated user') ||
            context.includes('No permission decorator intentionally');

          expect(hasGuard || isException || hasDocComment).toBe(true);
        });
      }
    });
  }
});
