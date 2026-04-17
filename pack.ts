import * as coda from '@codahq/packs-sdk';

export const pack = coda.newPack();

const CodaApiBaseUrl = 'https://coda.io/apis/v1';
const DynamicUrlPrefix = 'coda-filtered://table';

type FilterConfig = {
  docId: string;
  tableId: string;
  prefix: string;
};

type CodaColumn = {
  id: string;
  name: string;
};

type CodaRow = {
  id: string;
  values?: Record<string, unknown>;
};

pack.setUserAuthentication({
  type: coda.AuthenticationType.HeaderBearerToken,
  instructionsUrl: 'https://coda.io/developers/apis/v1',
});

pack.addNetworkDomain('coda.io');

function encodeFilterConfig(config: FilterConfig): string {
  return coda.withQueryParams(DynamicUrlPrefix, config);
}

function parseFilterConfig(value?: string): FilterConfig {
  if (!value) {
    throw new coda.UserVisibleError(
      'Select a source table by searching for "docId/tableId/prefix".',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new coda.UserVisibleError(
      'Invalid source selection. Search for "docId/tableId/prefix" and pick the generated option.',
    );
  }

  if (parsed.protocol !== 'coda-filtered:' || parsed.hostname !== 'table') {
    throw new coda.UserVisibleError(
      'Invalid source selection. Search for "docId/tableId/prefix" and pick the generated option.',
    );
  }

  const docId = parsed.searchParams.get('docId') || '';
  const tableId = parsed.searchParams.get('tableId') || '';
  const prefix = parsed.searchParams.get('prefix') || '';

  if (!docId || !tableId || !prefix) {
    throw new coda.UserVisibleError(
      'The selected source is incomplete. Provide docId, tableId, and prefix.',
    );
  }

  return { docId, tableId, prefix };
}

function parseSearchInput(search?: string): FilterConfig | undefined {
  const input = (search || '').trim();
  if (!input) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(input) as Partial<FilterConfig>;
    if (parsed.docId && parsed.tableId && parsed.prefix) {
      return {
        docId: parsed.docId.trim(),
        tableId: parsed.tableId.trim(),
        prefix: parsed.prefix,
      };
    }
  } catch {
    // Fall through to delimiter-based parsing.
  }

  const slashParts = input.split('/');
  if (slashParts.length >= 3) {
    const [docId, tableId, ...prefixParts] = slashParts;
    const prefix = prefixParts.join('/').trim();
    if (docId.trim() && tableId.trim() && prefix) {
      return {
        docId: docId.trim(),
        tableId: tableId.trim(),
        prefix,
      };
    }
  }

  const pipeParts = input.split('|');
  if (pipeParts.length >= 3) {
    const [docId, tableId, ...prefixParts] = pipeParts;
    const prefix = prefixParts.join('|').trim();
    if (docId.trim() && tableId.trim() && prefix) {
      return {
        docId: docId.trim(),
        tableId: tableId.trim(),
        prefix,
      };
    }
  }

  const sourceWithPrefix = input.match(/^(https?:\/\/\S+)\s*\|\s*(.+)$/);
  if (sourceWithPrefix) {
    const [, sourceUrl, prefix] = sourceWithPrefix;
    const parsedFromUrl = parseTableUrl(sourceUrl.trim());
    if (parsedFromUrl && prefix.trim()) {
      return {
        ...parsedFromUrl,
        prefix: prefix,
      };
    }
  }

  return undefined;
}

