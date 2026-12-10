const knexFactory = require("knex");
const {
  up,
  removeSpacingLineBreaks,
  removeSpacingLineBreaksInTables,
} = require("../../database/migrations/2026.12.07T01.00.00.remove-spacing-line-breaks");

describe("removeSpacingLineBreaks", () => {
  it("removes line breaks at the start and end of a text", () => {
    expect(removeSpacingLineBreaks("<br>\nFirst line.<br>")).toBe(
      "First line.",
    );
  });

  it("turns consecutive line breaks into a paragraph break", () => {
    expect(removeSpacingLineBreaks("First.\n<br>\n<br>\nSecond.")).toBe(
      "First.\n\nSecond.",
    );
    expect(removeSpacingLineBreaks("First.<br><br>Second.")).toBe(
      "First.\n\nSecond.",
    );
  });

  it("turns a line break next to a blank line into a paragraph break", () => {
    expect(removeSpacingLineBreaks("First.<br>\n\nSecond.")).toBe(
      "First.\n\nSecond.",
    );
    expect(removeSpacingLineBreaks("First.  \n<br>\n\nSecond.")).toBe(
      "First.\n\nSecond.",
    );
  });

  it("turns a line break alone on its line into a paragraph break", () => {
    expect(removeSpacingLineBreaks("First.\n<br>\nSecond.")).toBe(
      "First.\n\nSecond.",
    );
  });

  it("keeps a single line break between two lines", () => {
    const text = "**Label:** <br>\nValue on the next line.";
    expect(removeSpacingLineBreaks(text)).toBe(text);
  });

  it("keeps a single line break inside a line and in list items", () => {
    const text = "Street 1<br>12345 City\n\n- **Item:**<br>\nDetails";
    expect(removeSpacingLineBreaks(text)).toBe(text);
  });

  it("removes a line break right before a list, which has no effect", () => {
    expect(removeSpacingLineBreaks("Intro:<br>\n- First\n- Second")).toBe(
      "Intro:\n- First\n- Second",
    );
    expect(removeSpacingLineBreaks("Intro: <br>\n1. First")).toBe(
      "Intro:\n1. First",
    );
  });

  it("removes a line break at the end of a list item before the next item", () => {
    expect(removeSpacingLineBreaks("- First<br>\n- Second")).toBe(
      "- First\n- Second",
    );
    expect(removeSpacingLineBreaks("1. First?<br>\n2. Second")).toBe(
      "1. First?\n2. Second",
    );
  });

  it("keeps a line break before a number that cannot start a list", () => {
    const text = "Some text<br>\n3. stays on its own line";
    expect(removeSpacingLineBreaks(text)).toBe(text);
  });

  it("handles self-closing and uppercase tags", () => {
    expect(removeSpacingLineBreaks("First.<BR /><br/>Second.")).toBe(
      "First.\n\nSecond.",
    );
  });
});

describe("removeSpacingLineBreaksInTables", () => {
  let knex;

  beforeEach(async () => {
    knex = knexFactory({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
    await knex.schema.createTable("items", (table) => {
      table.increments("id");
      table.text("text");
    });
  });

  afterEach(async () => {
    await knex.destroy();
  });

  it("updates texts with spacing line breaks and leaves others unchanged", async () => {
    await knex("items").insert([
      { text: "First.<br><br>Second." },
      { text: "Label:<br>\nValue" },
      { text: null },
    ]);

    await removeSpacingLineBreaksInTables(knex, [
      ["missing_table", "text"],
      ["items", "text"],
    ]);

    expect(await knex("items").orderBy("id").pluck("text")).toEqual([
      "First.\n\nSecond.",
      "Label:<br>\nValue",
      null,
    ]);
  });

  it("fails so Strapi rolls the migration back", async () => {
    // A known table without its text column makes the query fail
    await knex.schema.createTable("components_basic_paragraphs", (table) => {
      table.increments("id");
    });

    await expect(up(knex)).rejects.toThrow();
  });
});
