import { useState } from "react";
import { Link } from "react-router-dom";
import { Layouts, Page, useFetchClient } from "@strapi/strapi/admin";
import {
  Alert,
  Box,
  Button,
  Dialog,
  Flex,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  Typography,
} from "@strapi/design-system";

const ENDPOINT = "/flow-page-migration/run";

const SOURCE_UIDS = {
  form: "api::form-flow-page.form-flow-page",
  vorabcheck: "api::vorab-check-page.vorab-check-page",
  result: "api::result-page.result-page",
};

// Opens the old page in the content manager
const OldPageLink = ({ kind, documentId, locale }) => (
  <Link
    to={`/content-manager/collection-types/${SOURCE_UIDS[kind]}/${documentId}?plugins[i18n][locale]=${locale}`}
  >
    {documentId}
  </Link>
);

const Cell = ({ row, column }) => {
  if (column === "documentId") return <OldPageLink {...row} />;
  if (column === "pages") {
    return (
      <Flex direction="column" alignItems="flex-start" gap={1}>
        {row.pages.map((page) => (
          <Typography key={page.documentId}>
            {page.kind}: <OldPageLink {...page} locale={row.locale} />
          </Typography>
        ))}
      </Flex>
    );
  }
  const value = row[column];
  return (
    <Typography>
      {Array.isArray(value) ? value.join(", ") : String(value ?? "")}
    </Typography>
  );
};

