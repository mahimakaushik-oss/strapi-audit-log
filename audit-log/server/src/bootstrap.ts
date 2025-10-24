import type { Core } from '@strapi/strapi';
import auditSubscriber from './subscribers/audit-subscriber';

/**
 * Bootstrap the audit log plugin
 * Initialize the audit subscriber to listen to lifecycle events
 */
export default ({ strapi }: { strapi: Core.Strapi }) => {
  // Initialize the audit subscriber
  const subscriber = auditSubscriber({ strapi });
  subscriber.initialize();

  strapi.log.info('[Audit Log] Plugin bootstrapped successfully');
};