function parseTableUrl(url: string): Omit<FilterConfig, 'prefix'> | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }

  const apiMatch = parsed.pathname.match(
    /^\/apis\/v1\/docs\/([^/]+)\/tables\/([^/?#]+)/,
  );
  if (apiMatch) {
    return {
      docId: decodeURIComponent(apiMatch[1]),
      tableId: decodeURIComponent(apiMatch[2]),
    };
  }

  const hashTableIdMatch = parsed.hash.match(/table-([A-Za-z0-9_-]+)/);
  const pathnameDocIdMatch = parsed.pathname.match(/^\/d\/([^/]+)/);
  if (hashTableIdMatch && pathnameDocIdMatch) {
    return {
      docId: decodeURIComponent(pathnameDocIdMatch[1]),
      tableId: `table-${hashTableIdMatch[1]}`,
    };
  }

  return undefined;
}

function getTableMetadataUrl(config: FilterConfig): string {
  return `${CodaApiBaseUrl}/docs/${config.docId}/tables/${config.tableId}`;
}

function getColumnsUrl(config: FilterConfig, pageToken?: string): string {
  return coda.withQueryParams(
    `${CodaApiBaseUrl}/docs/${config.docId}/tables/${config.tableId}/columns`,
    pageToken ? { pageToken } : {},
  );
}

function getRowsUrl(config: FilterConfig, pageToken?: string): string {
  return coda.withQueryParams(
    `${CodaApiBaseUrl}/docs/${config.docId}/tables/${config.tableId}/rows`,
    {
      useColumnNames: 'false',
      valueFormat: 'simple',
      pageToken,
    },
  );
}

async function fetchAllColumns(
  context: coda.ExecutionContext,
  config: FilterConfig,
): Promise<CodaColumn[]> {
  const columns: CodaColumn[] = [];
  let nextPageToken: string | undefined;

  try {
    do {
      const response = await context.fetcher.fetch({
        method: 'GET',
        url: getColumnsUrl(config, nextPageToken),
        cacheTtlSecs: 0,
      });

      const body = response.body as {
        items?: CodaColumn[];
        nextPageToken?: string;
      };

      columns.push(...(body.items || []));
      nextPageToken = body.nextPageToken;
    } while (nextPageToken);
  } catch (error) {
    if (coda.StatusCodeError.isStatusCodeError(error)) {
      throw new coda.UserVisibleError(
        `Could not fetch columns for table "${config.tableId}" in doc "${config.docId}". ` +
          'Please check that the document ID and table ID are correct and that you have access.',
      );
    }
    throw error;
  }

  return columns;
}

async function fetchTableName(
  context: coda.ExecutionContext,
  config: FilterConfig,
): Promise<string> {
  try {
    const response = await context.fetcher.fetch({
      method: 'GET',
      url: getTableMetadataUrl(config),
      cacheTtlSecs: 0,
    });

    const body = response.body as { name?: string };
    return body.name || config.tableId;
  } catch (error) {
    if (coda.StatusCodeError.isStatusCodeError(error)) {
      throw new coda.UserVisibleError(
        `Could not find table "${config.tableId}" in doc "${config.docId}". ` +
          'Please check that the document ID and table ID are correct and that you have access.',
      );
    }
    throw error;
  }
}

function getFilteredColumns(
  columns: CodaColumn[],
  prefix: string,
): CodaColumn[] {
  return columns.filter((column) => column.name.startsWith(prefix));
}

function makeColumnLabel(column: CodaColumn, prefix: string): string {
  const trimmed = column.name.slice(prefix.length).trim();
  return trimmed || column.name;
}

function buildSchema(columns: CodaColumn[], prefix: string) {
  const filteredColumns = getFilteredColumns(columns, prefix);
  if (!filteredColumns.length) {
    throw new coda.UserVisibleError(
      `No columns start with prefix "${prefix}" in the selected table.`,
    );
  }

  const properties: coda.ObjectSchemaProperties = {
    rowId: {
      type: coda.ValueType.String,
      required: true,
      description: 'The source Coda row ID.',
    },
  };

  for (const column of filteredColumns) {
    properties[column.id] = {
      type: coda.ValueType.String,
      displayName: makeColumnLabel(column, prefix),
      description: column.name,
    };
  }

  const firstFilteredColumn = filteredColumns[0]?.id;

  return coda.makeObjectSchema({
    properties,
    idProperty: 'rowId',
    displayProperty: firstFilteredColumn || 'rowId',
    featuredProperties: firstFilteredColumn ? [firstFilteredColumn] : ['rowId'],
  });
}

pack.addDynamicSyncTable({
  name: 'FilteredTableSync',
  description:
    'Syncs rows from a selected Coda table showing only columns with a given prefix.',
  identityName: 'FilteredRow',

  listDynamicUrls: async function () {
    return [];
  },

  searchDynamicUrls: async function (_context, search) {
    const config = parseSearchInput(search);
    if (!config) {
      return [];
    }

    return [
      {
        display: `${config.docId} / ${config.tableId} / ${config.prefix}`,
        value: encodeFilterConfig(config),
      },
    ];
  },

  getName: async function (context) {
    const config = parseFilterConfig(context.sync.dynamicUrl);
    const tableName = await fetchTableName(context, config);
    return `${tableName} (${config.prefix})`;
  },

  getDisplayUrl: async function (context) {
    const config = parseFilterConfig(context.sync.dynamicUrl);
    return getTableMetadataUrl(config);
  },

  getSchema: async function (context) {
    const config = parseFilterConfig(context.sync.dynamicUrl);
    const columns = await fetchAllColumns(context, config);
    return buildSchema(columns, config.prefix);
  },

  formula: {
    name: 'SyncFilteredData',
    description: 'Sync rows from the selected Coda table filtering by prefix',
    parameters: [],
    execute: async function (_params, context) {
      const config = parseFilterConfig(context.sync.dynamicUrl);
      const columns = await fetchAllColumns(context, config);
      const filteredColumns = getFilteredColumns(columns, config.prefix);

      if (!filteredColumns.length) {
        throw new coda.UserVisibleError(
          `No columns start with prefix "${config.prefix}" in the selected table.`,
        );
      }

      const response = await context.fetcher.fetch({
        method: 'GET',
        url: getRowsUrl(
          config,
          context.sync.continuation?.nextPageToken as string | undefined,
        ),
        cacheTtlSecs: 0,
      });

      const body = response.body as {
        items?: CodaRow[];
        nextPageToken?: string;
      };

      // Map each API row to a schema-shaped row. The dynamic schema defines
      // every filtered column as an optional string property, so missing or
      // null source values are emitted as `undefined` (the schema's "absent"
      // representation) rather than `null`, which the SDK's
      // ObjectSchemaDefinitionType does not accept.
      const result = (body.items || []).map((row) => {
        const values = row.values || {};
        const mappedRow: Record<string, string | undefined> = {
          rowId: row.id,
        };

        for (const column of filteredColumns) {
          const value = values[column.id];
          mappedRow[column.id] =
            value === undefined || value === null ? undefined : String(value);
        }

        return mappedRow;
      });

      return {
        result,
        continuation: body.nextPageToken
          ? { nextPageToken: body.nextPageToken }
          : undefined,
      };
    },
  },
});
