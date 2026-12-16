import { Database } from "@strapi/icons";

export default {
  config: { locales: [] },
  register(app) {
    // Only admins who can manage roles see the link. The endpoint itself allows super admins only.
    app.addMenuLink({
      to: "flow-page-migration",
      icon: Database,
      intlLabel: {
        id: "flow-page-migration.menu",
        defaultMessage: "Form Pages migration",
      },
      permissions: [{ action: "admin::roles.update", subject: null }],
      Component: async () =>
        (await import("./flowPageMigration/MigrationPage")).default,
    });
  },
  bootstrap() {},
};
