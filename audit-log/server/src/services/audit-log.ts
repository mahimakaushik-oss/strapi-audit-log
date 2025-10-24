import type { Core } from '@strapi/strapi';

interface AuditLogEntry {
  contentType: string;
  documentId: string;
  action: 'create' | 'update' | 'delete';
  user?: number;
  payload?: any;
  previousData?: any;
  ipAddress?: string;
  userAgent?: string;
}

interface FindLogsParams {
  filters?: {
    contentType?: string;
    userId?: number;
    action?: 'create' | 'update' | 'delete';
    startDate?: string;
    endDate?: string;
  };
  pagination?: {
    page?: number;
    pageSize?: number;
  };
  sort?: string | string[];
}

const auditLogService = ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * Check if audit logging is enabled for a specific content type
   */
  isEnabled(contentType?: string): boolean {
    const config = strapi.plugin('audit-log').config;

    if (!config.enabled) {
      return false;
    }

    if (contentType && config.excludeContentTypes.includes(contentType)) {
      return false;
    }

    return true;
  },

  /**
   * Create a new audit log entry
   */
  async createLog(entry: AuditLogEntry) {
    try {
      // Check if logging is enabled for this content type
      if (!this.isEnabled(entry.contentType)) {
        return null;
      }

      // Create the audit log entry
      const auditLog = await strapi.documents('plugin::audit-log.audit-log').create({
        data: {
          contentType: entry.contentType,
          documentId: entry.documentId,
          action: entry.action,
          user: entry.user,
          payload: entry.payload,
          previousData: entry.previousData,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
        },
      });

      return auditLog;
    } catch (error) {
      // Log error but don't throw - we don't want to break the main operation
      strapi.log.error('[Audit Log] Failed to create audit log entry:', error);
      return null;
    }
  },

  /**
   * Find audit logs with filtering, pagination, and sorting
   */
  async findLogs(params: FindLogsParams = {}) {
    const { filters = {}, pagination = {}, sort = ['createdAt:desc'] } = params;

    // Build query filters
    const queryFilters: any = {};

    if (filters.contentType) {
      queryFilters.contentType = { $eq: filters.contentType };
    }

    if (filters.userId) {
      queryFilters.user = { id: { $eq: filters.userId } };
    }

    if (filters.action) {
      queryFilters.action = { $eq: filters.action };
    }

    // Date range filtering
    if (filters.startDate || filters.endDate) {
      queryFilters.createdAt = {};
      if (filters.startDate) {
        queryFilters.createdAt.$gte = filters.startDate;
      }
      if (filters.endDate) {
        queryFilters.createdAt.$lte = filters.endDate;
      }
    }

    // Pagination settings
    const page = pagination.page || 1;
    const pageSize = Math.min(pagination.pageSize || 25, 100); // Max 100 items per page

    try {
      // Query audit logs
      const result = await strapi.documents('plugin::audit-log.audit-log').findMany({
        filters: queryFilters,
        populate: {
          user: {
            fields: ['id', 'firstname', 'lastname', 'email', 'username'],
          },
        },
        sort: sort,
        page: page,
        pageSize: pageSize,
      });

      return result;
    } catch (error) {
      strapi.log.error('[Audit Log] Failed to find audit logs:', error);
      throw error;
    }
  },

  /**
   * Find a single audit log entry by ID
   */
  async findOne(id: string | number) {
    try {
      const auditLog = await strapi.documents('plugin::audit-log.audit-log').findOne({
        documentId: String(id),
        populate: {
          user: {
            fields: ['id', 'firstname', 'lastname', 'email', 'username'],
          },
        },
      });

      return auditLog;
    } catch (error) {
      strapi.log.error('[Audit Log] Failed to find audit log:', error);
      throw error;
    }
  },

  /**
   * Calculate the difference between old and new data for update operations
   */
  calculateDiff(oldData: any, newData: any): any {
    if (!oldData || !newData) {
      return newData;
    }

    const diff: any = {};

    // Compare all keys in newData
    for (const key in newData) {
      // Skip system fields and functions
      if (
        key === 'id' ||
        key === 'createdAt' ||
        key === 'updatedAt' ||
        key === 'publishedAt' ||
        typeof newData[key] === 'function'
      ) {
        continue;
      }

      // Check if value changed
      if (JSON.stringify(oldData[key]) !== JSON.stringify(newData[key])) {
        diff[key] = {
          from: oldData[key],
          to: newData[key],
        };
      }
    }

    return Object.keys(diff).length > 0 ? diff : null;
  },

  /**
   * Extract user context from request context
   */
  getUserContext(ctx: any) {
    return {
      userId: ctx?.state?.user?.id || null,
      ipAddress: ctx?.request?.ip || ctx?.req?.ip || null,
      userAgent: ctx?.request?.headers?.['user-agent'] || ctx?.req?.headers?.['user-agent'] || null,
    };
  },

  /**
   * Get statistics about audit logs
   */
  async getStatistics(params: { startDate?: string; endDate?: string } = {}) {
    try {
      const filters: any = {};

      // Date range filtering
      if (params.startDate || params.endDate) {
        filters.createdAt = {};
        if (params.startDate) {
          filters.createdAt.$gte = params.startDate;
        }
        if (params.endDate) {
          filters.createdAt.$lte = params.endDate;
        }
      }

      // Get all logs for statistics (we'll process them in memory)
      const logs = await strapi.documents('plugin::audit-log.audit-log').findMany({
        filters,
        fields: ['action', 'contentType', 'createdAt'],
      });

      // Calculate statistics
      const stats = {
        total: logs.length,
        byAction: {
          create: 0,
          update: 0,
          delete: 0,
        },
        byContentType: {} as Record<string, number>,
      };

      logs.forEach((log: any) => {
        // Count by action
        if (log.action) {
          stats.byAction[log.action as keyof typeof stats.byAction]++;
        }

        // Count by content type
        if (log.contentType) {
          stats.byContentType[log.contentType] =
            (stats.byContentType[log.contentType] || 0) + 1;
        }
      });

      return stats;
    } catch (error) {
      strapi.log.error('[Audit Log] Failed to get statistics:', error);
      throw error;
    }
  },

  /**
   * Get list of content types that have audit logs
   */
  async getContentTypes() {
    try {
      const logs = await strapi.documents('plugin::audit-log.audit-log').findMany({
        fields: ['contentType'],
      });

      // Extract unique content types
      const contentTypes = [...new Set(logs.map((log: any) => log.contentType))].filter(Boolean);

      return contentTypes;
    } catch (error) {
      strapi.log.error('[Audit Log] Failed to get content types:', error);
      throw error;
    }
  },
});

export default auditLogService;
