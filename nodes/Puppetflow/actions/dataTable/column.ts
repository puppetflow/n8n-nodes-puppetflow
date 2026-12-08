import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { compact, getResourceId, newResourceLocator, puppetflowApiRequest, showFor, splitList, toItems } from '../../utils';
import { dataTableLocator } from '../common';

const RESOURCE = 'dataTableColumn';

export const dataTableColumnOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(RESOURCE),
		options: [
			{ name: 'Create', value: 'create', description: 'Add a column to a data table', action: 'Create a column' },
			{ name: 'Delete', value: 'delete', description: 'Delete a column and its values', action: 'Delete a column' },
			{ name: 'Get', value: 'get', description: 'Get a column', action: 'Get a column' },
			{ name: 'Get Many', value: 'getMany', description: 'List the columns of a data table', action: 'Get many columns' },
			{ name: 'Reorder', value: 'reorder', description: 'Set the order of the columns', action: 'Reorder columns' },
			{ name: 'Update', value: 'update', description: 'Rename or move a column', action: 'Update a column' },
		],
		default: 'getMany',
	},
];

export const dataTableColumnParameters: INodeProperties[] = [
	dataTableLocator(RESOURCE),
	newResourceLocator({
		displayName: 'Column',
		name: 'column',
		label: 'column',
		searchListMethod: 'searchDataTableColumns',
		manualPlaceholder: 'e.g. 01JABCDEF...',
		show: { resource: [RESOURCE], operation: ['get', 'update', 'delete'] },
	}),
	{
		displayName: 'Name',
		name: 'columnName',
		type: 'string',
		required: true,
		default: '',
		description: 'Column name, up to 63 characters',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Type',
		name: 'columnType',
		type: 'options',
		default: 'string',
		options: [
			{ name: 'Boolean', value: 'boolean' },
			{ name: 'Datetime', value: 'datetime' },
			{ name: 'Number', value: 'number' },
			{ name: 'String', value: 'string' },
		],
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'columnAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['create']),
		options: [
			{
				displayName: 'Position',
				name: 'position',
				type: 'number',
				default: 0,
				typeOptions: { minValue: 0 },
				description: 'Zero-based position of the column. The column is appended when not set.',
			},
		],
	},
	{
		displayName: 'Update Fields',
		name: 'columnUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['update']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Position', name: 'position', type: 'number', default: 0, typeOptions: { minValue: 0 } },
		],
	},
	{
		displayName: 'Column IDs',
		name: 'columnIds',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 01JA..., 01JB..., 01JC...',
		description: 'Comma-separated column IDs in their new order',
		displayOptions: showFor(RESOURCE, ['reorder']),
	},
];

export async function executeDataTableColumnOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const columnsPath = `/data-tables/${encodeURIComponent(getResourceId(this.getNodeParameter('dataTable', itemIndex)))}/columns`;
	const columnPath = () =>
		`${columnsPath}/${encodeURIComponent(getResourceId(this.getNodeParameter('column', itemIndex)))}`;

	switch (operation) {
		case 'getMany':
			return toItems(await puppetflowApiRequest.call(this, 'GET', columnsPath), itemIndex);
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', columnPath()), itemIndex);
		case 'create': {
			const body = compact({
				...(this.getNodeParameter('columnAdditionalFields', itemIndex, {}) as IDataObject),
				name: this.getNodeParameter('columnName', itemIndex) as string,
				type: this.getNodeParameter('columnType', itemIndex) as string,
			});
			return toItems(await puppetflowApiRequest.call(this, 'POST', columnsPath, body), itemIndex);
		}
		case 'update': {
			const body = compact(this.getNodeParameter('columnUpdateFields', itemIndex, {}) as IDataObject);
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', columnPath(), body), itemIndex);
		}
		case 'delete':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', columnPath()), itemIndex);
		case 'reorder': {
			const ids = splitList(this.getNodeParameter('columnIds', itemIndex));
			return toItems(await puppetflowApiRequest.call(this, 'PUT', `${columnsPath}/reorder`, { ids }), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}
