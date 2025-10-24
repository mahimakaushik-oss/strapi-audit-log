import type { Core } from '@strapi/strapi';

/**
 * Audit Subscriber
 * Listens to database lifecycle events and creates audit log entries
 */
export default ({ strapi }: { strapi: Core.Strapi }) => {
  return {
    /**
     * Initialize the audit subscriber
     * Subscribe to database lifecycle events
     */
    initialize() {
      strapi.db.lifecycles.subscribe(async (event) => {
        try {
          const { action, model, params, result, state } = event;

          // Skip if this is an audit log operation (prevent infinite loop)
          if (model?.uid === 'plugin::audit-log.audit-log') {
            return;
          }

          // Skip if model is not defined
          if (!model?.uid) {
            return;
          }

          // Get audit log service
          const auditLogService = strapi.plugin('audit-log').service('audit-log');

          // Check if logging is enabled for this content type
          if (!auditLogService.isEnabled(model.uid)) {
            return;
          }

          // Extract user context from request state
          const ctx = state?.ctx;
          const userContext = auditLogService.getUserContext(ctx);

          // Handle different lifecycle events
          switch (action) {
            case 'afterCreate':
              await this.handleCreate(model, result, userContext);
              break;

            case 'afterUpdate':
              await this.handleUpdate(model, params, result, userContext);
              break;

            case 'afterDelete':
              await this.handleDelete(model, params, result, userContext);
              break;

            case 'afterDeleteMany':
              await this.handleDeleteMany(model, params, userContext);
              break;

            default:
              // Other lifecycle events are not logged
              break;
          }
        } catch (error) {
          // Log error but don't throw - we don't want to break the main operation
          strapi.log.error('[Audit Log Subscriber] Error processing lifecycle event:', error);
        }
      });

      strapi.log.info('[Audit Log] Subscriber initialized and listening to lifecycle events');
    },

    /**
     * Handle create operations
     */
    async handleCreate(model: any, result: any, userContext: any) {
      const auditLogService = strapi.plugin('audit-log').service('audit-log');

      const entry = {
        contentType: model.uid,
        documentId: result?.documentId || result?.id || 'unknown',
        action: 'create' as const,
        user: userContext.userId,
        payload: this.sanitizePayload(result),
        previousData: null,
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
      };

      await auditLogService.createLog(entry);
    },

    /**
     * Handle update operations
     */
    async handleUpdate(model: any, params: any, result: any, userContext: any) {
      const auditLogService = strapi.plugin('audit-log').service('audit-log');

      // Get the previous data if available
      const previousData = params?.data?.$previousData || null;

      // Calculate diff if we have previous data
      const payload = previousData
        ? auditLogService.calculateDiff(previousData, result)
        : this.sanitizePayload(result);

      const entry = {
        contentType: model.uid,
        documentId: result?.documentId || result?.id || params?.where?.id || 'unknown',
        action: 'update' as const,
        user: userContext.userId,
        payload: payload,
        previousData: previousData ? this.sanitizePayload(previousData) : null,
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
      };

      await auditLogService.createLog(entry);
    },

    /**
     * Handle delete operations
     */
    async handleDelete(model: any, params: any, result: any, userContext: any) {
      const auditLogService = strapi.plugin('audit-log').service('audit-log');

      const entry = {
        contentType: model.uid,
        documentId: result?.documentId || result?.id || params?.where?.id || 'unknown',
        action: 'delete' as const,
        user: userContext.userId,
        payload: null,
        previousData: this.sanitizePayload(result),
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
      };

      await auditLogService.createLog(entry);
    },

    /**
     * Handle bulk delete operations
     */
    async handleDeleteMany(model: any, params: any, userContext: any) {
      const auditLogService = strapi.plugin('audit-log').service('audit-log');

      // For bulk deletes, we log a single entry with count
      const entry = {
        contentType: model.uid,
        documentId: 'bulk-delete',
        action: 'delete' as const,
        user: userContext.userId,
        payload: {
          bulkDelete: true,
          filters: params?.where,
        },
        previousData: null,
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
      };

      await auditLogService.createLog(entry);
    },

    /**
     * Sanitize payload by removing sensitive and unnecessary fields
     */
    sanitizePayload(data: any) {
      if (!data || typeof data !== 'object') {
        return data;
      }

      const sanitized = { ...data };

      // Remove sensitive fields
      const sensitiveFields = [
        'password',
        'resetPasswordToken',
        'confirmationToken',
        'blocked',
        'preferedLanguage',
      ];

      sensitiveFields.forEach((field) => {
        delete sanitized[field];
      });

      // Remove internal Strapi fields that are not useful in audit logs
      const internalFields = ['createdAt', 'updatedAt', 'publishedAt', 'createdBy', 'updatedBy'];

      internalFields.forEach((field) => {
        // Only remove if they exist
        if (field in sanitized) {
          delete sanitized[field];
        }
      });

      return sanitized;
    },
  };
};
