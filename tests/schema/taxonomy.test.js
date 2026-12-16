const fs = require("fs");
const path = require("path");
const { DOMAINS, PORTAL_PAGE_DOMAINS } = require("../../src/taxonomy/domains");
const { THEMENGEBIETE } = require("../../src/taxonomy/themengebiete");

const enumOf = (name, field) =>
  JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        `../../src/api/${name}/content-types/${name}/schema.json`,
      ),
      "utf8",
    ),
  ).attributes[field].enum;

// The enums are copies of src/taxonomy, so a change in one place alone fails here
describe("taxonomy enums", () => {
  it.each([
    ["flow-page", "domain", DOMAINS],
    ["flow-page", "themengebiet", THEMENGEBIETE],
    ["page", "domain", PORTAL_PAGE_DOMAINS],
    ["page", "themengebiet", THEMENGEBIETE],
  ])("%s.%s offers the values from src/taxonomy", (name, field, values) => {
    expect(enumOf(name, field)).toEqual(values);
  });
});
