"use strict";

const { registerFlowPageMiddleware } = require("./flowPage/documentMiddleware");
const { configureFlowPageViews } = require("./flowPage/viewConfiguration");
const {
  registerPortalPageMiddleware,
} = require("./portalPage/documentMiddleware");
const { configurePortalPageViews } = require("./portalPage/viewConfiguration");
const { registerFlowPageMigrationRoute } = require("./flowPageMigration/route");

module.exports = {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register({ strapi }) {
    registerFlowPageMiddleware(strapi);
    registerPortalPageMiddleware(strapi);
    registerFlowPageMigrationRoute(strapi);
  },

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }) {
    const roles = await strapi.service("plugin::users-permissions.role").find();
    const _authenticated = await strapi
      .service("plugin::users-permissions.role")
      .findOne(roles.filter((role) => role.type === "authenticated")[0].id);

    // Iterate over all api content-types
    Object.keys(_authenticated.permissions)
      .filter((permission) => permission.startsWith("api"))
      .forEach((permission) => {
        const controller = Object.keys(
          _authenticated.permissions[permission].controllers,
        )[0];

        // Enable find
        _authenticated.permissions[permission].controllers[
          controller
        ].find.enabled = true;

        // Enable findOne if exists
        if (
          _authenticated.permissions[permission].controllers[controller].findOne
        )
          _authenticated.permissions[permission].controllers[
            controller
          ].findOne.enabled = true;
      });

    await strapi
      .service("plugin::users-permissions.role")
      .updateRole(_authenticated.id, _authenticated);

    await configureFlowPageViews(strapi);
    await configurePortalPageViews(strapi);
  },
};
