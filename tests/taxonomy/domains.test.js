const { DOMAINS, domainOfFlowId } = require("../../src/taxonomy/domains");

// Copy of flowIds in the app repo (app/domains/flowIds.ts)
const APP_FLOW_IDS = {
  "/beratungshilfe/antrag": "Beratungshilfe",
  "/beratungshilfe/vorabcheck": "Beratungshilfe",
  "/geld-einklagen/formular": "Geld einklagen",
  "/geld-einklagen/anwaltschaft": "Geld einklagen",
  "/fluggastrechte/vorabcheck": "Fluggastrechte",
  "/fluggastrechte/formular": "Fluggastrechte",
  "/prozesskostenhilfe/formular": "Prozesskostenhilfe",
  "/kontopfaendung/wegweiser": "Kontopfändung",
  "/kontopfaendung/pkonto/antrag": "Kontopfändung",
  "/erbschein/erbfolge": "Nachlass",
  "/erbschein/wegweiser": "Nachlass",
  "/erbschein/nachlassgericht": "Nachlass",
  "/erbschein/anfrage": "Nachlass",
  "/erbausschlagung/anfrage": "Nachlass",
  "/erbausschlagung/gericht-finden": "Nachlass",
  "/grundbuchauszug/antrag": "Grundbuchauszug",
};

describe("domainOfFlowId", () => {
  it.each(Object.entries(APP_FLOW_IDS))("maps %s to %s", (flowId, domain) => {
    expect(domainOfFlowId(flowId)).toBe(domain);
  });

  it("returns null for unknown or missing flows", () => {
    expect(domainOfFlowId("/unknown/flow")).toBeNull();
    expect(domainOfFlowId(undefined)).toBeNull();
  });

  it("only returns listed domains", () => {
    Object.values(APP_FLOW_IDS).forEach((domain) =>
      expect(DOMAINS).toContain(domain),
    );
  });
});
