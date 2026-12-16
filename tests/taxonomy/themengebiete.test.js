const { DOMAINS, GENERAL } = require("../../src/taxonomy/domains");
const {
  THEMENGEBIETE,
  themengebietOfDomain,
} = require("../../src/taxonomy/themengebiete");

describe("themengebietOfDomain", () => {
  it.each(DOMAINS)("gives %s a listed Themengebiet", (domain) => {
    expect(THEMENGEBIETE).toContain(themengebietOfDomain(domain));
  });

  it("maps services to the content team's Themengebiete", () => {
    expect(themengebietOfDomain("Prozesskostenhilfe")).toBe(
      "Finanzielle Hilfen und Bezahlen",
    );
    expect(themengebietOfDomain("Geld einklagen")).toBe("Zivilverfahren");
    expect(themengebietOfDomain("Nachlass")).toBe("Familie und Erbe");
  });

  it("leaves pages without a service to the editor", () => {
    expect(themengebietOfDomain(GENERAL)).toBeNull();
    expect(themengebietOfDomain(null)).toBeNull();
  });
});