const ReportTable = ({ title, description, rows, columns }) => (
  <Box paddingTop={6}>
    <Typography variant="delta" tag="h2">
      {title} ({rows.length})
    </Typography>
    {description && rows.length > 0 && (
      <Box paddingTop={1}>
        <Typography variant="omega" textColor="neutral600">
          {description}
        </Typography>
      </Box>
    )}
    {rows.length > 0 && (
      <Box paddingTop={2}>
        <Table colCount={columns.length} rowCount={rows.length + 1}>
          <Thead>
            <Tr>
              {columns.map((column) => (
                <Th key={column}>
                  <Typography variant="sigma">{column}</Typography>
                </Th>
              ))}
            </Tr>
          </Thead>
          <Tbody>
            {rows.map((row, rowIndex) => (
              <Tr key={rowIndex}>
                {columns.map((column) => (
                  <Td key={column}>
                    <Cell row={row} column={column} />
                  </Td>
                ))}
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Box>
    )}
  </Box>
);

const Report = ({ report }) => {
  const summary = [
    {
      name: "Mode",
      value: report.precheck ? "Precheck (nothing written)" : "Migration",
    },
    { name: "Duration", value: `${(report.durationMs / 1000).toFixed(1)} s` },
    { name: "Form Pages deleted first", value: report.deleted },
    { name: "Entries created", value: report.created },
    { name: "Published", value: report.published },
    { name: "With a modified draft", value: report.modified },
    { name: "Errors", value: report.errors.length },
    {
      name: "Form Pages changed since the last migration",
      value: report.changedSinceLastRun,
    },
  ];
  return (
    <>
      {report.previousRunUnfinished && (
        <Box paddingTop={6}>
          <Alert variant="warning" title="The last migration did not finish">
            Form Pages are only partly filled, so some flows still show the old
            pages. Click Migrate again and wait for the report. Do not restart
            Strapi while it runs.
          </Alert>
        </Box>
      )}
      <ReportTable title="Summary" rows={summary} columns={["name", "value"]} />
      <ReportTable
        title="Errors"
        description="These old pages were not copied, so their flows keep showing the old page. Follow the fix column, then run the migration again."
        rows={report.errors}
        columns={[
          "kind",
          "locale",
          "flowId",
          "stepId",
          "documentId",
          "message",
          "fix",
        ]}
      />
      <ReportTable
        title="Source pages"
        rows={report.sources}
        columns={["kind", "locale", "drafts", "published"]}
      />
      <ReportTable
        title="Duplicate flow and step"
        description="A flow can have each step only once. Compare the old pages, keep the one that is in use and delete the others."
        rows={report.duplicates}
        columns={["flowId", "stepId", "locale", "pages"]}
      />
      <ReportTable
        title="Shared pages (one copy per flow)"
        description="Nothing to do. After the migration, each flow has its own copy, so a change to one copy no longer changes the other flows."
        rows={report.shared}
        columns={["kind", "locale", "stepId", "flows", "documentId"]}
      />
      <ReportTable
        title="Empty required fields"
        description="Fields with a value in filledWith get the default the app already shows. Fields without one must be filled in the old page, or publishing its copy fails."
        rows={report.emptyRequired}
        columns={[
          "kind",
          "locale",
          "stepId",
          "field",
          "filledWith",
          "documentId",
        ]}
      />
    </>
  );
};

const Instructions = () => (
  <Box background="neutral0" hasRadius shadow="tableShadow" padding={5}>
    <Flex direction="column" alignItems="flex-start" gap={2}>
      <Typography variant="delta" tag="h2">
        How to use this page
      </Typography>
      <Typography>
        1. Click Precheck. It writes nothing and lists what the migration would
        find.
      </Typography>
      <Typography>
        2. Fix duplicate steps and empty required fields without a default in
        the old collections. The links open the old pages.
      </Typography>
      <Typography>
        3. Click Migrate. It deletes all Form Pages first and copies everything
        again, so you can run it as often as you need. Once someone has changed
        a Form Page after a migration, Migrate refuses to run, so those changes
        are not lost.
      </Typography>
      <Typography>
        4. Wait for the report. If Strapi restarts during a run, Form Pages stay
        half filled and the next report warns about it. Then run Migrate again.
      </Typography>
      <Typography fontWeight="bold">
        On Strapi staging, only click Migrate at the switch-over. Otherwise the
        copies go stale while editors keep working in the old collections.
      </Typography>
    </Flex>
  </Box>
);

const MigrationPage = () => {
  const { post } = useFetchClient();
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  const run = async (precheck) => {
    setRunning(true);
    setError(null);
    try {
      const { data } = await post(
        `${ENDPOINT}${precheck ? "?precheck=true" : ""}`,
      );
      setReport(data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message ?? requestError.message,
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <Page.Main>
      <Page.Title>Form Pages migration</Page.Title>
      <Layouts.Header
        title="Form Pages migration"
        subtitle="Copies FormFlowPage, VorabCheckPage and ResultPage into Form Pages."
      />
      <Layouts.Content>
        <Instructions />
        <Flex gap={2} paddingTop={6}>
          <Button
            variant="secondary"
            onClick={() => run(true)}
            loading={running}
          >
            Precheck
          </Button>
          <Dialog.Root>
            <Dialog.Trigger>
              <Button variant="danger" disabled={running}>
                Migrate
              </Button>
            </Dialog.Trigger>
            <Dialog.Content>
              <Dialog.Header>Run the migration?</Dialog.Header>
              <Dialog.Body>
                <Typography textAlign="center">
                  This deletes every Form Page and copies all pages from the old
                  collections again.
                </Typography>
              </Dialog.Body>
              <Dialog.Footer>
                <Dialog.Cancel>
                  <Button variant="tertiary">Cancel</Button>
                </Dialog.Cancel>
                <Dialog.Action>
                  <Button variant="danger-light" onClick={() => run(false)}>
                    Migrate
                  </Button>
                </Dialog.Action>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Root>
        </Flex>
        {error && (
          <Box paddingTop={6}>
            <Alert
              variant="danger"
              title="Request failed"
              closeLabel="Close"
              onClose={() => setError(null)}
            >
              {error}
            </Alert>
          </Box>
        )}
        {report && <Report report={report} />}
      </Layouts.Content>
    </Page.Main>
  );
};

export default MigrationPage;
