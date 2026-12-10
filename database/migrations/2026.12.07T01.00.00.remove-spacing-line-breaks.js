"use strict";

/**
 * APL-596: paragraphs now have their own spacing, so <br> tags used only for spacing are removed.
 * Several <br> in a row, or one next to a blank line, become a paragraph break.
 * A single <br> right before a list item has no effect and is removed.
 * Any other single <br> between two lines is a real line break and stays.
 */

const TEXT_COLUMNS = [
  ["components_basic_paragraphs", "text"],
  ["components_page_accordion_items", "description"],
  ["components_page_box_items", "content"],
  ["components_page_details_summary", "content"],
  ["components_page_inline_notice", "content"],
  ["components_page_list_items", "content"],
  ["components_page_lists", "subheading"],
];

// One or more <br> tags with the whitespace around them
const LINE_BREAK_RUN =
  /[ \t]*(?:\n[ \t]*)*(?:<br\s*\/?>[ \t]*(?:\n[ \t]*)*)+/gi;
const PARAGRAPH_BREAK = "\n\n";
const LIST_ITEM_LINE = /^[ \t]*(?:[-*+]|\d+\.)[ \t]/;
// After plain text, Markdown only starts a list with a bullet or "1."
const LIST_START_LINE = /^[ \t]*(?:[-*+]|1\.)[ \t]/;

function isRightBeforeListItem(currentLine, nextLine) {
  return LIST_ITEM_LINE.test(currentLine)
    ? LIST_ITEM_LINE.test(nextLine)
    : LIST_START_LINE.test(nextLine);
}

function removeSpacingLineBreaks(text) {
  return text.replace(LINE_BREAK_RUN, (run, index) => {
    const isAtStart = text.slice(0, index).trim() === "";
    const isAtEnd = text.slice(index + run.length).trim() === "";
    if (isAtStart || isAtEnd) return "";

    const lineBreakCount = (run.match(/<br/gi) ?? []).length;
    const newlineCount = (run.match(/\n/g) ?? []).length;
    const isAloneOnLine =
      /\n[ \t]*<br/i.test(run) && /<br\s*\/?>[ \t]*\n/i.test(run);

    if (lineBreakCount > 1 || newlineCount > 1 || isAloneOnLine) {
      return PARAGRAPH_BREAK;
    }

    const currentLine = text.slice(0, index).split("\n").pop();
    const nextLine = text.slice(index + run.length).split("\n")[0];
    // Keep the newline and the next line's indentation, drop only the tag
    return newlineCount === 1 && isRightBeforeListItem(currentLine, nextLine)
      ? run.replace(/[ \t]*<br\s*\/?>[ \t]*/i, "")
      : run;
  });
}

async function removeSpacingLineBreaksInTables(knex, columns) {
  for (const [tableName, columnName] of columns) {
    if (!(await knex.schema.hasTable(tableName))) continue;

    const rows = await knex(tableName)
      .where(columnName, "like", "%<br%")
      .orWhere(columnName, "like", "%<BR%")
      .select("id", columnName);
    const changedRows = rows
      .map((row) => ({
        id: row.id,
        text: removeSpacingLineBreaks(row[columnName]),
        original: row[columnName],
      }))
      .filter((row) => row.text !== row.original);

    for (const row of changedRows) {
      await knex(tableName)
        .where("id", row.id)
        .update({ [columnName]: row.text });
    }
    console.log(
      `${tableName}.${columnName}: removed spacing line breaks in ${changedRows.length} row(s)`,
    );
  }
}

// No catch, so a failure rolls back the transaction Strapi runs this in
async function up(knex) {
  await removeSpacingLineBreaksInTables(knex, TEXT_COLUMNS);
}

module.exports = { up, removeSpacingLineBreaks, removeSpacingLineBreaksInTables };
