import * as coda from "@codahq/packs-sdk";
export const pack = coda.newPack();

// Set up user authentication for the Coda API.
// (For example, using a Header Bearer Token; adjust as needed.)
pack.setUserAuthentication({
  type: coda.AuthenticationType.HeaderBearerToken,
  instructionsUrl: "https://coda.io",
});

// Allow network requests to Coda's API.
pack.addNetworkDomain("coda.io");

// This dynamic sync table will let the user supply (via the sync table’s settings)
// the doc ID, table ID, and the column prefix. It will then fetch the source table’s
// metadata/rows via the Coda API and return a new set of rows that include only
// the columns whose names start with the given prefix.
pack.addDynamicSyncTable({
  name: "FilteredTableSync",
  description: "Syncs rows from a selected Coda table showing only columns with a given prefix.",
  identityName: "FilteredRow",

  // listDynamicUrls is used to present the available “dataset” to the user.
  // In our case, once the user has provided a doc ID, table ID, and prefix,
  // we pack those values into a JSON string.
  listDynamicUrls: async function (context) {
    let docId = (context.sync as any)?.docId;
    let tableId = (context.sync as any)?.tableId;
    let prefix = (context.sync as any)?.prefix;
    if (!docId || !tableId || !prefix) {
      // No configuration provided yet.
      return [];
    }
    let dynamicUrl = JSON.stringify({ docId, tableId, prefix });
    return [{ display: "Filtered Data", value: dynamicUrl }];
  },

  getName: async function (context) {
    return "Filtered Data";
  },

  getDisplayUrl: async function (context) {
    return "Filtered Data";
  },

  // getSchema builds a row schema that only includes the columns whose names start
  // with the given prefix. It uses the Coda API (with your authenticated token)
  // to fetch table metadata.
  getSchema: async function (context) {
    let config: { docId: string; tableId: string; prefix: string };
    try {
      config = JSON.parse(context.sync.dynamicUrl);
    } catch (e) {
      throw new coda.UserVisibleError("Invalid configuration. Please reconfigure.");
    }
    let { docId, tableId, prefix } = config;
    let tableUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}`;
    let tableResp = await context.fetcher.fetch({
      method: "GET",
      url: tableUrl,
      headers: { Authorization: `Bearer ${context.authenticationName}` },
    });
    let tableInfo = tableResp.body;
    let filteredColumns = tableInfo.columns.filter((col: any) =>
      col.name.startsWith(prefix)
    );
    if (filteredColumns.length === 0) {
      throw new coda.UserVisibleError(`No columns start with prefix "${prefix}" in the selected table.`);
    }
    // Build a simple schema where each filtered column is treated as a string.
    let properties: coda.ObjectSchemaProperties = {};
    filteredColumns.forEach((col: any) => {
      // Remove the prefix from the displayed name.
      let displayName = col.name.substring(prefix.length).trim();
      if (!displayName) {
        displayName = col.name;
      }
      properties[col.id] = { type: coda.ValueType.String, description: displayName };
    });
    return coda.makeObjectSchema({
      properties: properties,
      displayProperty: Object.keys(properties)[0],
    });
  },

  // The sync table formula itself uses three parameters:
  // • docId: the ID of the Coda document containing the original table.
  // • tableId: the ID of that table.
  // • prefix: the text prefix to filter the columns (e.g., "FBM ").
  // It then saves these into context.sync.dynamicUrl and fetches both the table’s rows
  // and metadata, returning only the rows with the filtered columns.
  formula: {
    name: "SyncFilteredData",
    description: "Sync rows from the selected Coda table filtering by prefix",
    parameters: [
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: "docId",
        description: "The ID of the Coda doc containing the source table",
      }),
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: "tableId",
        description: "The ID of the source table",
      }),
      coda.makeParameter({
        type: coda.ParameterType.String,
        name: "prefix",
        description: "The column prefix to filter by (e.g., 'FBM ')",
      }),
    ],
    // In this example, we assume the cell values are strings.
    execute: async function ([docId, tableId, prefix], context) {
      // Save the configuration for subsequent sync calls.
      context.sync.dynamicUrl = JSON.stringify({ docId, tableId, prefix });
      
      // Fetch the rows from the source table.
      let rowsUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}/rows?useColumnNames=false`;
      let response = await context.fetcher.fetch({
        method: "GET",
        url: rowsUrl,
        headers: { Authorization: `Bearer ${context.authenticationName}` },
      });
      let rows = response.body.items;

      // Fetch the table metadata so we can know which columns to include.
      let tableUrl = `https://coda.io/apis/v1beta1/docs/${docId}/tables/${tableId}`;
      let tableResponse = await context.fetcher.fetch({
        method: "GET",
        url: tableUrl,
        headers: { Authorization: `Bearer ${context.authenticationName}` },
      });
      let tableInfo = tableResponse.body;
      let filteredColumns = tableInfo.columns.filter((col: any) =>
        col.name.startsWith(prefix)
      );

      // Process each row so that only the values from the filtered columns are returned.
      let result = rows.map((row: any) => {
        let newRow: any = {};
        filteredColumns.forEach((col: any) => {
          newRow[col.id] = row.values[col.id] ?? null;
        });
        return newRow;
      });
      // (Optionally handle pagination using a continuation token.)
      return { result, continuation: null };
    },
  },
});