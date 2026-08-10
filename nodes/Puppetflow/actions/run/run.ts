import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	IDataObject,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { puppetflowApiRequest, newResourceLocator, getResourceId } from '../../utils';

export const runOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['run'],
			},
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get the full details of a specific run',
				action: 'Get a run',
			},
			{
				name: 'Get Many',
				value: 'getMany',
				description: 'Get a paginated list of runs for a flow',
				action: 'Get many runs',
			},
			{
				name: 'Get Result',
				value: 'getResult',
				description: 'Get the output and timing of a completed run',
				action: 'Get run result',
			},
			{
				name: 'Resume Run',
				value: 'resumeRun',
				description: 'Continue a run paused by human validation',
				action: 'Resume run',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Search runs with the same filters as the Runs page',
				action: 'Search runs',
			},
		],
		default: 'getMany',
	},
];

export const runParameters: INodeProperties[] = [
	newResourceLocator({
		displayName: 'Flow',
		name: 'flowIdentifier',
		label: 'flow',
		searchListMethod: 'searchFlows',
		show: { resource: ['run'], operation: ['get', 'getMany', 'getResult', 'resumeRun'] },
	}),
	newResourceLocator({
		displayName: 'Flow',
		name: 'searchFlowIdentifier',
		label: 'flow',
		searchListMethod: 'searchFlows',
		required: false,
		show: { resource: ['run'], operation: ['search'] },
	}),
	newResourceLocator({
		displayName: 'Run',
		name: 'runId',
		label: 'run',
		searchListMethod: 'searchRuns',
		manualDisplayName: 'By Run ID',
		manualPlaceholder: 'e.g. 12345',
		show: { resource: ['run'], operation: ['get', 'getResult', 'resumeRun'] },
	}),
	{
		displayName: 'Status Filter',
		name: 'status',
		type: 'options',
		default: '',
		description: 'Filter runs by status',
		options: [
			{ name: 'All', value: '' },
			{ name: 'Cancelled', value: 'cancelled' },
			{ name: 'Error', value: 'error' },
			{ name: 'Pending', value: 'pending' },
			{ name: 'Running', value: 'running' },
			{ name: 'Success', value: 'success' },
		],
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['getMany'],
			},
		},
	},
	{
		displayName: 'Search Text',
		name: 'runSearch',
		type: 'string',
		default: '',
		description: 'Search by run ID or flow name',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Statuses',
		name: 'statuses',
		type: 'multiOptions',
		default: [],
		options: [
			{ name: 'Cancelled', value: 'cancelled' },
			{ name: 'Error', value: 'error' },
			{ name: 'Pending', value: 'pending' },
			{ name: 'Running', value: 'running' },
			{ name: 'Success', value: 'success' },
		],
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Legend',
		name: 'legend',
		type: 'string',
		default: '',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Date From',
		name: 'dateFrom',
		type: 'dateTime',
		default: '',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Date To',
		name: 'dateTo',
		type: 'dateTime',
		default: '',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Duration Min (Seconds)',
		name: 'durationMinSeconds',
		type: 'number',
		default: '',
		typeOptions: {
			minValue: 0,
		},
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Duration Max (Seconds)',
		name: 'durationMaxSeconds',
		type: 'number',
		default: '',
		typeOptions: {
			minValue: 0,
		},
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Triggered By (User ID)',
		name: 'triggeredBy',
		type: 'string',
		default: '',
		placeholder: 'e.g. user_k8Zt3xQ9mA2f',
		description: 'Filter runs by the ID of the user who triggered them',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Meta Presence',
		name: 'metaPresence',
		type: 'options',
		default: '',
		options: [
			{ name: 'Any', value: 'any' },
			{ name: 'No Filter', value: '' },
			{ name: 'None', value: 'none' },
		],
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Meta Predicate',
		name: 'metaPredicate',
		type: 'options',
		default: 'and',
		options: [
			{ name: 'All Conditions', value: 'and' },
			{ name: 'Any Condition', value: 'or' },
		],
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Meta Filters',
		name: 'metaFilters',
		type: 'fixedCollection',
		default: {},
		typeOptions: {
			multipleValues: true,
		},
		options: [
			{
				name: 'filters',
				displayName: 'Filter',
				values: [
					{
						displayName: 'Key',
						name: 'key',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Operator',
						name: 'operator',
						type: 'options',
						default: 'contains',
						options: [
							{ name: 'Contains', value: 'contains' },
							{ name: 'Ends With', value: 'ends_with' },
							{ name: 'Equals', value: 'equals' },
							{ name: 'Exists', value: 'exists' },
							{ name: 'Greater Than', value: 'gt' },
							{ name: 'Greater Than or Equal', value: 'gte' },
							{ name: 'Less Than', value: 'lt' },
							{ name: 'Less Than or Equal', value: 'lte' },
							{ name: 'Not Equals', value: 'not_equals' },
							{ name: 'Starts With', value: 'starts_with' },
						],
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
					},
				],
			},
		],
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'searchLimit',
		type: 'number',
		default: 50,
		description: 'Max number of results to return (the API caps at 100 per page)',
		typeOptions: {
			minValue: 1,
			maxValue: 100,
		},
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Per Page',
		name: 'perPage',
		type: 'number',
		default: 20,
		description: 'Number of items per page',
		typeOptions: {
			minValue: 1,
			maxValue: 100,
		},
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['getMany'],
			},
		},
	},
	{
		displayName: 'Page',
		name: 'page',
		type: 'number',
		default: 1,
		description: 'Page number',
		typeOptions: {
			minValue: 1,
		},
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['getMany'],
			},
		},
	},
	{
		displayName: 'Include Logs',
		name: 'logs',
		type: 'boolean',
		default: false,
		description: 'Whether to include console_logs in the response',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['get', 'getMany'],
			},
		},
	},
	{
		displayName: 'Include Code Snapshot',
		name: 'code',
		type: 'boolean',
		default: false,
		description: 'Whether to include code_snapshot in the response',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['get', 'getMany'],
			},
		},
	},
	{
		displayName: 'Wait ID',
		name: 'waitId',
		type: 'string',
		default: '',
		placeholder: 'Leave empty to auto-detect',
		description:
			'UUID of the pending human validation. When empty, it is read from the run details automatically.',
		displayOptions: {
			show: {
				resource: ['run'],
				operation: ['resumeRun'],
			},
		},
	},
];

