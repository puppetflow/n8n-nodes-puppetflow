import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	compact,
	filenameFromDisposition,
	getResourceId,
	paginationParameters,
	puppetflowApiRequest,
	puppetflowApiRequestBinary,
	puppetflowPaginate,
	showFor,
	splitList,
	toItems,
	visibilityField,
} from '../../utils';
import { dataTableLocator, rowFilterParameters, rowFilters, workspaceLocator } from '../common';

const RESOURCE = 'dataTable';

const EXPORT_CONTENT_TYPES: Record<string, string> = {
	csv: 'text/csv',
	json: 'application/json',
	xml: 'application/xml',
};

export const dataTableOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(RESOURCE),
		options: [
			{ name: 'Create', value: 'create', description: 'Create a data table', action: 'Create a data table' },
			{ name: 'Delete', value: 'delete', description: 'Delete a data table and its rows', action: 'Delete a data table' },
			{
				name: 'Export',
				value: 'export',
				description: 'Download the rows of a data table as a CSV, JSON or XML file',
				action: 'Export a data table',
			},
			{ name: 'Get', value: 'get', description: 'Get a data table with its columns', action: 'Get a data table' },
			{ name: 'Get Many', value: 'getMany', description: 'List the data tables of a workspace', action: 'Get many data tables' },
			{ name: 'Update', value: 'update', description: 'Update a data table', action: 'Update a data table' },
		],
		default: 'export',
	},
];

const tableFields: INodeProperties[] = [
	{ displayName: 'Description', name: 'description', type: 'string', default: '', typeOptions: { rows: 3 } },
	{ displayName: 'Group', name: 'group', type: 'string', default: '', description: 'Group the table is listed under' },
	{ displayName: 'Owner User ID', name: 'user_id', type: 'string', default: '', description: 'ID of the member owning the table' },
	{ displayName: 'Team ID', name: 'team_id', type: 'string', default: '', description: 'Team sharing the table, used with the Team visibility' },
	visibilityField,
];

export const dataTableParameters: INodeProperties[] = [
	workspaceLocator(RESOURCE, ['getMany', 'create']),
	dataTableLocator(RESOURCE, ['get', 'update', 'delete', 'export']),
	{
		displayName: 'Format',
		name: 'exportFormat',
		type: 'options',
		default: 'csv',
		options: [
			{ name: 'CSV', value: 'csv' },
			{ name: 'JSON', value: 'json' },
			{ name: 'XML', value: 'xml' },
		],
		displayOptions: showFor(RESOURCE, ['export']),
	},
	{
		displayName: 'Put Output File in Field',
		name: 'binaryProperty',
		type: 'string',
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: showFor(RESOURCE, ['export']),
	},
	...rowFilterParameters(RESOURCE, ['export']),
	{
		displayName: 'Options',
		name: 'exportOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(RESOURCE, ['export']),
		options: [
			{
				displayName: 'File Name',
				name: 'fileName',
				type: 'string',
				default: '',
				description: 'Name of the output file. Defaults to the name sent by Puppetflow.',
			},
			{
				displayName: 'Row IDs',
				name: 'rowIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. 12, 15, 42',
				description: 'Comma-separated row IDs to export (up to 1000). Combined with the filters.',
			},
		],
	},
	{
		displayName: 'Name',
		name: 'tableName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'tableAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['create']),
		options: tableFields,
	},
	{
		displayName: 'Update Fields',
		name: 'tableUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['update']),
		options: [{ displayName: 'Name', name: 'name', type: 'string', default: '' }, ...tableFields],
	},
	{
		displayName: 'Filters',
		name: 'tableFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(RESOURCE, ['getMany']),
		options: [
			{ displayName: 'Group', name: 'group', type: 'string', default: '' },
			{ displayName: 'Search', name: 'search', type: 'string', default: '', description: 'Matches the name, description or group' },
			visibilityField,
		],
	},
	...paginationParameters(RESOURCE, ['getMany']),
];

export async function executeDataTableOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const workspacePath = () =>
		`/workspaces/${encodeURIComponent(getResourceId(this.getNodeParameter('workspace', itemIndex)))}/data-tables`;
	const tablePath = () =>
		`/data-tables/${encodeURIComponent(getResourceId(this.getNodeParameter('dataTable', itemIndex)))}`;

	switch (operation) {
		case 'getMany': {
			const filters = this.getNodeParameter('tableFilters', itemIndex, {}) as IDataObject;
			return toItems(await puppetflowPaginate.call(this, workspacePath(), compact(filters), itemIndex), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', tablePath()), itemIndex);
		case 'create': {
			const fields = this.getNodeParameter('tableAdditionalFields', itemIndex, {}) as IDataObject;
			const body = compact({ ...fields, name: this.getNodeParameter('tableName', itemIndex) as string });
			return toItems(await puppetflowApiRequest.call(this, 'POST', workspacePath(), body), itemIndex);
		}
		case 'update': {
			const fields = this.getNodeParameter('tableUpdateFields', itemIndex, {}) as IDataObject;
			const body = compact(fields, ['description', 'group', 'team_id']);
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', tablePath(), body), itemIndex);
		}
		case 'delete':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', tablePath()), itemIndex);
		case 'export':
			return exportDataTable.call(this, itemIndex);
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

async function exportDataTable(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const tableId = getResourceId(this.getNodeParameter('dataTable', itemIndex));
	const format = this.getNodeParameter('exportFormat', itemIndex, 'csv') as string;
	const binaryProperty = this.getNodeParameter('binaryProperty', itemIndex, 'data') as string;
	const options = this.getNodeParameter('exportOptions', itemIndex, {}) as { fileName?: string; rowIds?: string };
	const rowIds = splitList(options.rowIds).map(Number);

	if (rowIds.some((id) => !Number.isInteger(id) || id < 1)) {
		throw new NodeOperationError(this.getNode(), 'Row IDs must be positive integers', { itemIndex });
	}

	const response = await puppetflowApiRequestBinary.call(this, `/data-tables/${encodeURIComponent(tableId)}/export`, {
		format,
		...rowFilters(this, itemIndex),
		ids: rowIds.length > 0 ? rowIds : undefined,
	});
	const fileName = options.fileName?.trim()
		|| filenameFromDisposition(response.headers?.['content-disposition'])
		|| `data-table.${format}`;
	const contentType = String(response.headers?.['content-type'] || EXPORT_CONTENT_TYPES[format]).split(';')[0];
	const binaryData = await this.helpers.prepareBinaryData(Buffer.from(response.body), fileName, contentType);

	return [{
		json: {
			data_table_id: tableId,
			format,
			file_name: fileName,
			size: response.body.byteLength,
		},
		binary: { [binaryProperty]: binaryData },
		pairedItem: itemIndex,
	}];
}
