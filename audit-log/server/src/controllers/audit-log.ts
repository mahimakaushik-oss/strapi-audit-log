import type { Core } from '@strapi/strapi';

const auditLogController = ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * GET /audit-logs
   * Find audit logs with filtering, pagination, and sorting
   */
  async find(ctx: any) {
    try {
      // Extract query parameters
      const {
        filters = {},
        pagination = {},
        sort,
      } = ctx.query;

      // Validate and sanitize filters
      const sanitizedFilters: any = {};

      if (filters.contentType) {
        sanitizedFilters.contentType = String(filters.contentType);
      }

      if (filters.userId) {
        sanitizedFilters.userId = Number(filters.userId);
      }

      if (filters.action && ['create', 'update', 'delete'].includes(filters.action)) {
        sanitizedFilters.action = filters.action;
      }

      if (filters.startDate) {
        sanitizedFilters.startDate = filters.startDate;
      }

      if (filters.endDate) {
        sanitizedFilters.endDate = filters.endDate;
      }

      // Validate pagination
      const sanitizedPagination: any = {};

      if (pagination.page) {
        sanitizedPagination.page = Math.max(1, Number(pagination.page));
      }

      if (pagination.pageSize) {
        sanitizedPagination.pageSize = Math.min(100, Math.max(1, Number(pagination.pageSize)));
      }

      // Get audit logs
      const auditLogService = strapi.plugin('audit-log').service('audit-log');
      const result = await auditLogService.findLogs({
        filters: sanitizedFilters,
        pagination: sanitizedPagination,
        sort: sort,
      });

      // Return response
      ctx.body = {
        data: result,
        meta: {
          pagination: {
            page: sanitizedPagination.page || 1,
            pageSize: sanitizedPagination.pageSize || 25,
          },
        },
      };
    } catch (error: any) {
      strapi.log.error('[Audit Log Controller] Error in find:', error);
      ctx.throw(500, `Failed to fetch audit logs: ${error.message}`);
    }
  },

  /**
   * GET /audit-logs/:id
   * Get a single audit log entry
   */
  async findOne(ctx: any) {
    try {
      const { id } = ctx.params;

      if (!id) {
        ctx.throw(400, 'Missing audit log ID');
      }

      const auditLogService = strapi.plugin('audit-log').service('audit-log');
      const auditLog = await auditLogService.findOne(id);

      if (!auditLog) {
        ctx.throw(404, 'Audit log entry not found');
      }

      ctx.body = {
        data: auditLog,
      };
    } catch (error: any) {
      if (error.status === 404) {
        throw error;
      }
      strapi.log.error('[Audit Log Controller] Error in findOne:', error);
      ctx.throw(500, `Failed to fetch audit log: ${error.message}`);
    }
  },

  /**
   * GET /audit-logs/statistics
   * Get statistics about audit logs
   */
  async statistics(ctx: any) {
    try {
      const { startDate, endDate } = ctx.query;

      const auditLogService = strapi.plugin('audit-log').service('audit-log');
      const stats = await auditLogService.getStatistics({
        startDate,
        endDate,
      });

      ctx.body = {
        data: stats,
      };
    } catch (error: any) {
      strapi.log.error('[Audit Log Controller] Error in statistics:', error);
      ctx.throw(500, `Failed to fetch statistics: ${error.message}`);
    }
  },

  /**
   * GET /audit-logs/content-types
   * Get list of content types that have audit logs
   */
  async contentTypes(ctx: any) {
    try {
      const auditLogService = strapi.plugin('audit-log').service('audit-log');
      const contentTypes = await auditLogService.getContentTypes();

      ctx.body = {
        data: contentTypes,
      };
    } catch (error: any) {
      strapi.log.error('[Audit Log Controller] Error in contentTypes:', error);
      ctx.throw(500, `Failed to fetch content types: ${error.message}`);
    }
  },
});

export default auditLogController;
