const knexFactory = require("knex");
const {
  up,
  setPaddingToAuto,
} = require("../../database/migrations/2026.12.07T00.00.00.set-padding-40-80-to-auto");

const TABLE = "items";

describe("set padding 40/80 to auto migration", () => {
  let knex;

  beforeEach(async () => {
    knex = knexFactory({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
    await knex.schema.createTable(TABLE, (table) => {
      table.increments("id");
      table.string("padding_top");
      table.string("padding_bottom");
    });
  });

  afterEach(async () => {
    await knex.destroy();
  });

  it("changes 40 and 80 to auto and keeps other values", async () => {
    await knex(TABLE).insert([
      { padding_top: "40", padding_bottom: "80" },
      { padding_top: "80", padding_bottom: "0" },
      { padding_top: "0", padding_bottom: "auto" },
      { padding_top: null, padding_bottom: "40" },
    ]);

    await setPaddingToAuto(knex, [TABLE]);

    const rows = await knex(TABLE)
      .select("padding_top", "padding_bottom")
      .orderBy("id");
    expect(rows).toEqual([
      { padding_top: "auto", padding_bottom: "auto" },
      { padding_top: "auto", padding_bottom: "0" },
      { padding_top: "0", padding_bottom: "auto" },
      { padding_top: null, padding_bottom: "auto" },
    ]);
  });

  it("skips tables that do not exist", async () => {
    await knex(TABLE).insert({ padding_top: "40", padding_bottom: "40" });

    await setPaddingToAuto(knex, ["missing_table", TABLE]);

    const row = await knex(TABLE).first("padding_top", "padding_bottom");
    expect(row).toEqual({ padding_top: "auto", padding_bottom: "auto" });
  });

  it("fails so Strapi rolls the migration back", async () => {
    // A known table without padding columns makes the update fail
    await knex.schema.createTable("components_page_boxes", (table) => {
      table.increments("id");
    });

    await expect(up(knex)).rejects.toThrow();
  });
});
