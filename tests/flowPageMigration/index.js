const request = require("supertest");

const FLOW_PAGE = "api::flow-page.flow-page";
const FORM_PAGE = "api::form-flow-page.form-flow-page";
const VORAB_PAGE = "api::vorab-check-page.vorab-check-page";
const RESULT_PAGE = "api::result-page.result-page";
const FLOW_ID = "api::flow-id.flow-id";
const ERROR = "api::error.error";
const ELEMENT = "api::element-with-id.element-with-id";
const ENDPOINT = "/flow-page-migration/run";
const PASSWORD = "Migration1234";
const STORE = { type: "core", name: "flow-page-migration" };

describe("flow page migration", () => {
  let flowA;
  let flowB;
  let error;
  let element;
  let superAdminToken;
  let duplicates;
  let editorToken;

  const tokenFor = async (email, roleCode) => {
    const role = await strapi
      .service("admin::role")
      .findOne({ code: roleCode });
    await strapi.service("admin::user").create({
      email,
      firstname: "Test",
      password: PASSWORD,
      isActive: true,
      registrationToken: null,
      roles: [role.id],
    });
    const { body } = await request(strapi.server.httpServer)
      .post("/admin/login")
      .send({ email, password: PASSWORD });
    return body.data.token ?? body.data.accessToken;
  };

  const runMigration = (token, query = "") =>
    request(strapi.server.httpServer)
      .post(`${ENDPOINT}${query}`)
      .set("Authorization", `Bearer ${token}`);

  const createPublished = async (uid, data) => {
    const page = await strapi.documents(uid).create({ data });
    await strapi.documents(uid).publish({ documentId: page.documentId });
    return page;
  };

  // Every migrated version of the old page with this stepId
  const migrated = async (stepId, status = "draft") =>
    strapi.documents(FLOW_PAGE).findMany({
      status,
      filters: { stepId },
      populate: {
        flow_id: true,
        pre_form: { populate: "*" },
        form: { on: { "form-elements.input": { populate: ["errors"] } } },
        resultHeading: true,
        documents: true,
      },
    });

  const flowPageCount = () => strapi.db.query(FLOW_PAGE).count();

  beforeAll(async () => {
    superAdminToken = await tokenFor("super@test.local", "strapi-super-admin");
    editorToken = await tokenFor("editor@test.local", "strapi-editor");

    flowA = await strapi
      .documents(FLOW_ID)
      .create({ data: { flowId: "/migration-a/flow" } });
    flowB = await strapi
      .documents(FLOW_ID)
      .create({ data: { flowId: "/migration-b/flow" } });
    error = await createPublished(ERROR, { name: "migration-error" });
    element = await createPublished(ELEMENT, {
      elementId: "migration-element",
      element: [{ __component: "basic.paragraph", text: "Element" }],
    });

    await createPublished(FORM_PAGE, {
      pageTitle: "/migration-a/flow/shared-title",
      stepId: "/migration-shared",
      heading: "Shared heading",
      flow_ids: [flowA.documentId, flowB.documentId],
      pre_form: [
        { __component: "basic.heading", text: "Legacy", tagName: "h2" },
      ],
      form: [
        {
          __component: "form-elements.input",
          name: "field",
          errors: [error.documentId],
        },
      ],
    });
    // Content saved before size became required
    await strapi.db
      .connection(strapi.db.metadata.get("basic.heading").tableName)
      .where({ text: "Legacy" })
      .update({ size: null });

    const modified = await createPublished(FORM_PAGE, {
      pageTitle: "Modified",
      stepId: "/migration-modified",
      heading: "Published heading",
      flow_ids: [flowA.documentId],
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    await strapi.documents(FORM_PAGE).update({
      documentId: modified.documentId,
      data: { heading: "Draft heading" },
    });

    await strapi.documents(VORAB_PAGE).create({
      data: {
        pageTitle: "Pre-check",
        stepId: "/migration-vorab",
        flow_ids: [flowB.documentId],
        pre_form: [{ __component: "basic.paragraph", text: "Intro" }],
      },
    });

    // The old collections allowed the same step twice in one flow
    duplicates = await Promise.all(
      ["First copy", "Second copy"].map((pageTitle) =>
        strapi.documents(VORAB_PAGE).create({
          data: {
            pageTitle,
            stepId: "/migration-duplicate",
            flow_ids: [flowA.documentId],
          },
        }),
      ),
    );

    // Published before heading became required, so its copy cannot be published
    await createPublished(FORM_PAGE, {
      pageTitle: "Invalid",
      stepId: "/migration-invalid",
      heading: "Removed below",
      flow_ids: [flowA.documentId],
    });
    await strapi.db
      .connection(strapi.db.metadata.get(FORM_PAGE).tableName)
      .where({ step_id: "/migration-invalid" })
      .update({ heading: null });

    await createPublished(RESULT_PAGE, {
      pageTitle: "Result",
      stepId: "/migration-result",
      pageType: "success",
      heading: { text: "Result heading" },
      documents: element.documentId,
      flow_ids: [flowA.documentId],
    });
  });

  describe("access", () => {
    it("rejects other admin roles", async () => {
      await runMigration(editorToken, "?precheck=true").expect(403);
    });

    it("rejects requests without login", async () => {
      await request(strapi.server.httpServer)
        .post(`${ENDPOINT}?precheck=true`)
        .expect(401);
    });
  });

  describe("precheck", () => {
    let report;
    let countBefore;

    beforeAll(async () => {
      countBefore = await flowPageCount();
      ({ body: report } = await runMigration(
        superAdminToken,
        "?precheck=true",
      ).expect(200));
    });

    it("writes nothing", async () => {
      expect(await flowPageCount()).toBe(countBefore);
      expect(report.created).toBe(0);
    });

    it("lists shared pages", () => {
      expect(report.shared).toContainEqual(
        expect.objectContaining({
          kind: "form",
          stepId: "/migration-shared",
          flows: ["/migration-a/flow", "/migration-b/flow"],
        }),
      );
    });

    it("lists duplicate steps with every old page", () => {
      const duplicate = report.duplicates.find(
        ({ stepId }) => stepId === "/migration-duplicate",
      );

      expect(duplicate.flowId).toBe("/migration-a/flow");
      expect(
        duplicate.pages.map(({ documentId }) => documentId).sort(),
      ).toEqual(duplicates.map(({ documentId }) => documentId).sort());
      expect(duplicate.pages.map(({ kind }) => kind)).toEqual([
        "vorabcheck",
        "vorabcheck",
      ]);
    });

    it("lists empty required fields", () => {
      expect(report.emptyRequired).toContainEqual(
        expect.objectContaining({
          stepId: "/migration-shared",
          field: "pre_form.basic.heading.size",
          filledWith: "large",
        }),
      );
    });
  });

  describe("run", () => {
    let report;

    beforeAll(async () => {
      ({ body: report } = await runMigration(superAdminToken).expect(200));
    });

    const errorFor = (stepId) =>
      report.errors.find((error) => error.stepId === stepId);

    it("only fails on the duplicate step and the invalid page", () => {
      expect(report.errors.map(({ stepId }) => stepId).sort()).toEqual([
        "/migration-duplicate",
        "/migration-invalid",
      ]);
    });

    it("names the old page of a duplicate step and how to fix it", () => {
      const error = errorFor("/migration-duplicate");

      expect(error).toMatchObject({
        kind: "vorabcheck",
        flowId: "/migration-a/flow",
      });
      expect(duplicates.map(({ documentId }) => documentId)).toContain(
        error.documentId,
      );
      expect(error.fix).toMatch("Duplicate flow and step");
    });

    it("names the invalid field and how to fix it", () => {
      const error = errorFor("/migration-invalid");

      expect(error.message).toMatch("heading");
      expect(error.fix).toMatch("old page");
    });

    it("gives each flow its own copy of a shared page", async () => {
      const copies = await migrated("/migration-shared");

      expect(copies.map(({ flow_id }) => flow_id.flowId).sort()).toEqual([
        "/migration-a/flow",
        "/migration-b/flow",
      ]);
      expect(
        copies.map(({ flow_id, pageTitle }) => [flow_id.flowId, pageTitle]),
      ).toEqual(
        expect.arrayContaining([
          ["/migration-a/flow", "/migration-a/flow/shared-title"],
          ["/migration-b/flow", "/migration-b/flow/shared-title"],
        ]),
      );
    });

    it("keeps dynamic zones, relations in components and the locale", async () => {
      const [copy] = await migrated("/migration-shared");

      expect(copy.pageType).toBe("form");
      expect(copy.locale).toBe(
        (await strapi.documents(FORM_PAGE).findFirst()).locale,
      );
      expect(copy.pre_form[0]).toMatchObject({
        __component: "basic.heading",
        text: "Legacy",
        size: "large",
      });
      expect(copy.form[0].errors.map(({ documentId }) => documentId)).toEqual([
        error.documentId,
      ]);
    });

    it("leaves the result type empty on form pages", async () => {
      const [copy] = await migrated("/migration-shared");

      expect(copy.resultType).toBeNull();
    });

    it("keeps result fields and relations", async () => {
      const [result] = await migrated("/migration-result");

      expect(result).toMatchObject({
        pageType: "result",
        resultType: "success",
        resultHeading: { text: "Result heading" },
        documents: { documentId: element.documentId },
      });
    });

    it("keeps drafts as drafts", async () => {
      expect(await migrated("/migration-vorab", "published")).toEqual([]);
      const [vorab] = await migrated("/migration-vorab");
      expect(vorab.pageType).toBe("vorabcheck");
      expect(vorab.pre_form[0].text).toBe("Intro");
    });

    it("keeps a modified draft next to its published version", async () => {
      const [published] = await migrated("/migration-modified", "published");
      const [draft] = await migrated("/migration-modified");

      expect(published.heading).toBe("Published heading");
      expect(draft.heading).toBe("Draft heading");
    });

    it("does not mark unchanged published pages as modified", async () => {
      const [published] = await migrated("/migration-result", "published");
      const [draft] = await migrated("/migration-result");
      const status = strapi
        .plugin("content-manager")
        .service("document-metadata")
        .getStatus(draft, [published]);

      expect(status).toBe("published");
    });

    it("reports that the run finished", () => {
      expect(report.previousRunUnfinished).toBe(false);
    });

    it("gives the same result when run again", async () => {
      const countAfterFirstRun = await flowPageCount();
      const { body: secondReport } =
        await runMigration(superAdminToken).expect(200);

      expect(await flowPageCount()).toBe(countAfterFirstRun);
      expect(secondReport.created).toBe(report.created);
      expect(secondReport.errors).toEqual(report.errors);
      expect(await migrated("/migration-shared")).toHaveLength(2);
    });

    // Runs last: it edits a migrated page
    it("refuses to run after a Form Page was changed, so edits are not lost", async () => {
      const [page] = await migrated("/migration-result");
      await strapi.documents(FLOW_PAGE).update({
        documentId: page.documentId,
        data: { pageTitle: "Edited" },
      });

      const { body } = await runMigration(superAdminToken).expect(409);

      expect(body.error.message).toMatch("1 Form Page was changed");
      expect((await migrated("/migration-result"))[0].pageTitle).toBe("Edited");
    });

    it("still allows a precheck and reports the changed pages", async () => {
      const { body } = await runMigration(
        superAdminToken,
        "?precheck=true",
      ).expect(200);

      expect(body.changedSinceLastRun).toBe(1);
    });
  });

  // Runs after "run": a stopped run leaves Form Pages half filled
  describe("after a run that did not finish", () => {
    beforeAll(async () => {
      await strapi
        .store(STORE)
        .set({ key: "startedAt", value: new Date().toISOString() });
    });

    it("warns in the precheck", async () => {
      const { body } = await runMigration(
        superAdminToken,
        "?precheck=true",
      ).expect(200);

      expect(body.previousRunUnfinished).toBe(true);
    });

    it("allows Migrate although Form Pages changed, then clears the warning", async () => {
      const { body } = await runMigration(superAdminToken).expect(200);

      expect(body.previousRunUnfinished).toBe(true);
      const { body: precheck } = await runMigration(
        superAdminToken,
        "?precheck=true",
      ).expect(200);
      expect(precheck.previousRunUnfinished).toBe(false);
    });
  });
});
