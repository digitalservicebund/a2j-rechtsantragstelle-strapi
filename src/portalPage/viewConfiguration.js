"use strict";

const PORTAL_PAGE = "api::page.page";
const TOP_FIELDS = ["domain", "themengebiet"];
const DOMAIN_DESCRIPTION =
  "Pages of a service get its Themengebiet automatically. Choose General to pick one.";

// Strapi adds new fields at the end of a stored layout, so move these two to the top.
// The rest of the layout stays as the editors configured it.
const configurePortalPageViews = async (strapi) => {
  const contentTypes = strapi
    .plugin("content-manager")
    .service("content-types");
  const { uid, ...configuration } = await contentTypes.findConfiguration({
    uid: PORTAL_PAGE,
  });

  const otherRows = configuration.layouts.edit
    .map((row) => row.filter(({ name }) => !TOP_FIELDS.includes(name)))
    .filter((row) => row.length > 0);
  const topRow = TOP_FIELDS.map((name) => ({ name, size: 6 }));
  const { domain } = configuration.metadatas;

  await contentTypes.updateConfiguration(
    { uid },
    {
      ...configuration,
      metadatas: {
        ...configuration.metadatas,
        domain: {
          ...domain,
          edit: { ...domain.edit, description: DOMAIN_DESCRIPTION },
        },
      },
      layouts: { ...configuration.layouts, edit: [topRow, ...otherRows] },
    },
  );
};

module.exports = { configurePortalPageViews };
