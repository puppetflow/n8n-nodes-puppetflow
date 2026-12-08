import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	ResourceMapperValue,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	compact,
	getResourceId,
	paginationParameters,
	parseJsonParameter,
	puppetflowApiRequest,
	puppetflowPaginate,
	showFor,
	splitList,
	toItems,
} from '../../utils';
import { dataTableLocator, rowFilterParameters, rowFilters } from '../common';

const RESOURCE = 'dataTableRow';
const WRITE_OPERATIONS = ['insert', 'insertMany', 'update', 'updateMany', 'upsert'];
const BULK_INSERT_LIMIT = 1000;

export const dataTableRowOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(RESOURCE),
		options: [
			{
				name: 'Create or Update',
				value: 'upsert',
				description: 'Create a new record, or update the current one if it already exists (upsert)',
				action: 'Create or update a row',
			},
			{ name: 'Delete', value: 'delete', description: 'Delete a row by ID', action: 'Delete a row' },
			{
				name: 'Delete Many',
				value: 'deleteMany',
				description: 'Delete the rows matching filters or a list of IDs',
				action: 'Delete many rows',
			},
			{ name: 'Get', value: 'get', description: 'Get a row by ID', action: 'Get a row' },
			{ name: 'Get Many', value: 'getMany', description: 'List rows, optionally filtered and sorted', action: 'Get many rows' },
			{ name: 'Insert', value: 'insert', description: 'Insert one row per input item', action: 'Insert a row' },
			{
				name: 'Insert Many',
				value: 'insertMany',
				description: 'Insert every input item in bulk requests of up to 1000 rows',
				action: 'Insert many rows',
			},
			{ name: 'Update', value: 'update', description: 'Update a row by ID', action: 'Update a row' },
			{ name: 'Update Many', value: 'updateMany', description: 'Update the rows matching filters', action: 'Update many rows' },
		],
		default: 'getMany',
	},
];

export const dataTableRowParameters: INodeProperties[] = [
	dataTableLocator(RESOURCE),
	{
		displayName: 'Row ID',
		name: 'rowId',
		type: 'number',
		required: true,
		default: 0,
		typeOptions: { minValue: 1 },
		displayOptions: showFor(RESOURCE, ['get', 'update', 'delete']),
	},
	...rowFilterParameters(RESOURCE, ['getMany', 'updateMany', 'deleteMany']),
	...rowFilterParameters(RESOURCE, ['upsert'], true),
	{
		displayName: 'Row IDs',
		name: 'rowIds',
		type: 'string',
		default: '',
		placeholder: 'e.g. 12, 15, 42',
		description: 'Comma-separated row IDs to delete (up to 100). When set, the filters are ignored.',
		displayOptions: showFor(RESOURCE, ['deleteMany']),
	},
	{
		displayName: 'Use Incoming Item Fields',
		name: 'passInputItemAsRow',
		type: 'boolean',
		default: false,
		description: 'Whether to send the fields of the incoming item as column values. The mapped columns and JSON below are merged on top.',
		displayOptions: showFor(RESOURCE, WRITE_OPERATIONS),
	},
	{
		displayName: 'Columns',
		name: 'rowColumns',
		type: 'resourceMapper',
		noDataExpression: true,
		default: { mappingMode: 'defineBelow', value: null },
		typeOptions: {
			loadOptionsDependsOn: ['dataTable.value'],
			resourceMapper: {
				resourceMapperMethod: 'getDataTableColumnFields',
				mode: 'add',
				fieldWords: { singular: 'column', plural: 'columns' },
				addAllFields: false,
				supportAutoMap: true,
				multiKeyMatch: false,
			},
		},
		description: 'Column values to write. Empty values are skipped.',
		displayOptions: showFor(RESOURCE, WRITE_OPERATIONS),
	},
	{
		displayName: 'Additional JSON Values',
		name: 'rowValuesJson',
		type: 'json',
		default: '{}',
		description: 'Column values as a JSON object, merged last. Use it to write null or empty values.',
		displayOptions: showFor(RESOURCE, WRITE_OPERATIONS),
	},
	{
		displayName: 'Options',
		name: 'rowListOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(RESOURCE, ['getMany']),
		options: [
			{
				displayName: 'Sort By Column Name or ID',
				name: 'sort_by',
				type: 'options',
				default: '',
				description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				typeOptions: { loadOptionsMethod: 'getDataTableColumnOptions' },
			},
			{
				displayName: 'Sort Direction',
				name: 'sort_direction',
				type: 'options',
				default: 'asc',
				options: [
					{ name: 'Ascending', value: 'asc' },
					{ name: 'Descending', value: 'desc' },
				],
			},
		],
	},
	...paginationParameters(RESOURCE, ['getMany']),
	{
		displayName: 'Options',
		name: 'rowWriteOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(RESOURCE, ['updateMany', 'upsert', 'deleteMany']),
		options: [
			{
				displayName: 'Dry Run',
				name: 'dry_run',
				type: 'boolean',
				default: false,
				description: 'Whether to only return the before and after state of the affected rows without writing anything',
			},
			{
				displayName: 'Update All Rows',
				name: 'update_all',
				type: 'boolean',
				default: false,
				description: 'Whether to update every row when no filter is set (Update Many only)',
			},
		],
	},
];

