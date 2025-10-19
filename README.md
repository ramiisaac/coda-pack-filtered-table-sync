# Coda Filtered Table Sync Pack

A powerful Coda Pack that enables you to create filtered views of existing Coda tables by syncing only columns that match a specified prefix. This is particularly useful for creating focused dashboards, reports, or views that display only relevant columns from larger datasets.

## Features

- **Column Filtering**: Sync only columns that start with a specific prefix
- **Dynamic Configuration**: Configure source document, table, and prefix through the sync table interface
- **Real-time Sync**: Automatically updates when the source table changes
- **Cross-Document Support**: Sync from tables in different Coda documents
- **Flexible Naming**: Removes prefix from column names in the filtered view for cleaner presentation

## Use Cases

- **Department Views**: Filter tables to show only columns relevant to specific departments (e.g., "Sales_", "Marketing_")
- **Report Generation**: Create focused reports with only essential columns
- **Data Privacy**: Share filtered views that exclude sensitive columns
- **Dashboard Creation**: Build clean dashboards with only relevant metrics
- **Multi-team Collaboration**: Allow teams to focus on their specific data columns

## Setup

### 1. Authentication

This pack requires a Coda API token to access your documents:

1. Go to [Coda Account Settings](https://coda.io/account)
2. Generate a new API token
3. Copy the token
4. When installing the pack, enter your API token when prompted

### 2. Installation

1. In your Coda document, click on "Packs" in the left sidebar
2. Search for "Filtered Table Sync" or install this pack
3. Click "Install"
4. Enter your Coda API token for authentication

## Usage

### Setting Up a Filtered Sync Table

1. **Add the Sync Table**:
   - In your document, click "+ Add" → "Table" → "Sync Table"
   - Select "Filtered Table Sync" from the available packs
   - Choose "FilteredTableSync"

2. **Configure the Sync**:
   - **Document ID**: The ID of the Coda document containing your source table
     - Found in the URL: `https://coda.io/d/[DOCUMENT_ID]/...`
   - **Table ID**: The ID of the source table
     - Found in the table URL or via the Coda API
   - **Prefix**: The text prefix to filter columns by (e.g., "Sales_", "FBM ", "Team_")

3. **Sync the Data**:
   - Click "Sync now" to pull the filtered data
   - The table will show only columns whose names start with your specified prefix
   - Column names will have the prefix removed for cleaner display

### Finding Document and Table IDs

#### Document ID

- Open your source document in Coda
- Look at the URL: `https://coda.io/d/DOCUMENT_ID/...`
- Copy the alphanumeric string after `/d/`

#### Table ID

- Right-click on your table and select "Copy link"
- The URL will be: `https://coda.io/d/DOCUMENT_ID/TABLE_NAME-TABLE_ID`
- The table ID is the alphanumeric string after the last hyphen

Alternatively, you can use the Coda API to list tables in a document.

## Examples

### Example 1: Sales Dashboard

If you have a table with columns like:

- `Sales_Revenue`
- `Sales_Leads`
- `Sales_Conversions`
- `Marketing_Spend`
- `Marketing_Impressions`

Using prefix `"Sales_"` will create a filtered view with:

- `Revenue` (prefix removed)
- `Leads`
- `Conversions`

### Example 2: Team-Specific Views

For a project management table with columns:

- `Frontend_Tasks`
- `Frontend_Bugs`
- `Backend_Tasks`
- `Backend_Performance`
- `QA_TestCases`

Using prefix `"Frontend_"` creates a frontend team view with:

- `Tasks`
- `Bugs`

### Example 3: Department Reports

Filter financial data by department:

- `Finance_Budget`
- `Finance_Expenses`
- `HR_Costs`
- `IT_Infrastructure`

Use `"Finance_"` to create finance-only reports.

## Configuration Parameters

### SyncFilteredData Formula Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `docId` | String | Yes | The ID of the Coda document containing the source table |
| `tableId` | String | Yes | The ID of the source table to filter |
| `prefix` | String | Yes | The column prefix to filter by (case-sensitive) |

## Error Handling

The pack includes comprehensive error handling for common scenarios:

- **Invalid Configuration**: Clear error messages when document/table IDs are incorrect
- **No Matching Columns**: Error message when no columns match the specified prefix
- **Authentication Issues**: Guidance when API token is invalid or expired
- **Network Errors**: Graceful handling of connectivity issues

## Limitations

- **Column Types**: All filtered columns are treated as strings in the sync table
- **API Rate Limits**: Subject to Coda API rate limits
- **Permissions**: You must have read access to the source document
- **Case Sensitivity**: Prefix matching is case-sensitive

## Best Practices

1. **Use Descriptive Prefixes**: Choose clear, consistent prefixes for your column naming convention
2. **Document Your Schema**: Keep track of which prefixes you use across your organization
3. **Regular Syncing**: Set up regular sync schedules for frequently changing data
4. **Test Configuration**: Always test with a small table first to verify your document/table IDs
5. **Security**: Only share API tokens with trusted users and rotate them regularly

## Troubleshooting

### Common Issues

**"Invalid configuration" Error**:

- Verify your document ID and table ID are correct
- Ensure you have access to the source document
- Check that your API token is valid

**"No columns start with prefix" Error**:

- Verify the prefix spelling and case
- Check that columns in your source table actually use this prefix
- Ensure there are no extra spaces in your prefix

**Authentication Errors**:

- Generate a new API token from your Coda account settings
- Make sure the token has appropriate permissions
- Re-enter the token in the pack authentication

**Sync Failures**:

- Check your internet connection
- Verify the source table still exists
- Ensure you still have access to the source document

## Support

For issues or questions:

- Check the [Coda API documentation](https://coda.io/developers/apis/v1)
- Review your API token permissions
- Verify document and table accessibility

## Version History

- **1.0.0**: Initial release with basic column filtering functionality

## Author

Created by **Rami Isaac**  
GitHub: [github.com/ramiisaac](https://github.com/ramiisaac)

## License

ISC License
