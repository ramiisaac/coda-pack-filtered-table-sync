import { expect } from 'chai';
import sinon from 'sinon';
import { pack } from '../pack';
import type {
  ArraySchema,
  GenericDynamicSyncTable,
  GenericObjectSchema,
  SyncTable,
} from '@codahq/packs-sdk';
import {
  executeSyncFormulaFromPackDef,
  newJsonFetchResponse,
  newMockSyncExecutionContext,
} from '@codahq/packs-sdk/dist/development';

function isDynamicSyncTable(
  syncTable: SyncTable,
): syncTable is GenericDynamicSyncTable {
  return 'isDynamic' in syncTable;
}

function getDynamicSyncTable(): GenericDynamicSyncTable {
  const table = pack.syncTables[0];
  if (!isDynamicSyncTable(table)) {
    throw new Error('Expected a dynamic sync table');
  }
  return table;
}

type FilteredRowArraySchema = ArraySchema<GenericObjectSchema>;

interface SearchResultRow {
  display: string;
  value: string;
}

const dynamicUrl =
  'coda-filtered://table?docId=doc-abc123&tableId=table-xyz789&prefix=FBM%20';

describe('FilteredTableSync Pack', () => {
  let context: ReturnType<typeof newMockSyncExecutionContext>;

  beforeEach(() => {
    context = newMockSyncExecutionContext();
    context.sync = {
      ...context.sync,
      dynamicUrl,
    };
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('SyncFilteredData formula', () => {
    it('should fetch rows and return only columns matching the prefix', async () => {
      const columnsResponse = {
        items: [
          { id: 'c-1', name: 'FBM Revenue' },
          { id: 'c-2', name: 'FBM Cost' },
          { id: 'c-3', name: 'Other Column' },
          { id: 'c-4', name: 'FBM Profit' },
        ],
      };

      const rowsResponse = {
        items: [
          {
            id: 'row-1',
            values: {
              'c-1': '1000',
              'c-2': '500',
              'c-3': 'ignore-me',
              'c-4': '500',
            },
          },
          {
            id: 'row-2',
            values: {
              'c-1': '2000',
              'c-2': '800',
              'c-3': 'also-ignore',
              'c-4': '1200',
            },
          },
        ],
      };

      context.fetcher.fetch
        .onFirstCall()
        .resolves(newJsonFetchResponse(columnsResponse, 200))
        .onSecondCall()
        .resolves(newJsonFetchResponse(rowsResponse, 200));

      const result = await executeSyncFormulaFromPackDef(
        pack,
        'FilteredTableSync',
        [],
        context,
      );

      expect(result).to.have.lengthOf(2);
      expect(result[0]).to.include({
        rowId: 'row-1',
        'c-1': '1000',
        'c-2': '500',
        'c-4': '500',
      });
      expect(result[0]).to.not.have.property('c-3');
      expect(result[1]).to.include({
        rowId: 'row-2',
        'c-1': '2000',
        'c-2': '800',
        'c-4': '1200',
      });
    });

    it('should handle rows with missing values for filtered columns', async () => {
      const columnsResponse = {
        items: [
          { id: 'c-1', name: 'FBM Revenue' },
          { id: 'c-2', name: 'FBM Cost' },
        ],
      };

      const rowsResponse = {
        items: [{ id: 'row-1', values: { 'c-1': '1000' } }],
      };

      context.fetcher.fetch
        .onFirstCall()
        .resolves(newJsonFetchResponse(columnsResponse, 200))
        .onSecondCall()
        .resolves(newJsonFetchResponse(rowsResponse, 200));

      const result = await executeSyncFormulaFromPackDef(
        pack,
        'FilteredTableSync',
        [],
        context,
      );

      // Missing source values are mapped to `undefined` to match the dynamic
      // schema's optional string property type. The SDK's
      // ObjectSchemaDefinitionType does not accept `null` for string props,
      // so emitting `undefined` is the schema-correct representation.
      expect(result[0]).to.deep.include({
        rowId: 'row-1',
        'c-1': '1000',
      });
      expect(result[0]).to.have.property('c-2', undefined);
    });

    it('should return a continuation when the rows endpoint has a next page token', async () => {
      const columnsResponse = {
        items: [{ id: 'c-1', name: 'FBM Revenue' }],
      };

      const rowsResponse = {
        items: [{ id: 'row-1', values: { 'c-1': '1000' } }],
        nextPageToken: 'next-page',
      };

      context.fetcher.fetch
        .onFirstCall()
        .resolves(newJsonFetchResponse(columnsResponse, 200))
        .onSecondCall()
        .resolves(newJsonFetchResponse(rowsResponse, 200));

      const syncTable = getDynamicSyncTable();
      const result = await syncTable.getter.execute([], context);

      expect(result.result).to.have.lengthOf(1);
      expect(result.continuation).to.deep.equal({ nextPageToken: 'next-page' });
    });

    it('should construct the Coda API URLs without manual auth headers', async () => {
      const columnsResponse = {
        items: [{ id: 'c-1', name: 'FBM Name' }],
      };

      const rowsResponse = {
        items: [{ id: 'row-1', values: { 'c-1': 'test' } }],
      };

      context.fetcher.fetch
        .onFirstCall()
        .resolves(newJsonFetchResponse(columnsResponse, 200))
        .onSecondCall()
        .resolves(newJsonFetchResponse(rowsResponse, 200));

      await executeSyncFormulaFromPackDef(
        pack,
        'FilteredTableSync',
        [],
        context,
      );

      const firstCall = context.fetcher.fetch.firstCall.args[0];
      const secondCall = context.fetcher.fetch.secondCall.args[0];

      expect(firstCall.url).to.equal(
        'https://coda.io/apis/v1/docs/doc-abc123/tables/table-xyz789/columns',
      );
      expect(secondCall.url).to.include(
        'https://coda.io/apis/v1/docs/doc-abc123/tables/table-xyz789/rows',
      );
      expect(secondCall.url).to.include('useColumnNames=false');
      expect(secondCall.headers).to.be.undefined;
    });
  });

  describe('Dynamic config helpers', () => {
    it('should build schema with a stable rowId and only prefix-matching columns', async () => {
      const columnsResponse = {
        items: [
          { id: 'c-1', name: 'FBM Revenue' },
          { id: 'c-2', name: 'Other Column' },
          { id: 'c-3', name: 'FBM Cost' },
        ],
      };

      context.fetcher.fetch.resolves(
        newJsonFetchResponse(columnsResponse, 200),
      );

      const syncTable = getDynamicSyncTable();
      const schema = (await syncTable.getSchema.execute(
        [undefined, undefined],
        context,
      )) as FilteredRowArraySchema;

      expect(schema).to.have.nested.property('items.properties.rowId');
      expect(schema).to.have.nested.property('items.properties.c-1');
      expect(schema).to.have.nested.property('items.properties.c-3');
      expect(schema).to.not.have.nested.property('items.properties.c-2');
      expect(schema.items.idProperty).to.equal('rowId');
    });

    it('should strip the prefix into display names', async () => {
      const columnsResponse = {
        items: [
          { id: 'c-1', name: 'FBM Revenue' },
          { id: 'c-2', name: 'FBM Cost' },
        ],
      };

      context.fetcher.fetch.resolves(
        newJsonFetchResponse(columnsResponse, 200),
      );

      const syncTable = getDynamicSyncTable();
      const schema = (await syncTable.getSchema.execute(
        [undefined, undefined],
        context,
      )) as FilteredRowArraySchema;

      expect(schema.items.properties['c-1'].displayName).to.equal('Revenue');
      expect(schema.items.properties['c-2'].displayName).to.equal('Cost');
    });

    it('should search dynamic urls from docId/tableId/prefix input', async () => {
      const syncTable = getDynamicSyncTable();
      const searchDynamicUrls = syncTable.searchDynamicUrls;
      if (!searchDynamicUrls) {
        throw new Error('Expected searchDynamicUrls to be defined');
      }
      const results = (await searchDynamicUrls.execute(
        ['doc-1/table-1/FBM ', undefined],
        context,
      )) as SearchResultRow[];

      expect(results).to.have.lengthOf(1);
      expect(results[0]).to.include({
        display: 'doc-1 / table-1 / FBM',
        value: 'coda-filtered://table?docId=doc-1&tableId=table-1&prefix=FBM',
      });
    });

    it('should search dynamic urls from a Coda API table url plus prefix', async () => {
      const syncTable = getDynamicSyncTable();
      const searchDynamicUrls = syncTable.searchDynamicUrls;
      if (!searchDynamicUrls) {
        throw new Error('Expected searchDynamicUrls to be defined');
      }
      const results = (await searchDynamicUrls.execute(
        ['https://coda.io/apis/v1/docs/doc-1/tables/table-1|FBM ', undefined],
        context,
      )) as SearchResultRow[];

      expect(results).to.have.lengthOf(1);
      expect(results[0]).to.include({
        display: 'doc-1 / table-1 / FBM',
        value: 'coda-filtered://table?docId=doc-1&tableId=table-1&prefix=FBM',
      });
    });

    it('should derive a display url from the selected source', async () => {
      const syncTable = getDynamicSyncTable();
      const displayUrl = await syncTable.getDisplayUrl.execute(
        [undefined, undefined],
        context,
      );

      expect(displayUrl).to.equal(
        'https://coda.io/apis/v1/docs/doc-abc123/tables/table-xyz789',
      );
    });
  });

  describe('Pack configuration', () => {
    it('should have the correct network domain', () => {
      expect((pack as { networkDomains?: string[] }).networkDomains).to.include(
        'coda.io',
      );
    });

    it('should use HeaderBearerToken authentication', () => {
      const authConfig = (pack as { defaultAuthentication?: { type?: string } })
        .defaultAuthentication;
      expect(authConfig).to.exist;
      expect(authConfig?.type).to.equal('HeaderBearerToken');
    });

    it('should have one dynamic sync table named FilteredTableSync', () => {
      expect(pack.syncTables).to.have.lengthOf(1);
      expect(pack.syncTables[0].name).to.equal('FilteredTableSync');
      expect(isDynamicSyncTable(pack.syncTables[0])).to.be.true;
    });

    it('should have no sync formula parameters because config comes from dynamicUrl', () => {
      const getter = pack.syncTables[0].getter;
      expect(getter.parameters).to.have.lengthOf(0);
    });

    it('should have identity name FilteredRow', () => {
      const syncTable = getDynamicSyncTable();
      expect(syncTable.identityName).to.equal('FilteredRow');
    });
  });
});
