"use strict";

const FLOW_PAGE = "api::flow-page.flow-page";

const LIST = ["domain", "pageTitle", "pageType", "stepId"];

// Set by the document middleware from the flow, with a help text for editors
const READ_ONLY = {
  domain: "Set automatically from the flow.",
  themengebiet: "Set automatically from the domain.",
};

// In the order the app renders the page, as far as Strapi's boxes allow. Each dynamic zone
// starts a new box, and after two zones in a row every following row is a box of its own.
// A box with only hidden fields shows up empty, so the only row after the zones is the
// button labels (backButtonLabel shows on every page type). The result fields that the app
// renders below the buttons (nextLink, documents, nextSteps) sit in the top box instead.
const EDIT = [
  [
    { name: "pageType", size: 6 },
    { name: "flow_id", size: 6 },
  ],
  [
    { name: "stepId", size: 6 },
    { name: "pageTitle", size: 6 },
  ],
  [
    { name: "domain", size: 6 },
    { name: "themengebiet", size: 6 },
  ],
  [{ name: "resultType", size: 6 }],
  [
    { name: "preHeading", size: 6 },
    { name: "heading", size: 6 },
  ],
  [{ name: "resultHeading", size: 12 }],
  [{ name: "hintText", size: 12 }],
  [{ name: "hintButton", size: 12 }],
  [{ name: "nextLink", size: 12 }],
  [
    { name: "documents", size: 6 },
    { name: "nextSteps", size: 6 },
  ],
  [{ name: "pre_form", size: 12 }],
  [{ name: "form", size: 12 }],
  [
    { name: "backButtonLabel", size: 6 },
    { name: "nextButtonLabel", size: 6 },
  ],
  [{ name: "post_form", size: 12 }],
  [{ name: "freeZone", size: 12 }],
];

const LABELS = {
  pageType: "Page type",
  flow_id: "Flow",
  stepId: "Step ID",
  pageTitle: "Page title",
  domain: "Domain",
  themengebiet: "Themengebiet",
  resultType: "Result type",
  preHeading: "Pre-heading",
  heading: "Heading",
  resultHeading: "Heading",
  hintText: "Hint text",
  nextLink: "Next link",
  hintButton: "Hint button",
  nextButtonLabel: "Next button label",
  backButtonLabel: "Back button label",
  documents: "Documents",
  nextSteps: "Next steps",
  pre_form: "Content before the form",
  form: "Form fields",
  post_form: "Content after the form",
  freeZone: "Content below the result",
};

const RELATION_MAIN_FIELDS = {
  flow_id: "flowId",
  documents: "elementId",
  nextSteps: "elementId",
};

const withLabel = (name, meta) =>
  LABELS[name] ? { ...meta, label: LABELS[name] } : meta;

// Strapi keeps the view configuration in the database, so it is set on every start
const configureFlowPageViews = async (strapi) => {
  const contentTypes = strapi
    .plugin("content-manager")
    .service("content-types");
  const { uid, ...configuration } = await contentTypes.findConfiguration({
    uid: FLOW_PAGE,
  });

  const metadatas = Object.fromEntries(
    Object.entries(configuration.metadatas).map(([name, { list, edit }]) => [
      name,
      {
        list: withLabel(name, list),
        edit: {
          ...withLabel(name, edit),
          ...(RELATION_MAIN_FIELDS[name] && {
            mainField: RELATION_MAIN_FIELDS[name],
          }),
          ...(READ_ONLY[name] && {
            editable: false,
            description: READ_ONLY[name],
          }),
        },
      },
    ]),
  );

  await contentTypes.updateConfiguration(
    { uid },
    {
      ...configuration,
      settings: {
        ...configuration.settings,
        mainField: "pageTitle",
        defaultSortBy: "domain",
        defaultSortOrder: "ASC",
      },
      metadatas,
      layouts: { ...configuration.layouts, list: LIST, edit: EDIT },
    },
  );
};

module.exports = { configureFlowPageViews };
