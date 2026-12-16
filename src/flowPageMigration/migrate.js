"use strict";

const { buildPopulate, toWriteData } = require("./schemaData");

const FLOW_PAGE = "api::flow-page.flow-page";
const FLOW_ID = "api::flow-id.flow-id";
const STORE = { type: "core", name: "flow-page-migration" };

// Thrown when Migrate would delete edits made in Form Pages after the last run
class FlowPagesChangedError extends Error {}

// Old page types and how their fields are named in Form Pages
const SOURCES = [
  {
    kind: "form",
    uid: "api::form-flow-page.form-flow-page",
    fields: {
      pageTitle: "pageTitle",
      stepId: "stepId",
      preHeading: "preHeading",
      heading: "heading",
      pre_form: "pre_form",
      form: "form",
      post_form: "post_form",
      nextButtonLabel: "nextButtonLabel",
      backButtonLabel: "backButtonLabel",
    },
  },
  {
    kind: "vorabcheck",
    uid: "api::vorab-check-page.vorab-check-page",
    fields: {
      pageTitle: "pageTitle",
      stepId: "stepId",
      pre_form: "pre_form",
      form: "form",
      nextButtonLabel: "nextButtonLabel",
    },
  },
  {
    kind: "result",
    uid: "api::result-page.result-page",
    fields: {
      pageTitle: "pageTitle",
      stepId: "stepId",
      pageType: "resultType",
      heading: "resultHeading",
      hintText: "hintText",
      hintButton: "hintButton",
      freeZone: "freeZone",
      documents: "documents",
      nextSteps: "nextSteps",
      nextLink: "nextLink",
      backButtonLabel: "backButtonLabel",
    },
  },
];

const toPageData = (strapi, source, entry, emptyRequired) => {
  const data = toWriteData(
    strapi,
    strapi.contentType(source.uid).attributes,
    entry,
    emptyRequired,
  );
  return Object.fromEntries(
    Object.entries(source.fields)
      .filter(([sourceName]) => sourceName in data)
      .map(([sourceName, targetName]) => [targetName, data[sourceName]]),
  );
};

const flowIdsOf = (entry) =>
  (entry.flow_ids ?? []).map(({ flowId }) => flowId).sort();

// A title that starts with the old flow path gets the path of the copy's flow
const titleForFlow = (title, flows, flowId) => {
  const oldFlow = flows.find(
    (flow) => title === flow || title?.startsWith(`${flow}/`),
  );
  return oldFlow ? `${flowId}${title.slice(oldFlow.length)}` : title;
};

// Deletes every Form Page, so the migration can run again
const clearFlowPages = async (strapi) => {
  const rows = await strapi.db
    .query(FLOW_PAGE)
    .findMany({ select: ["documentId"] });
  const documentIds = [...new Set(rows.map(({ documentId }) => documentId))];
  for (const documentId of documentIds) {
    await strapi.documents(FLOW_PAGE).delete({ documentId, locale: "*" });
  }
  return documentIds.length;
};

// Form Pages changed after the last run. Before the first run there is nothing to protect.
const countChangedSinceLastRun = async (strapi, lastRun) => {
  if (!lastRun) return 0;
  const rows = await strapi.db.query(FLOW_PAGE).findMany({
    select: ["documentId"],
    where: { updatedAt: { $gt: lastRun } },
  });
  return new Set(rows.map(({ documentId }) => documentId)).size;
};

// Strapi validation errors name each invalid field in their details
const messageOf = (error) => {
  const fields = (error.details?.errors ?? []).map(
    ({ path, message }) => `${path.join(".")}: ${message}`,
  );
  return fields.length > 0 ? fields.join("; ") : error.message;
};

const fixFor = (error, duplicates) => {
  const isDuplicate = duplicates.some(
    ({ flowId, stepId, locale }) =>
      flowId === error.flowId &&
      stepId === error.stepId &&
      locale === error.locale,
  );
  if (isDuplicate) {
    return "Another old page has this step in the same flow. See Duplicate flow and step, keep one page and delete the others.";
  }
  if (error.validation) {
    return "Fill in or correct the fields from the message in the old page, then run Migrate again.";
  }
  return "Open the old page and check it. If nothing looks wrong, ask a developer.";
};

