export default {
  register(app: any) {
    // Register plugin
    app.registerPlugin({
      id: 'audit-log',
      name: 'audit-log',
    });
  },
  bootstrap() {
    // Plugin bootstrap
  },
};
