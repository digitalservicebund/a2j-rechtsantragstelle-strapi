"use strict";

const { errors } = require("@strapi/utils");
const { domainOfFlowId } = require("../taxonomy/domains");
const { themengebietOfDomain } = require("../taxonomy/themengebiete");

const FLOW_PAGE = "api::flow-page.flow-page";
const WRITE_ACTIONS = ["create", "update", "publish", "clone"];

const documentIdOf = (result) =>
  result?.documentId ?? result?.entries?.[0]?.documentId;

// Every locale and status of one document, with its flow
const findRows = (strapi, documentId) =>
  strapi.db
    .query(FLOW_PAGE)
    .findMany({ where: { documentId }, populate: { flow_id: true } });

// One query at a time: they share the transaction's connection
const assertUniqueStep = async (strapi, rows) => {
  for (const row of rows.filter(({ flow_id, stepId }) => flow_id && stepId)) {
    const taken = await strapi.db.query(FLOW_PAGE).count({
      where: {
        documentId: { $ne: row.documentId },
        stepId: row.stepId,
        locale: row.locale,
        flow_id: { id: row.flow_id.id },
      },
    });
    if (taken > 0) {
      throw new errors.ValidationError(
        `${row.flow_id.flowId} already has a page ${row.stepId}`,
      );
    }
  }
};

const syncDomain = async (strapi, rows) => {
  for (const row of rows) {
    const domain = domainOfFlowId(row.flow_id?.flowId);
    const themengebiet = themengebietOfDomain(domain);
    if (row.domain !== domain || row.themengebiet !== themengebiet) {
      await strapi.db
        .query(FLOW_PAGE)
        .update({ where: { id: row.id }, data: { domain, themengebiet } });
    }
  }
};

// Domain and themengebiet follow the flow, and a flow can have each stepId only once per locale.
// The check runs after the write, in one transaction, so a duplicate rolls the write back.
const registerFlowPageMiddleware = (strapi) => {
  strapi.documents.use(async (context, next) => {
    if (context.uid !== FLOW_PAGE || !WRITE_ACTIONS.includes(context.action)) {
      return next();
    }
    delete context.params?.data?.domain;
    delete context.params?.data?.themengebiet;

    return strapi.db.transaction(async () => {
      const result = await next();
      const documentId = documentIdOf(result);
      if (documentId) {
        const rows = await findRows(strapi, documentId);
        await assertUniqueStep(strapi, rows);
        await syncDomain(strapi, rows);
      }
      return result;
    });
  });
};

module.exports = { registerFlowPageMiddleware };