// Copies FormFlowPage, VorabCheckPage and ResultPage into Form Pages. A page shared by several
// flows becomes one copy per flow. Published pages stay published, drafts stay drafts.
const runFlowPageMigration = async (strapi, { precheck = false } = {}) => {
  const startedAt = Date.now();
  const report = {
    precheck,
    sources: [],
    shared: [],
    duplicates: [],
    emptyRequired: [],
    deleted: 0,
    created: 0,
    published: 0,
    modified: 0,
    errors: [],
  };

  const locales = (await strapi.plugin("i18n").service("locales").find()).map(
    ({ code }) => code,
  );
  const flowDocumentIds = Object.fromEntries(
    (
      await strapi.db
        .query(FLOW_ID)
        .findMany({ select: ["flowId", "documentId"] })
    ).map(({ flowId, documentId }) => [flowId, documentId]),
  );
  // Old pages per flow, step and locale, to find steps that exist more than once
  const pagesByStep = new Map();
  // Copy per source document and flow, so further locales join the same document
  const copyIds = new Map();

  const store = strapi.store(STORE);
  const lastRun = await store.get({ key: "lastRun" });
  const lastStart = await store.get({ key: "startedAt" });
  // A stopped run leaves Form Pages half filled, so Migrate may replace them
  report.previousRunUnfinished = Boolean(
    lastStart && (!lastRun || lastStart > lastRun),
  );
  report.changedSinceLastRun = await countChangedSinceLastRun(strapi, lastRun);
  if (
    !precheck &&
    !report.previousRunUnfinished &&
    report.changedSinceLastRun > 0
  ) {
    const count = report.changedSinceLastRun;
    throw new FlowPagesChangedError(
      `${count} Form ${count === 1 ? "Page was" : "Pages were"} changed after the last migration. ` +
        "Migrate would delete these changes, so it did not run.",
    );
  }

  if (!precheck) {
    await store.set({ key: "startedAt", value: new Date().toISOString() });
    report.deleted = await clearFlowPages(strapi);
  }

  for (const source of SOURCES) {
    const populate = buildPopulate(
      strapi,
      strapi.contentType(source.uid).attributes,
    );

    for (const locale of locales) {
      const findAll = (status) =>
        strapi.documents(source.uid).findMany({ locale, status, populate });
      const drafts = await findAll("draft");
      const publishedById = new Map(
        (await findAll("published")).map((entry) => [entry.documentId, entry]),
      );
      report.sources.push({
        kind: source.kind,
        locale,
        drafts: drafts.length,
        published: publishedById.size,
      });

      for (const draft of drafts) {
        const live = publishedById.get(draft.documentId);
        const flows = flowIdsOf(draft);
        const page = {
          kind: source.kind,
          locale,
          stepId: draft.stepId,
          documentId: draft.documentId,
        };
        if (flows.length > 1) report.shared.push({ ...page, flows });

        const emptyRequired = [];
        const draftData = toPageData(strapi, source, draft, emptyRequired);
        const liveData = live && toPageData(strapi, source, live, []);
        report.emptyRequired.push(
          ...emptyRequired.map((empty) => ({ ...page, ...empty })),
        );

        for (const flowId of flows) {
          const stepKey = `${flowId}|${draft.stepId}|${locale}`;
          const step = pagesByStep.get(stepKey) ?? {
            flowId,
            stepId: draft.stepId,
            locale,
            pages: [],
          };
          step.pages.push({ kind: source.kind, documentId: draft.documentId });
          pagesByStep.set(stepKey, step);
          if (precheck) continue;

          const base = {
            pageType: source.kind,
            flow_id: flowDocumentIds[flowId],
            ...(source.kind !== "result" && { resultType: null }),
          };
          const forFlow = (data) => ({
            ...base,
            ...data,
            pageTitle: titleForFlow(data.pageTitle, flows, flowId),
          });
          const copyKey = `${draft.documentId}|${flowId}`;

          try {
            const existingId = copyIds.get(copyKey);
            const data = forFlow(liveData ?? draftData);
            const { documentId } = existingId
              ? await strapi
                  .documents(FLOW_PAGE)
                  .update({ documentId: existingId, locale, data })
              : await strapi.documents(FLOW_PAGE).create({ locale, data });
            copyIds.set(copyKey, documentId);
            report.created += 1;

            if (live) {
              await strapi.documents(FLOW_PAGE).publish({ documentId, locale });
              report.published += 1;
              // Same rule as the content manager: only a later draft counts as modified
              if (new Date(draft.updatedAt) > new Date(live.updatedAt)) {
                await strapi
                  .documents(FLOW_PAGE)
                  .update({ documentId, locale, data: forFlow(draftData) });
                report.modified += 1;
              }
            }
          } catch (error) {
            report.errors.push({
              ...page,
              flowId,
              message: messageOf(error),
              validation: error.name === "ValidationError",
            });
          }
        }
      }
    }
  }

  report.duplicates = [...pagesByStep.values()].filter(
    ({ pages }) => pages.length > 1,
  );
  report.errors = report.errors.map(({ validation, ...error }) => ({
    ...error,
    fix: fixFor({ ...error, validation }, report.duplicates),
  }));
  if (!precheck) {
    await store.set({ key: "lastRun", value: new Date().toISOString() });
  }
  report.durationMs = Date.now() - startedAt;
  return report;
};

module.exports = { runFlowPageMigration, FlowPagesChangedError };
