const FLOW_PAGE = "api::flow-page.flow-page";
const FLOW_ID = "api::flow-id.flow-id";

describe("flow pages", () => {
  let beratungshilfe;
  let prozesskostenhilfe;

  const createFormPage = (flow, stepId) =>
    strapi.documents(FLOW_PAGE).create({
      data: {
        pageKind: "form",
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
          pageKind: "form",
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
        "pageKind",
        "stepId",
      ]);
      expect(configuration.settings.defaultSortBy).toBe("domain");
    });

    it("shows the domain as read only", () => {
      expect(configuration.metadatas.domain.edit.editable).toBe(false);
    });

    it("puts every plain field before the dynamic zones", () => {
      const fields = configuration.layouts.edit.flat().map(({ name }) => name);
      const zones = [
        "form_pre_form",
        "vorab_pre_form",
        "form",
        "post_form",
        "freeZone",
      ];
      expect(fields.slice(-zones.length)).toEqual(zones);
    });
  });
});
