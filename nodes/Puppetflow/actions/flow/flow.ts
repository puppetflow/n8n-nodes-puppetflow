import type { IExecuteFunctions, INodeExecutionData, INodeProperties, IDataObject, ResourceMapperValue } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { puppetflowApiRequest, newResourceLocator, getResourceId, toItems } from '../../utils';

const TERMINAL_STATUSES = ['success', 'error', 'cancelled'];

export const flowOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['flow'],
			},
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get a flow with its code, graph and inputs',
				action: 'Get a flow',
			},
			{
				name: 'Get Folders',
				value: 'getFolders',
				description: 'List the flow folders',
				action: 'Get flow folders',
			},
			{
				name: 'Get Version',
				value: 'getVersion',
				description: 'Get a published version with its code',
				action: 'Get a flow version',
			},
			{
				name: 'Get Versions',
				value: 'getVersions',
				description: 'List the published versions of a flow',
				action: 'Get flow versions',
			},
			{
				name: 'Restore Version',
				value: 'restoreVersion',
				description: 'Restore a published version as the current draft',
				action: 'Restore a flow version',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Search flows by name, type, or text',
				action: 'Search flows',
			},
			{
				name: 'Trigger',
				value: 'trigger',
				description: 'Trigger a flow and return immediately',
				action: 'Trigger a flow',
			},
			{
				name: 'Trigger & Poll',
				value: 'triggerPoll',
				description: 'Trigger a flow and poll until it completes',
				action: 'Trigger a flow and poll',
			},
		],
		default: 'trigger',
	},
];

export const flowParameters: INodeProperties[] = [
	{
		displayName: 'Search Text',
		name: 'flowSearch',
		type: 'string',
		default: '',
		description: 'Search by flow name, description, or ID',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Name',
		name: 'flowName',
		type: 'string',
		default: '',
		description: 'Filter flows by name',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Flow Type',
		name: 'flowType',
		type: 'options',
		default: '',
		options: [
			{ name: 'All', value: '' },
			{ name: 'Code', value: 'code' },
			{ name: 'Nodal', value: 'nodal' },
		],
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['search'],
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		description: 'Max number of results to return',
		typeOptions: {
			minValue: 1,
		},
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['search'],
			},
		},
	},
	newResourceLocator({
		displayName: 'Flow',
		name: 'flowIdentifier',
		label: 'flow',
		searchListMethod: 'searchFlows',
		show: { resource: ['flow'], operation: ['trigger', 'triggerPoll', 'get', 'getVersions', 'getVersion', 'restoreVersion'] },
	}),
	{
		displayName: 'Version',
		name: 'versionNumber',
		type: 'number',
		required: true,
		default: 1,
		typeOptions: { minValue: 1 },
		description: 'Published version number',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['getVersion', 'restoreVersion'],
			},
		},
	},
	{
		displayName: 'Expected Content Updated At',
		name: 'contentUpdatedAt',
		type: 'string',
		default: '',
		description: 'The content_updated_at of the flow you expect to overwrite. The restore is refused when the flow changed since. Leave empty to use the current value.',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['restoreVersion'],
			},
		},
	},
	{
		displayName: 'Search Text',
		name: 'folderSearch',
		type: 'string',
		default: '',
		description: 'Filter folders by name',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['getFolders'],
			},
		},
	},
	{
		displayName: 'Pass Input Item as Data',
		name: 'passInputItem',
		type: 'boolean',
		default: false,
		description: 'Whether to send the whole incoming JSON item as the flow input. When enabled, the JSON field below acts as additional data merged on top.',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['trigger', 'triggerPoll'],
			},
		},
	},
	{
		displayName: 'Flow Input Fields',
		name: 'flowInputFields',
		type: 'resourceMapper',
		noDataExpression: true,
		default: {
			mappingMode: 'defineBelow',
			value: null,
		},
		typeOptions: {
			loadOptionsDependsOn: ['flowIdentifier.value'],
			resourceMapper: {
				resourceMapperMethod: 'getFlowInputFields',
				mode: 'add',
				fieldWords: {
					singular: 'input field',
					plural: 'input fields',
				},
				addAllFields: true,
				supportAutoMap: true,
				multiKeyMatch: false,
			},
		},
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['trigger', 'triggerPoll'],
			},
		},
		description: 'Fields from the flow\'s default inputs. Fill in values to override them when triggering.',
	},
	{
		displayName: 'Additional JSON Input Data',
		name: 'inputJson',
		type: 'json',
		default: '{}',
		description: 'JSON input to pass to the flow. When "Pass Input Item as Data" is enabled, this is merged on top of the incoming item. Merged after Flow Input Fields.',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['trigger', 'triggerPoll'],
			},
		},
	},
	{
		displayName: 'Polling Interval (Seconds)',
		name: 'pollInterval',
		type: 'number',
		default: 5,
		required: true,
		typeOptions: { minValue: 1 },
		description: 'How often to check if the run has completed',
		displayOptions: {
			show: {
				resource: ['flow'],
				operation: ['triggerPoll'],
			},
		},
	},
];

