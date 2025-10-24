export default [
  {
    method: 'GET',
    path: '/audit-logs',
    handler: 'audit-log.find',
    config: {
      policies: [
        {
          name: 'admin::hasPermissions',
          config: { actions: ['plugin::audit-log.read'] },
        },
      ],
    },
  },
  {
    method: 'GET',
    path: '/audit-logs/statistics',
    handler: 'audit-log.statistics',
    config: {
      policies: [
        {
          name: 'admin::hasPermissions',
          config: { actions: ['plugin::audit-log.read'] },
        },
      ],
    },
  },
  {
    method: 'GET',
    path: '/audit-logs/content-types',
    handler: 'audit-log.contentTypes',
    config: {
      policies: [
        {
          name: 'admin::hasPermissions',
          config: { actions: ['plugin::audit-log.read'] },
        },
      ],
    },
  },
  {
    method: 'GET',
    path: '/audit-logs/:id',
    handler: 'audit-log.findOne',
    config: {
      policies: [
        {
          name: 'admin::hasPermissions',
          config: { actions: ['plugin::audit-log.read'] },
        },
      ],
    },
  },
];
