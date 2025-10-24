export default {
  default: {
    enabled: true,
    excludeContentTypes: [] as string[],
  },
  validator(config: any) {
    if (typeof config.enabled !== 'boolean') {
      throw new Error('audit-log.config.enabled must be a boolean');
    }

    if (!Array.isArray(config.excludeContentTypes)) {
      throw new Error('audit-log.config.excludeContentTypes must be an array');
    }

    if (config.excludeContentTypes.some((ct: any) => typeof ct !== 'string')) {
      throw new Error('All entries in audit-log.config.excludeContentTypes must be strings');
    }
  },
};
