const PAGE = "api::page.page";

describe("portal pages", () => {
  const createPage = (slug, data) =>
    strapi.documents(PAGE).create({
      data: { slug, pageMeta: { title: slug }, content: [], ...data },
    });

  const themengebietOf = async ({ documentId }) =>
    (await strapi.documents(PAGE).findOne({ documentId })).themengebiet;

  it("takes the Themengebiet of its service", async () => {
    const page = await createPage("/service-page", {
      domain: "Beratungshilfe",
    });

    expect(await themengebietOf(page)).toBe("Finanzielle Hilfen und Bezahlen");
  });

  it("ignores a Themengebiet sent for a service page", async () => {
    const page = await createPage("/service-page-override", {
      domain: "Nachlass",
      themengebiet: "Zivilverfahren",
    });

    expect(await themengebietOf(page)).toBe("Familie und Erbe");
  });

  it("follows the domain when it changes", async () => {
    const page = await createPage("/service-page-update", {
      domain: "Beratungshilfe",
    });

    await strapi.documents(PAGE).update({
      documentId: page.documentId,
      data: { domain: "Kontopfändung" },
    });

    expect(await themengebietOf(page)).toBe(
      "Schulden, Insolvenz und Vollstreckung",
    );
  });

  it("keeps the chosen Themengebiet on pages without a service", async () => {
    const page = await createPage("/general-page", {
      domain: "General",
      themengebiet: "Zivilverfahren",
    });

    expect(await themengebietOf(page)).toBe("Zivilverfahren");
  });
});

describe("portal page view configuration", () => {
  let layouts;
  let metadatas;

  beforeAll(async () => {
    ({ layouts, metadatas } = await strapi
      .plugin("content-manager")
      .service("content-types")
      .findConfiguration({ uid: "api::page.page" }));
  });

  it("explains when the Themengebiet can be chosen", () => {
    expect(metadatas.domain.edit.description).toContain("General");
  });

  it("shows domain and themengebiet at the top of the edit view", () => {
    expect(layouts.edit[0].map(({ name }) => name)).toEqual([
      "domain",
      "themengebiet",
    ]);
    expect(
      layouts.edit
        .slice(1)
        .flat()
        .map(({ name }) => name),
    ).not.toContain("domain");
  });
});
