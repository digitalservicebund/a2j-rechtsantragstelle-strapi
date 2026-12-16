"use strict";

/**
 * APL-610: portal pages get a required domain and themengebiet, filled from the slug.
 * Strapi runs migrations before it syncs the schema, so this adds the columns itself.
 */

const { GENERAL, domainOfFlowId } = require("../../src/taxonomy/domains");
const { themengebietOfDomain } = require("../../src/taxonomy/themengebiete");

const TABLE = "pages";
const COLUMNS = ["domain", "themengebiet"];

// Service slugs that are not the start of a flowId
const DOMAIN_BY_SEGMENT = { nachlass: "Nachlass", erbfolge: "Nachlass" };

// Pages without a service that the content team placed in a Themengebiet
const THEMENGEBIET_BY_SLUG = {
  "/mahnverfahren": "Zivilverfahren",
  "/klagen-ohne-anwalt": "Zivilverfahren",
  "/finanzielle-hilfen": "Finanzielle Hilfen und Bezahlen",
  "/mein-Justizpostfach-einrichten":
    "Justiz-IT und elektronischer Rechtsverkehr",
};

// Navigation and legal pages, by first slug segment ("" is the home page)
const META = "Meta: Navigation und Pflichtseiten";
const META_SEGMENTS = [
  "",
  "barrierefreiheit",
  "cookie-einstellungen",
  "datenschutzerklaerung",
  "error",
  "feedback",
  "impressum",
  "kitchensink",
  "kontakt",
  "opensource",
  "persoenliche-daten-geloescht",
  "persoenliche-daten-loeschen",
];

const domainOfSlug = (slug) =>
  domainOfFlowId(slug) ?? DOMAIN_BY_SEGMENT[slug?.split("/")[1]] ?? GENERAL;

const themengebietOfSlug = (slug, domain) =>
  themengebietOfDomain(domain) ??
  THEMENGEBIET_BY_SLUG[slug] ??
  (META_SEGMENTS.includes(slug?.split("/")[1]) ? META : GENERAL);

// No catch, so a failure rolls back the transaction Strapi runs this in
async function up(knex) {
  if (!(await knex.schema.hasTable(TABLE))) return;

  for (const columnName of COLUMNS) {
    if (!(await knex.schema.hasColumn(TABLE, columnName))) {
      await knex.schema.alterTable(TABLE, (table) => table.string(columnName));
    }
  }

  const rows = await knex(TABLE)
    .whereNull("domain")
    .orWhereNull("themengebiet")
    .select("id", "slug", "domain", "themengebiet");

  for (const row of rows) {
    const domain = row.domain ?? domainOfSlug(row.slug);
    const themengebiet =
      row.themengebiet ?? themengebietOfSlug(row.slug, domain);
    await knex(TABLE).where({ id: row.id }).update({ domain, themengebiet });
  }
  console.log(
    `${TABLE}: filled domain and themengebiet on ${rows.length} row(s)`,
  );
}

module.exports = { up };
