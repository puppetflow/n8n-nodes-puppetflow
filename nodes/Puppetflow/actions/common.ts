import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { newResourceLocator, showFor } from '../utils';

export function workspaceLocator(resource: string, operations: string[]): INodeProperties {
	return newResourceLocator({
		displayName: 'Workspace',
		name: 'workspace',
		label: 'workspace',
		searchListMethod: 'searchWorkspaces',
		manualDisplayName: 'By ID or Lookup Key',
		manualPlaceholder: 'e.g. 01JABCDEF... or my-lookup-key',
		show: { resource: [resource], operation: operations },
	});
}

export function dataTableLocator(resource: string, operations?: string[]): INodeProperties {
	return newResourceLocator({
		displayName: 'Data Table',
		name: 'dataTable',
		label: 'data table',
		searchListMethod: 'searchDataTables',
		manualPlaceholder: 'e.g. 01JABCDEF...',
		show: operations ? { resource: [resource], operation: operations } : { resource: [resource] },
	});
}

const VALUELESS_OPERATORS = ['is_empty', 'is_not_empty', 'is_true', 'is_false'];

export function rowFilterParameters(resource: string, operations: string[], required = false): INodeProperties[] {
	return [
		{
			displayName: 'Filters',
			name: 'rowFilters',
			type: 'fixedCollection',
			placeholder: 'Add Condition',
			default: {},
			required,
			typeOptions: { multipleValues: true },
			description: required ? 'Conditions identifying the rows to match' : 'Only rows matching these conditions are affected',
			displayOptions: showFor(resource, operations),
			options: [
				{
					name: 'conditions',
					displayName: 'Conditions',
					values: [
						{
							displayName: 'Column Name or ID',
							name: 'column',
							type: 'options',
							default: '',
							description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
							typeOptions: { loadOptionsMethod: 'getDataTableColumnOptions' },
						},
						{
							displayName: 'Operator',
							name: 'operator',
							type: 'options',
							default: 'eq',
							options: [
								{ name: 'Contains', value: 'like' },
								{ name: 'Contains (Case-Insensitive)', value: 'ilike' },
								{ name: 'Equals', value: 'eq' },
								{ name: 'Greater Than', value: 'gt' },
								{ name: 'Greater Than or Equal', value: 'gte' },
								{ name: 'Is Empty', value: 'is_empty' },
								{ name: 'Is False', value: 'is_false' },
								{ name: 'Is Not Empty', value: 'is_not_empty' },
								{ name: 'Is True', value: 'is_true' },
								{ name: 'Less Than', value: 'lt' },
								{ name: 'Less Than or Equal', value: 'lte' },
								{ name: 'Not Equals', value: 'neq' },
							],
						},
						{
							displayName: 'Value',
							name: 'value',
							type: 'string',
							default: '',
							displayOptions: { hide: { operator: VALUELESS_OPERATORS } },
						},
					],
				},
			],
		},
		{
			displayName: 'Match',
			name: 'matchType',
			type: 'options',
			default: 'all',
			options: [
				{ name: 'All Conditions', value: 'all' },
				{ name: 'Any Condition', value: 'any' },
			],
			displayOptions: showFor(resource, operations),
		},
	];
}

export function rowFilters(ctx: IExecuteFunctions, itemIndex: number): IDataObject {
	const raw = ctx.getNodeParameter('rowFilters', itemIndex, {}) as {
		conditions?: { column?: string; operator?: string; value?: unknown }[];
	};
	const filters = (raw.conditions ?? [])
		.filter((condition) => condition.column)
		.map((condition) => {
			const operator = condition.operator || 'eq';

			return VALUELESS_OPERATORS.includes(operator)
				? { column: condition.column, operator }
				: { column: condition.column, operator, value: condition.value ?? '' };
		});

	if (filters.length === 0) {
		return {};
	}

	return {
		filters,
		match_type: ctx.getNodeParameter('matchType', itemIndex, 'all') as string,
	};
}
