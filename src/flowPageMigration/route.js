"use strict";

const { runFlowPageMigration, FlowPagesChangedError } = require("./migrate");

const isSuperAdmin = (user) =>
  user?.roles?.some(({ code }) => code === "strapi-super-admin") ?? false;

// POST /flow-page-migration/run[?precheck=true], for super admins only
const registerFlowPageMigrationRoute = (strapi) => {
  strapi.server.routes({
    type: "admin",
    routes: [
      {
        method: "POST",
        path: "/flow-page-migration/run",
        handler: async (ctx) => {
          if (!isSuperAdmin(ctx.state.user)) {
            return ctx.forbidden("Only super admins can run the migration");
          }
          try {
            ctx.body = await runFlowPageMigration(strapi, {
              precheck: ctx.query.precheck === "true",
            });
          } catch (error) {
            if (!(error instanceof FlowPagesChangedError)) throw error;
            ctx.throw(409, error.message);
          }
        },
        config: { policies: ["admin::isAuthenticatedAdmin"] },
      },
    ],
  });
};

module.exports = { registerFlowPageMigrationRoute };
