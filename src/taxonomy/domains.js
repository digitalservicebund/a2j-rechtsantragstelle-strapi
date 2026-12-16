"use strict";

// Service (domain) of a flow, keyed by the first segment of its flowId
const DOMAIN_BY_SERVICE = {
  beratungshilfe: "Beratungshilfe",
  prozesskostenhilfe: "Prozesskostenhilfe",
  fluggastrechte: "Fluggastrechte",
  "geld-einklagen": "Geld einklagen",
  kontopfaendung: "Kontopfändung",
  erbschein: "Nachlass",
  erbausschlagung: "Nachlass",
  grundbuchauszug: "Grundbuchauszug",
};

// Same list and order as the domain enum in the flow-page schema
const DOMAINS = [...new Set(Object.values(DOMAIN_BY_SERVICE))];

// Portal pages can also belong to no service
const GENERAL = "General";
const PORTAL_PAGE_DOMAINS = [...DOMAINS, GENERAL];

const domainOfFlowId = (flowId) =>
  DOMAIN_BY_SERVICE[flowId?.split("/")[1]] ?? null;

module.exports = { DOMAINS, GENERAL, PORTAL_PAGE_DOMAINS, domainOfFlowId };