function rowValues(ctx: IExecuteFunctions, itemIndex: number): IDataObject {
	const values: IDataObject = {};

	if (ctx.getNodeParameter('passInputItemAsRow', itemIndex, false) as boolean) {
		Object.assign(values, ctx.getInputData()[itemIndex]?.json ?? {});
	}

	const mapped = ctx.getNodeParameter('rowColumns', itemIndex, {}) as Partial<ResourceMapperValue>;
	for (const [column, value] of Object.entries(mapped?.value ?? {})) {
		if (value !== undefined && value !== null && value !== '') {
			values[column] = value as IDataObject[string];
		}
	}

	const extra = parseJsonParameter<IDataObject>(ctx, 'rowValuesJson', itemIndex, {});
	if (typeof extra !== 'object' || extra === null || Array.isArray(extra)) {
		throw new NodeOperationError(ctx.getNode(), 'Additional JSON Values must be a JSON object', { itemIndex });
	}

	return { ...values, ...extra };
}

function rowsPath(ctx: IExecuteFunctions, itemIndex: number): string {
	return `/data-tables/${encodeURIComponent(getResourceId(ctx.getNodeParameter('dataTable', itemIndex)))}/rows`;
}

export async function executeDataTableRowOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const path = rowsPath(this, itemIndex);
	const rowPath = () => `${path}/${this.getNodeParameter('rowId', itemIndex) as number}`;
	const writeOptions = () => this.getNodeParameter('rowWriteOptions', itemIndex, {}) as IDataObject;

	switch (operation) {
		case 'getMany': {
			const options = compact(this.getNodeParameter('rowListOptions', itemIndex, {}) as IDataObject);
			const rows = await puppetflowPaginate.call(this, path, { ...options, ...rowFilters(this, itemIndex) }, itemIndex);
			return toItems(rows, itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', rowPath()), itemIndex);
		case 'insert':
			return toItems(await puppetflowApiRequest.call(this, 'POST', path, { values: rowValues(this, itemIndex) }), itemIndex);
		case 'update':
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', rowPath(), { values: rowValues(this, itemIndex) }), itemIndex);
		case 'updateMany': {
			const { dry_run, update_all } = writeOptions();
			const body = { ...rowFilters(this, itemIndex), values: rowValues(this, itemIndex), dry_run, update_all };
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', path, body), itemIndex);
		}
		case 'upsert': {
			const filters = rowFilters(this, itemIndex);
			if (!filters.filters) {
				throw new NodeOperationError(this.getNode(), 'Upsert needs at least one filter', { itemIndex });
			}
			const body = { ...filters, values: rowValues(this, itemIndex), dry_run: writeOptions().dry_run };
			return toItems(await puppetflowApiRequest.call(this, 'POST', `${path}/upsert`, body), itemIndex);
		}
		case 'delete':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', rowPath()), itemIndex);
		case 'deleteMany': {
			const ids = splitList(this.getNodeParameter('rowIds', itemIndex, '')).map(Number);
			const body = ids.length > 0
				? { ids, dry_run: writeOptions().dry_run }
				: { ...rowFilters(this, itemIndex), dry_run: writeOptions().dry_run };
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', path, body), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

/** Sends every input item as a row, grouped by target table, in requests of up to 1000 rows. */
export async function executeBulkRowInsert(this: IExecuteFunctions): Promise<INodeExecutionData[]> {
	const batches = new Map<string, { rows: IDataObject[]; items: number[] }>();

	for (let itemIndex = 0; itemIndex < this.getInputData().length; itemIndex++) {
		const path = `${rowsPath(this, itemIndex)}/bulk`;
		const batch = batches.get(path) ?? { rows: [], items: [] };
		batch.rows.push(rowValues(this, itemIndex));
		batch.items.push(itemIndex);
		batches.set(path, batch);
	}

	const results: INodeExecutionData[] = [];
	for (const [path, batch] of batches) {
		for (let start = 0; start < batch.rows.length; start += BULK_INSERT_LIMIT) {
			const items = batch.items.slice(start, start + BULK_INSERT_LIMIT);
			const response = await puppetflowApiRequest.call(this, 'POST', path, {
				rows: batch.rows.slice(start, start + BULK_INSERT_LIMIT),
			}) as IDataObject;
			results.push({ json: response, pairedItem: items.map((item) => ({ item })) });
		}
	}

	return results;
}
