"use strict";

const { themengebietOfDomain } = require("../taxonomy/themengebiete");

const PORTAL_PAGE = "api::page.page";
const WRITE_ACTIONS = ["create", "update", "clone"];

// Pages of a service get its Themengebiet. Editors only choose one for pages without a service.
const registerPortalPageMiddleware = (strapi) => {
  strapi.documents.use(async (context, next) => {
    const data = context.params?.data;
    if (context.uid === PORTAL_PAGE && WRITE_ACTIONS.includes(context.action)) {
      const themengebiet = themengebietOfDomain(data?.domain);
      if (themengebiet) data.themengebiet = themengebiet;
    }
    return next();
  });
};

module.exports = { registerPortalPageMiddleware };
