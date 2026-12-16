const knexFactory = require("knex");
const {
  up,
} = require("../../database/migrations/2026.12.15T00.00.00.backfill-portal-page-domain-and-themengebiet");

describe("backfill portal page domain and themengebiet migration", () => {
  let knex;

  const valuesBySlug = async () =>
    Object.fromEntries(
      (await knex("pages").select("slug", "domain", "themengebiet")).map(
        ({ slug, domain, themengebiet }) => [slug, [domain, themengebiet]],
      ),
    );

  beforeEach(async () => {
    knex = knexFactory({
      client: "better-sqlite3",
      connection: { filename: ":memory:" },
      useNullAsDefault: true,
    });
  });

  afterEach(async () => {
    await knex.destroy();
  });

  it("adds the columns and fills them from the slug", async () => {
    await knex.schema.createTable("pages", (table) => {
      table.increments("id");
      table.string("slug");
    });
    await knex("pages").insert(
      [
        "/beratungshilfe/vorabcheck",
        "/erbfolge",
        "/nachlass/erbschein",
        "/klagen-ohne-anwalt",
        "/mein-Justizpostfach-einrichten",
        "/",
        "/error/404",
        "/mahnbescheid-erhalten",
        null,
      ].map((slug) => ({ slug })),
    );

    await up(knex);

    expect(await valuesBySlug()).toEqual({
      "/beratungshilfe/vorabcheck": [
        "Beratungshilfe",
        "Finanzielle Hilfen und Bezahlen",
      ],
      "/erbfolge": ["Nachlass", "Familie und Erbe"],
      "/nachlass/erbschein": ["Nachlass", "Familie und Erbe"],
      "/klagen-ohne-anwalt": ["General", "Zivilverfahren"],
      "/mein-Justizpostfach-einrichten": [
        "General",
        "Justiz-IT und elektronischer Rechtsverkehr",
      ],
      "/": ["General", "Meta: Navigation und Pflichtseiten"],
      "/error/404": ["General", "Meta: Navigation und Pflichtseiten"],
      "/mahnbescheid-erhalten": ["General", "General"],
      null: ["General", "General"],
    });
  });

  it("keeps values that are already set", async () => {
    await knex.schema.createTable("pages", (table) => {
      table.increments("id");
      table.string("slug");
      table.string("domain");
      table.string("themengebiet");
    });
    await knex("pages").insert({
      slug: "/beratungshilfe",
      domain: "General",
      themengebiet: "Zivilverfahren",
    });

    await up(knex);

    expect(await valuesBySlug()).toEqual({
      "/beratungshilfe": ["General", "Zivilverfahren"],
    });
  });

  it("does nothing without a pages table", async () => {
    await expect(up(knex)).resolves.toBeUndefined();
  });
});
