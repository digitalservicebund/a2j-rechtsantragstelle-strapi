"use strict";

const { GENERAL } = require("./domains");

// The content team's Themengebiete, same list and order as the themengebiet enums
const THEMENGEBIETE = [
  "Justiz-IT und elektronischer Rechtsverkehr",
  "Finanzielle Hilfen und Bezahlen",
  "Zivilverfahren",
  "Schulden, Insolvenz und Vollstreckung",
  "Europa und Internationales",
  "Familie und Erbe",
  "Justizorganisation und Gremien",
  "Handelsregister, Vereinsregister und Grundbuch",
  "Gesetze und Rechtsprechung",
  "Gerichte und Fachleute finden",
  "Strafverfahren und Strafvollzug",
  "Meta: Navigation und Pflichtseiten",
  // Not part of the taxonomy: pages the content team has not placed yet
  GENERAL,
];

const THEMENGEBIET_BY_DOMAIN = {
  Beratungshilfe: "Finanzielle Hilfen und Bezahlen",
  Prozesskostenhilfe: "Finanzielle Hilfen und Bezahlen",
  Fluggastrechte: "Zivilverfahren",
  "Geld einklagen": "Zivilverfahren",
  Kontopfändung: "Schulden, Insolvenz und Vollstreckung",
  Nachlass: "Familie und Erbe",
  Grundbuchauszug: "Handelsregister, Vereinsregister und Grundbuch",
};

const themengebietOfDomain = (domain) => THEMENGEBIET_BY_DOMAIN[domain] ?? null;

module.exports = { THEMENGEBIETE, themengebietOfDomain };
