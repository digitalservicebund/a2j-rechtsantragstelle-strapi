"use strict";

/**
 * APL-596: sections get a fixed spacing, so padding "40" and "80" become "auto".
 * "0" and empty values stay as they are.
 */

const PADDING_TABLES = [
  "components_page_boxes",
  "components_page_heading",
  "components_page_inline_notice",
  "components_page_list_items",
  "components_page_lists",
  "components_page_table_of_contents",
  "components_page_user_feedbacks",
];
const PADDING_COLUMNS = ["padding_top", "padding_bottom"];
const OLD_VALUES = ["40", "80"];

async function setPaddingToAuto(knex, tables) {
  for (const tableName of tables) {
    if (!(await knex.schema.hasTable(tableName))) continue;

    for (const columnName of PADDING_COLUMNS) {
      const updated = await knex(tableName)
        .whereIn(columnName, OLD_VALUES)
        .update({ [columnName]: "auto" });
      console.log(`${tableName}.${columnName}: set ${updated} row(s) to auto`);
    }
  }
}

// No catch, so a failure rolls back the transaction Strapi runs this in
async function up(knex) {
  await setPaddingToAuto(knex, PADDING_TABLES);
}

module.exports = { up, setPaddingToAuto };