export async function executeFlowOperation(
	this: IExecuteFunctions,
	item: INodeExecutionData,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	if (operation === 'search') {
		return searchFlowsOperation.call(this, itemIndex);
	}
	if (operation === 'trigger') {
		return triggerFlow.call(this, itemIndex);
	}
	if (operation === 'triggerPoll') {
		return triggerFlowPoll.call(this, itemIndex);
	}
	if (operation === 'getFolders') {
		const search = this.getNodeParameter('folderSearch', itemIndex, '') as string;
		return toItems(await puppetflowApiRequest.call(this, 'GET', '/folders', undefined, { search }), itemIndex);
	}

	const flowPath = `/flows/${encodeURIComponent(getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, '')))}`;
	const versionPath = () => `${flowPath}/versions/${this.getNodeParameter('versionNumber', itemIndex) as number}`;

	switch (operation) {
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', flowPath), itemIndex);
		case 'getVersions':
			return toItems(await puppetflowApiRequest.call(this, 'GET', `${flowPath}/versions`), itemIndex);
		case 'getVersion':
			return toItems(await puppetflowApiRequest.call(this, 'GET', versionPath()), itemIndex);
		case 'restoreVersion': {
			let contentUpdatedAt = (this.getNodeParameter('contentUpdatedAt', itemIndex, '') as string).trim();
			if (!contentUpdatedAt) {
				const versions = await puppetflowApiRequest.call(this, 'GET', `${flowPath}/versions`) as { content_updated_at?: string };
				contentUpdatedAt = versions.content_updated_at ?? '';
			}
			const body = { content_updated_at: contentUpdatedAt };
			return toItems(await puppetflowApiRequest.call(this, 'POST', `${versionPath()}/restore`, body), itemIndex);
		}
	}
	throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
}

async function searchFlowsOperation(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const search = this.getNodeParameter('flowSearch', itemIndex, '') as string;
	const name = this.getNodeParameter('flowName', itemIndex, '') as string;
	const flowType = this.getNodeParameter('flowType', itemIndex, '') as string;
	const limit = this.getNodeParameter('limit', itemIndex, 50) as number;

	const qs: Record<string, string | number> = { limit };
	if (search) qs.search = search;
	if (name) qs.name = name;
	if (flowType) qs.flow_type = flowType;

	const response = await puppetflowApiRequest.call(this, 'GET', '/flows/search', undefined, qs);
	const flows = Array.isArray(response) ? response : [];

	return flows.map((flow) => ({
		json: flow as IDataObject,
		pairedItem: itemIndex,
	}));
}

function buildBody(ctx: IExecuteFunctions, itemIndex: number): object {
	const passInputItem = ctx.getNodeParameter('passInputItem', itemIndex, false) as boolean;
	const inputJsonRaw = ctx.getNodeParameter('inputJson', itemIndex, '{}') as string | object;

	let mappedValues: Record<string, unknown> = {};
	try {
		const mapped = ctx.getNodeParameter('flowInputFields', itemIndex, {}) as Partial<ResourceMapperValue>;
		if (mapped?.value && typeof mapped.value === 'object') {
			for (const [k, v] of Object.entries(mapped.value)) {
				if (v !== undefined && v !== '') {
					mappedValues[k] = v;
				}
			}
		}
	} catch {
		// field not available yet (no flow selected)
	}

	let extra: Record<string, unknown> = {};
	if (typeof inputJsonRaw === 'string') {
		try {
			extra = JSON.parse(inputJsonRaw || '{}');
		} catch {
			throw new NodeOperationError(ctx.getNode(), 'Invalid JSON in Input field');
		}
	} else if (typeof inputJsonRaw === 'object' && inputJsonRaw !== null) {
		extra = inputJsonRaw as Record<string, unknown>;
	}

	if (passInputItem) {
		const inputItem = ctx.getInputData()?.[itemIndex]?.json ?? {};
		return { ...inputItem, ...mappedValues, ...extra };
	}
	return { ...mappedValues, ...extra };
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function triggerFlow(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const body = buildBody(this, itemIndex);

	const response = await puppetflowApiRequest.call(
		this,
		'POST',
		`/flows/${encodeURIComponent(flowId)}/trigger`,
		body,
	);

	return [{ json: response as IDataObject, pairedItem: itemIndex }];
}

async function triggerFlowPoll(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const flowId = getResourceId(this.getNodeParameter('flowIdentifier', itemIndex, ''));
	const pollInterval = this.getNodeParameter('pollInterval', itemIndex, 5) as number;
	const body = buildBody(this, itemIndex);

	const triggerResponse = await puppetflowApiRequest.call(
		this,
		'POST',
		`/flows/${encodeURIComponent(flowId)}/trigger`,
		body,
	) as { run_id: number };

	const basePath = `/flows/${encodeURIComponent(flowId)}/runs/${triggerResponse.run_id}`;

	while (true) {
		await sleep(pollInterval * 1000);

		const run = await puppetflowApiRequest.call(this, 'GET', basePath) as Record<string, unknown>;

		if (TERMINAL_STATUSES.includes(run.status as string)) {
			return [{ json: run as IDataObject, pairedItem: itemIndex }];
		}
	}
}
