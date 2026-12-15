const fs = require("fs");
const path = require("path");
const { DOMAINS } = require("../../src/taxonomy/domains");

const readSchema = (name) =>
  JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        `../../src/api/${name}/content-types/${name}/schema.json`,
      ),
      "utf8",
    ),
  );

const flowPage = readSchema("flow-page").attributes;
const formFlowPage = readSchema("form-flow-page").attributes;
const vorabCheckPage = readSchema("vorab-check-page").attributes;
const resultPage = readSchema("result-page").attributes;

describe("flow page schema", () => {
  it("offers the domains from src/taxonomy/domains.js", () => {
    expect(flowPage.domain.enum).toEqual(DOMAINS);
  });

  // Until the old collections are removed, both must offer the same components
  it.each([
    ["form_pre_form", formFlowPage.pre_form],
    ["vorab_pre_form", vorabCheckPage.pre_form],
    ["form", formFlowPage.form],
    ["post_form", formFlowPage.post_form],
    ["freeZone", resultPage.freeZone],
  ])("%s offers the same components as the old page type", (zone, oldZone) => {
    expect(flowPage[zone].components).toEqual(oldZone.components);
  });

  it("offers every pre-check form component", () => {
    expect(flowPage.form.components).toEqual(
      expect.arrayContaining(vorabCheckPage.form.components),
    );
  });

  it("shows the back button label for every page kind", () => {
    expect(flowPage.backButtonLabel.conditions).toBeUndefined();
  });

  it("puts every plain field before the first dynamic zone", () => {
    const types = Object.values(flowPage).map(({ type }) => type);
    const firstZone = types.indexOf("dynamiczone");
    expect(types.slice(firstZone).every((type) => type === "dynamiczone")).toBe(
      true,
    );
  });
});
