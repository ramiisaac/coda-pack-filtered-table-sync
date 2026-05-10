# Filtered Table Sync

Filtered Table Sync is a Coda pack for syncing rows from an existing Coda table while keeping only columns whose names start with a chosen prefix. It is intended for internal Coda-to-Coda filtering workflows.

## Overview

- Purpose: Create a dynamic sync table that mirrors a source Coda table with prefix-based column filtering.
- Inputs: A selected source definition encoded as `docId/tableId/prefix`, `docId|tableId|prefix`, JSON, or a Coda table URL plus prefix.
- Outputs: Rows containing only the source columns that match the prefix.
- Audience: Coda users who need derived sync tables without exposing every source column.

## Requirements

- Account(s): Coda account with access to the source doc and table.
- Credentials: Coda API bearer token.
- External setup: Identify the source doc ID and table ID before configuring the sync.
- Limits: Results depend on the source table schema and the user’s Coda API access.

## Installation

1. Install the pack in a Coda doc.
2. Connect a Coda API bearer token.
3. Add the `FilteredTableSync` dynamic sync table.
4. In the source picker search box, enter one of:
   - `docId/tableId/prefix`
   - `docId|tableId|prefix`
   - `https://coda.io/apis/v1/docs/docId/tables/tableId|prefix`
5. Select the generated source.

## Authentication

This pack authenticates to the Coda API with a bearer token.

- Method: Header bearer token.
- Required scopes or permissions: Permission to read the source doc and table through the Coda API.
- Where credentials are entered in Coda: In the pack account connection prompt.

## Tables

| Name                | Identity           | Description                                                    | Key columns                                     | Notes                                                                      |
| ------------------- | ------------------ | -------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| `FilteredTableSync` | Derived row object | Syncs source rows while retaining only prefix-matched columns. | First matched column becomes the display column | Dynamic schema; column set changes with the chosen prefix and source table |

## Columns

| Name                          | Type | Description                                                                   | Source                                       |
| ----------------------------- | ---- | ----------------------------------------------------------------------------- | -------------------------------------------- |
| Prefix-matched source columns | Text | Only source columns whose names start with the configured prefix are included | Source Coda table columns filtered by prefix |

## Example usage

### Sync only prefixed business columns

1. Add the `FilteredTableSync` table.
2. In the source picker, search for `doc_abc123/grid-my-table/FBM `.
3. Select the generated source.
4. Review the synced rows containing only columns whose names start with that prefix.

## Limitations

- The schema is dynamic and depends entirely on the current source table metadata.
- Only columns with names that start with the configured prefix are included.
- Returned values are treated as strings in the generated schema.

## Troubleshooting

| Problem              | Likely cause                              | Resolution                                  |
| -------------------- | ----------------------------------------- | ------------------------------------------- |
| No columns appear    | No source column names matched the prefix | Verify the prefix and source table metadata |
| Sync fails           | Invalid doc ID or table ID                | Recheck the source identifiers              |
| Authentication error | Missing or invalid Coda token             | Reconnect with a valid Coda API token       |

## Development notes

- Entry point: `pack.ts`
- Build: `pnpm run build`
- Lint: `pnpm run lint`
- Test: `pnpm run test`

## Repository

- Source: https://github.com/ramiisaac/coda-pack-filtered-table-sync
- Issue tracking: https://github.com/ramiisaac/coda-pack-filtered-table-sync/issues

## License

[MIT](LICENSE). Copyright (c) 2026 Rami Isaac.

## Author

Author: Rami Isaac <https://github.com/ramiisaac>

Last Edited: 2026-03-26
