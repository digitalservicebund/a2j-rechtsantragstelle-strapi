const FLOW_PAGE = "api::flow-page.flow-page";
const FLOW_ID = "api::flow-id.flow-id";

describe("flow pages", () => {
  let beratungshilfe;
  let prozesskostenhilfe;

  const createFormPage = (flow, stepId) =>
    strapi.documents(FLOW_PAGE).create({
      data: {
        pageType: "form",
        pageTitle: stepId,
        stepId,
        heading: "Heading",
        flow_id: flow.documentId,
      },
    });

  const findWithFlow = (documentId, status = "draft") =>
    strapi
      .documents(FLOW_PAGE)
      .findOne({ documentId, status, populate: ["flow_id"] });

  beforeAll(async () => {
    beratungshilfe = await strapi
      .documents(FLOW_ID)
      .create({ data: { flowId: "/beratungshilfe/antrag" } });
    prozesskostenhilfe = await strapi
      .documents(FLOW_ID)
      .create({ data: { flowId: "/prozesskostenhilfe/formular" } });
  });

  describe("domain", () => {
    it("is set from the flow on create", async () => {
      const page = await createFormPage(beratungshilfe, "/domain-create");

      expect((await findWithFlow(page.documentId)).domain).toBe(
        "Beratungshilfe",
      );
    });

    it("follows the flow when it changes", async () => {
      const page = await createFormPage(beratungshilfe, "/domain-update");

      await strapi.documents(FLOW_PAGE).update({
        documentId: page.documentId,
        data: { flow_id: prozesskostenhilfe.documentId },
      });

      expect((await findWithFlow(page.documentId)).domain).toBe(
        "Prozesskostenhilfe",
      );
    });

    it("is kept on the published version", async () => {
      const page = await createFormPage(beratungshilfe, "/domain-publish");

      await strapi
        .documents(FLOW_PAGE)
        .publish({ documentId: page.documentId });

      expect((await findWithFlow(page.documentId, "published")).domain).toBe(
        "Beratungshilfe",
      );
    });

    it("ignores a value sent by the client", async () => {
      const page = await strapi.documents(FLOW_PAGE).create({
        data: {
          pageType: "form",
          pageTitle: "/domain-client",
          stepId: "/domain-client",
          heading: "Heading",
          flow_id: beratungshilfe.documentId,
          domain: "Nachlass",
        },
      });

      expect((await findWithFlow(page.documentId)).domain).toBe(
        "Beratungshilfe",
      );
    });
  });

  describe("themengebiet", () => {
    it("follows the domain of the flow", async () => {
      const page = await createFormPage(beratungshilfe, "/themengebiet");

      expect((await findWithFlow(page.documentId)).themengebiet).toBe(
        "Finanzielle Hilfen und Bezahlen",
      );
    });

    it("ignores a value sent by the client", async () => {
      const page = await strapi.documents(FLOW_PAGE).create({
        data: {
          pageType: "form",
          pageTitle: "/themengebiet-client",
          stepId: "/themengebiet-client",
          heading: "Heading",
          flow_id: beratungshilfe.documentId,
          themengebiet: "Zivilverfahren",
        },
      });

      expect((await findWithFlow(page.documentId)).themengebiet).toBe(
        "Finanzielle Hilfen und Bezahlen",
      );
    });
  });

  describe("unique flow and stepId", () => {
    it("rejects a second page with the same flow and stepId", async () => {
      await createFormPage(beratungshilfe, "/unique-create");

      await expect(
        createFormPage(beratungshilfe, "/unique-create"),
      ).rejects.toThrow(
        "/beratungshilfe/antrag already has a page /unique-create",
      );

      const pages = await strapi
        .documents(FLOW_PAGE)
        .findMany({ filters: { stepId: "/unique-create" } });
      expect(pages).toHaveLength(1);
    });

    it("allows the same stepId in another flow", async () => {
      await createFormPage(beratungshilfe, "/unique-other-flow");

      await expect(
        createFormPage(prozesskostenhilfe, "/unique-other-flow"),
      ).resolves.toBeDefined();
    });

    it("rejects moving a page onto a taken flow and stepId", async () => {
      await createFormPage(beratungshilfe, "/unique-update");
      const other = await createFormPage(prozesskostenhilfe, "/unique-update");

      await expect(
        strapi.documents(FLOW_PAGE).update({
          documentId: other.documentId,
          data: { flow_id: beratungshilfe.documentId },
        }),
      ).rejects.toThrow("already has a page /unique-update");

      expect((await findWithFlow(other.documentId)).flow_id.flowId).toBe(
        "/prozesskostenhilfe/formular",
      );
    });

    it("lets a page be saved and published again", async () => {
      const page = await createFormPage(beratungshilfe, "/unique-resave");

      await strapi.documents(FLOW_PAGE).update({
        documentId: page.documentId,
        data: { pageTitle: "Changed" },
      });

      await expect(
        strapi.documents(FLOW_PAGE).publish({ documentId: page.documentId }),
      ).resolves.toBeDefined();
    });
  });

  describe("view configuration", () => {
    let configuration;

    beforeAll(async () => {
      configuration = await strapi
        .plugin("content-manager")
        .service("content-types")
        .findConfiguration({ uid: FLOW_PAGE });
    });

    it("lists domain, title, kind and step, sorted by domain", () => {
      expect(configuration.layouts.list).toEqual([
        "domain",
        "pageTitle",
        "pageType",
        "stepId",
      ]);
      expect(configuration.settings.defaultSortBy).toBe("domain");
    });

    it.each(["domain", "themengebiet"])("shows %s as read only", (name) => {
      expect(configuration.metadatas[name].edit.editable).toBe(false);
    });

    it.each(["domain", "themengebiet"])(
      "explains where %s comes from",
      (name) => {
        expect(configuration.metadatas[name].edit.description).toMatch(
          /automatically/,
        );
      },
    );

    it("orders the zones and buttons like the app renders them", () => {
      const fields = configuration.layouts.edit.flat().map(({ name }) => name);
      const positionOf = (name) => fields.indexOf(name);

      expect(positionOf("heading")).toBeLessThan(positionOf("pre_form"));
      expect(positionOf("pre_form")).toBeLessThan(positionOf("form"));
      expect(positionOf("form")).toBeLessThan(positionOf("backButtonLabel"));
      expect(positionOf("backButtonLabel")).toBeLessThan(
        positionOf("post_form"),
      );
      expect(positionOf("hintButton")).toBeLessThan(positionOf("nextLink"));
      expect(positionOf("nextLink")).toBeLessThan(positionOf("freeZone"));
    });

    // Same grouping as useDocumentLayout in @strapi/content-manager: a zone gets its own box
    // and moves the box index by two, so after two zones in a row the next row is a box of its own
    const boxesOf = (rows, attributes) => {
      let boxIndex = 0;
      const boxes = [];
      rows.forEach((row) => {
        const names = row.map(({ name }) => name);
        if (names.some((name) => attributes[name].type === "dynamiczone")) {
          boxes.push(null);
          boxIndex += 2;
        } else if (boxes[boxIndex]) {
          boxes[boxIndex].push(...names);
        } else {
          boxes.push(names);
        }
      });
      return boxes.filter(Boolean);
    };

    // A box with only hidden fields shows up empty
    it.each(["form", "vorabcheck", "result"])(
      "leaves no empty box on %s pages",
      (pageType) => {
        const { attributes } = strapi.contentType(FLOW_PAGE);
        const isVisible = (name) => {
          const rule = attributes[name].conditions?.visible;
          if (!rule) return true;
          const [operator, [, value]] = Object.entries(rule)[0];
          return operator === "=="
            ? value === pageType
            : value.includes(pageType);
        };

        boxesOf(configuration.layouts.edit, attributes).forEach((box) =>
          expect(box.some(isVisible)).toBe(true),
        );
      },
    );
  });
});
