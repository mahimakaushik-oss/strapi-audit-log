/**
 * Example Plugin Configuration
 *
 * Place this configuration in your Strapi project:
 * - config/plugins.ts (for TypeScript projects)
 * - config/plugins.js (for JavaScript projects)
 */

export default {
  // ... other plugin configurations

  /**
   * Audit Log Plugin Configuration
   */
  'audit-log': {
    enabled: true,
    config: {
      /**
       * Enable or disable audit logging globally
       * @default true
       */
      enabled: true,

      /**
       * Content types to exclude from audit logging
       * Provide the full content type UID (e.g., 'api::article.article')
       *
       * Common exclusions:
       * - Upload files (frequent, low value)
       * - Permissions and roles (system changes)
       * - Analytics or log collections (circular logging)
       *
       * @default []
       */
      excludeContentTypes: [
        // System content types
        'plugin::upload.file',
        'plugin::upload.folder',
        'plugin::users-permissions.permission',
        'plugin::users-permissions.role',
        'admin::permission',
        'admin::role',
        'admin::api-token',
        'admin::api-token-permission',
        'admin::transfer-token',
        'admin::transfer-token-permission',

        // Custom exclusions (examples)
        // 'api::analytics.analytics',
        // 'api::log.log',
        // 'api::session.session',
      ],
    },
  },
};

/**
 * Alternative: JavaScript Configuration
 *
 * If using config/plugins.js:
 *
 * module.exports = {
 *   'audit-log': {
 *     enabled: true,
 *     config: {
 *       enabled: true,
 *       excludeContentTypes: [
 *         'plugin::upload.file',
 *         'plugin::users-permissions.permission',
 *       ],
 *     },
 *   },
 * };
 */

/**
 * Environment-Specific Configuration
 *
 * You can also create environment-specific configurations:
 *
 * config/env/development/plugins.ts
 * config/env/production/plugins.ts
 * config/env/staging/plugins.ts
 *
 * Example for production (more exclusions for performance):
 *
 * export default {
 *   'audit-log': {
 *     enabled: true,
 *     config: {
 *       enabled: true,
 *       excludeContentTypes: [
 *         'plugin::upload.file',
 *         'plugin::upload.folder',
 *         'plugin::users-permissions.permission',
 *         'plugin::users-permissions.role',
 *         'admin::permission',
 *         'admin::role',
 *         'api::session.session',
 *         'api::analytics.analytics',
 *       ],
 *     },
 *   },
 * };
 *
 * Example for development (log everything):
 *
 * export default {
 *   'audit-log': {
 *     enabled: true,
 *     config: {
 *       enabled: true,
 *       excludeContentTypes: [],
 *     },
 *   },
 * };
 */
