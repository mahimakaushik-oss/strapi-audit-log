import type { Core } from '@strapi/strapi';

/**
 * Register plugin permissions and actions
 */
export default ({ strapi }: { strapi: Core.Strapi }) => {
  // Register permissions
  const actions = [
    {
      section: 'plugins',
      displayName: 'Read',
      uid: 'read',
      pluginName: 'audit-log',
    },
  ];

  strapi.admin.services.permission.actionProvider.registerMany(actions);

  strapi.log.info('[Audit Log] Plugin permissions registered');
};
