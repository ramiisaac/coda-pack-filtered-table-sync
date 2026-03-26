import * as coda from '@codahq/packs-sdk';
export const pack = coda.newPack();

// Set up user authentication for the Coda API.
// (For example, using a Header Bearer Token; adjust as needed.)
pack.setUserAuthentication({
  type: coda.AuthenticationType.HeaderBearerToken,
  instructionsUrl: 'https://coda.io',
});

// Allow network requests to Coda's API.
pack.addNetworkDomain('coda.io');

// This dynamic sync table will let the user supply (via the sync table’s settings)
// the doc ID, table ID, and the column prefix. It will then fetch the source table’s
// metadata/rows via the Coda API and return a new set of rows that include only
// the columns whose names start with the given prefix.
pack.addDynamicSyncTable({
  name: 'FilteredTableSync',
  description:
    'Syncs rows from a selected Coda table showing only columns with a given prefix.',
  identityName: 'FilteredRow',

  // listDynamicUrls is used to present the available “dataset” to the user.
  // In our case, once the user has provided a doc ID, table ID, and prefix,
  // we pack those values into a JSON string.
  listDynamicUrls: async function (_context) {
    // Dynamic URL configuration is set via the sync formula parameters,
    // so there are no datasets to enumerate ahead of time.
    return [];
  },

  getName: async function (_context) {
    return 'Filtered Data';
  },

  getDisplayUrl: async function (_context) {
    return 'Filtered Data';
  },

  // getSchema builds a row schema that only includes the columns whose names start
  // with the given prefix. It uses the Coda API (with your authenticated token)
  // to fetch table metadata.
  getSchema: async function (context) {
    let config: { docId: string; tableId: string; prefix: string };
    try {
      config = JSON.parse(context.sync.dynamicUrl!);
    } catch {
      throw new coda.UserVisibleError(
        'Invalid configuration. Please reconfigure.',
      );
    }
    const { docId, tableId, prefix } = config;
    const tableUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}`;
    const tableResp = await context.fetcher.fetch({
      method: 'GET',
      url: tableUrl,
      headers: { Authorization: `Bearer ${context.authenticationName}` },
    });
    const tableInfo = tableResp.body as {
      columns?: Array<{ id: string; name: string }>;
    };
    const filteredColumns = (tableInfo.columns ?? []).filter((col) =>
      col.name.startsWith(prefix),
    );
    if (filteredColumns.length === 0) {
      throw new coda.UserVisibleError(
        `No columns start with prefix "${prefix}" in the selected table.`,
      );
    }
    // Build a simple schema where each filtered column is treated as a string.
    const properties: coda.ObjectSchemaProperties = {};
    filteredColumns.forEach((col) => {
      // Remove the prefix from the displayed name.
      let displayName = col.name.substring(prefix.length).trim();
      if (!displayName) {
        displayName = col.name;
      }
      properties[col.id] = {
        type: coda.ValueType.String,
        description: displayName,
      };
    });
    const displayProperty = Object.keys(properties)[0];
    if (!displayProperty) {
      throw new coda.UserVisibleError(
        'No display column could be derived from the filtered columns.',
      );
    }
    return coda.makeObjectSchema({
      properties: properties,
      displayProperty,
    });
  },

  // The sync table formula itself uses three parameters:
  // • docId: the ID of the Coda document containing the original table.
  // • tableId: the ID of that table.
  // • prefix: the text prefix to filter the columns (e.g., "FBM ").
  // It then saves these into context.sync.dynamicUrl and fetches both the table’s rows
  // and metadata, returning only the rows with the filtered columns.
  formula: {
    name: 'SyncFilteredData',
    description: 'Sync rows from the selected Coda table filtering by prefix',
    examples: [
      {
        params: ['doc_abc123', 'grid-my-table', 'FBM '],
        result: [{ 'c-tuVxYz': 'Value 1', 'c-aBcDeF': 'Value 2' }],
      },
      {
        params: ['doc_abc123', 'grid-my-table', 'Sales '],
        result: [{ 'c-salesRegion': 'West', 'c-salesRep': 'Taylor' }],
      },
    ],
    parameters: [
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: 'docId',
        description: 'The ID of the Coda doc containing the source table',
      }),
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: 'tableId',
        description: 'The ID of the source table',
      }),
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: 'prefix',
        description: "The column prefix to filter by (e.g., 'FBM ')",
      }),
    ],
    // In this example, we assume the cell values are strings.
    execute: async function ([docId, tableId, prefix], context): Promise<any> {
      // Save the configuration for subsequent sync calls.
      context.sync.dynamicUrl = JSON.stringify({ docId, tableId, prefix });

      // Fetch the rows from the source table.
      const rowsUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}/rows?useColumnNames=false`;
      const response = await context.fetcher.fetch({
        method: 'GET',
        url: rowsUrl,
        headers: { Authorization: `Bearer ${context.authenticationName}` },
      });
      const rows =
        (
          response.body as {
            items?: Array<{ values?: Record<string, unknown> }>;
          }
        ).items ?? [];

      // Fetch the table metadata so we can know which columns to include.
      const tableUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}`;
      const tableResponse = await context.fetcher.fetch({
        method: 'GET',
        url: tableUrl,
        headers: { Authorization: `Bearer ${context.authenticationName}` },
      });
      const tableInfo = tableResponse.body as {
        columns?: Array<{ id: string; name: string }>;
      };
      const filteredColumns = (tableInfo.columns ?? []).filter((col) =>
        col.name.startsWith(prefix),
      );

      // Process each row so that only the values from the filtered columns are returned.
      const result = rows.map((row) => {
        const rowValues = row.values ?? {};
        const newRow: Record<string, unknown> = {};
        filteredColumns.forEach((col) => {
          newRow[col.id] = rowValues[col.id] ?? null;
        });
        return newRow;
      });
      return { result };
    },
  },
});