export async function executeRunOperation(
	this: IExecuteFunctions,
	item: INodeExecutionData,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	switch (operation) {
		case 'search':
			return searchRunsOperation.call(this, itemIndex);
		case 'get':
			return getRun.call(this, itemIndex);
		case 'getMany':
			return getManyRuns.call(this, itemIndex);
		case 'getResult':
			return getRunResult.call(this, itemIndex);
		case 'resumeRun':
			return resumeRun.call(this, itemIndex);
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

async function searchRunsOperation(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	let flowId = '';
	try {
		flowId = getResourceId(this.getNodeParameter('searchFlowIdentifier', itemIndex, ''));
	} catch {
		flowId = '';
	}
	const search = this.getNodeParameter('runSearch', itemIndex, '') as string;
	const statuses = this.getNodeParameter('statuses', itemIndex, []) as string[];
	const legend = this.getNodeParameter('legend', itemIndex, '') as string;
	const dateFrom = this.getNodeParameter('dateFrom', itemIndex, '') as string;
	const dateTo = this.getNodeParameter('dateTo', itemIndex, '') as string;
	const durationMinSeconds = this.getNodeParameter('durationMinSeconds', itemIndex, '') as
		| number
		| string;
	const durationMaxSeconds = this.getNodeParameter('durationMaxSeconds', itemIndex, '') as
		| number
		| string;
	const triggeredByUserId = this.getNodeParameter(
		'triggeredBy',
		itemIndex,
		'',
	) as string;
	const metaPresence = this.getNodeParameter('metaPresence', itemIndex, '') as string;
	const metaPredicate = this.getNodeParameter('metaPredicate', itemIndex, 'and') as string;
	const metaFiltersRaw = this.getNodeParameter('metaFilters', itemIndex, {}) as {
		filters?: Array<{ key?: string; operator?: string; value?: string }>;
	};
	const limit = this.getNodeParameter('searchLimit', itemIndex, 50) as number;

	const qs: Record<string, any> = { per_page: limit };
	if (flowId) qs.flow_id = flowId;
	if (search) qs.flow_search = search;
	if (statuses.length > 0) qs.statuses = statuses;
	if (legend) qs.legend = legend;
	if (dateFrom) qs.date_from = dateFrom;
	if (dateTo) qs.date_to = dateTo;
	if (durationMinSeconds !== '') qs.duration_min_ms = Math.round(Number(durationMinSeconds) * 1000);
	if (durationMaxSeconds !== '') qs.duration_max_ms = Math.round(Number(durationMaxSeconds) * 1000);
	if (triggeredByUserId) qs.triggered_by = triggeredByUserId;
	if (metaPresence) qs.meta_presence = metaPresence;
	if (metaPredicate) qs.meta_predicate = metaPredicate;

	const metaFilters = (metaFiltersRaw.filters ?? [])
		.filter((filter) => filter.key)
		.map((filter) => ({
			key: filter.key,
			operator: filter.operator || 'contains',
			value: filter.value || '',
		}));

	if (metaFilters.length > 0) {
		qs.meta_filters = metaFilters;
	}

	const response = (await puppetflowApiRequest.call(
		this,
		'GET',
		'/runs/search',
		undefined,
		qs,
	)) as {
		data?: IDataObject[];
	};
	const runs = Array.isArray(response.data) ? response.data : [];

	return runs.map((run) => ({
		json: run,
		pairedItem: itemIndex,
	}));
}

async function getRun(this: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const runId = getResourceId(this.getNodeParameter('runId', itemIndex, ''));
	const logs = this.getNodeParameter('logs', itemIndex, false) as boolean;
	const code = this.getNodeParameter('code', itemIndex, false) as boolean;

	const qs: Record<string, string | number> = {};
	if (logs) qs.logs = 1;
	if (code) qs.code = 1;

	const response = await puppetflowApiRequest.call(
		this,
		'GET',
		`/flows/${encodeURIComponent(flowId)}/runs/${runId}`,
		undefined,
		qs,
	);

	return [{ json: response as IDataObject, pairedItem: itemIndex }];
}

async function resumeRun(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const runId = getResourceId(this.getNodeParameter('runId', itemIndex, ''));
	let waitId = (this.getNodeParameter('waitId', itemIndex, '') as string).trim();

	if (!waitId) {
		const run = (await puppetflowApiRequest.call(
			this,
			'GET',
			`/flows/${encodeURIComponent(flowId)}/runs/${runId}`,
		)) as { human_validation_wait_id?: string | null };

		if (!run.human_validation_wait_id) {
			throw new NodeOperationError(
				this.getNode(),
				`Run ${runId} is not waiting for human validation`,
				{ itemIndex },
			);
		}
		waitId = run.human_validation_wait_id;
	}

	const response = await puppetflowApiRequest.call(
		this,
		'POST',
		`/flows/${encodeURIComponent(flowId)}/runs/${runId}/continue`,
		{ wait_id: waitId },
	);

	return [{ json: response as IDataObject, pairedItem: itemIndex }];
}

async function getManyRuns(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const status = this.getNodeParameter('status', itemIndex, '') as string;
	const perPage = this.getNodeParameter('perPage', itemIndex, 20) as number;
	const page = this.getNodeParameter('page', itemIndex, 1) as number;
	const logs = this.getNodeParameter('logs', itemIndex, false) as boolean;
	const code = this.getNodeParameter('code', itemIndex, false) as boolean;

	const qs: Record<string, string | number> = {
		per_page: perPage,
		page,
	};

	if (status) qs.status = status;
	if (logs) qs.logs = 1;
	if (code) qs.code = 1;

	const response = await puppetflowApiRequest.call(
		this,
		'GET',
		`/flows/${encodeURIComponent(flowId)}/runs`,
		undefined,
		qs,
	);

	return [{ json: response as IDataObject, pairedItem: itemIndex }];
}

async function getRunResult(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const runId = getResourceId(this.getNodeParameter('runId', itemIndex, ''));

	const response = await puppetflowApiRequest.call(
		this,
		'GET',
		`/flows/${encodeURIComponent(flowId)}/runs/${runId}/result`,
	);

	return [{ json: response as IDataObject, pairedItem: itemIndex }];
}
