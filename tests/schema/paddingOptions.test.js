const fs = require("fs");
const path = require("path");

const COMPONENTS_DIR = path.join(__dirname, "../../src/components");

const componentSchemas = fs
  .readdirSync(COMPONENTS_DIR, { recursive: true })
  .filter((fileName) => fileName.endsWith(".json"))
  .map((fileName) => ({
    fileName,
    schema: JSON.parse(
      fs.readFileSync(path.join(COMPONENTS_DIR, fileName), "utf8"),
    ),
  }));

// Only the "auto" scale. The meta components use their own "px" scale.
const autoPaddingFields = componentSchemas.flatMap(({ fileName, schema }) =>
  ["paddingTop", "paddingBottom"]
    .filter((field) => schema.attributes[field]?.enum?.includes("auto"))
    .map((field) => [fileName, field, schema.attributes[field].enum]),
);

describe("padding options", () => {
  it("finds padding fields", () => {
    expect(autoPaddingFields.length).toBeGreaterThan(0);
  });

  it.each(autoPaddingFields)(
    "%s %s only offers auto and 0",
    (_fileName, _field, options) => {
      expect(options).toEqual(["auto", "0"]);
    },
  );
});

describe("table padding", () => {
  it("lets editors set the table padding to auto or 0", () => {
    const { attributes } = require("../../src/components/page/table.json");

    ["paddingTop", "paddingBottom"].forEach((field) =>
      expect(attributes[field]).toEqual({
        type: "enumeration",
        enum: ["auto", "0"],
        default: "auto",
        required: false,
      }),
    );
  });
});
