import type {
	ILoadOptionsFunctions,
	INodeListSearchResult,
	ResourceMapperFields,
	FieldType,
} from 'n8n-workflow';
import { puppetflowSearchRequest } from '../../utils';
import { getResourceId } from '../../utils';

const SEARCH_LIMIT = 50;

export async function searchFlows(
	this: ILoadOptionsFunctions,
	query?: string,
): Promise<INodeListSearchResult> {
	const qs: Record<string, string> = {};
	if (query) {
		qs.search = query;
	}

	const flows = await puppetflowSearchRequest(this, '/flows', qs);

	const items = Array.isArray(flows) ? flows : [];

	const results = items.map((flow: any) => ({
		name: flow.name || `Flow ${flow.id}`,
		value: flow.id,
		description: flow.id,
	}));

	return {
		results: results.slice(0, SEARCH_LIMIT),
	};
}

function inferFieldType(value: unknown): FieldType {
	if (typeof value === 'number') return 'number';
	if (typeof value === 'boolean') return 'boolean';
	if (Array.isArray(value)) return 'array';
	if (typeof value === 'object' && value !== null) return 'object';
	return 'string';
}

function inputDefinitionFieldType(type: unknown, value: unknown): FieldType {
	if (type === 'number') return 'number';
	if (type === 'boolean') return 'boolean';
	if (type === 'array') return 'array';
	if (type === 'object') return 'object';
	if (type === 'null') return 'string';
	return inferFieldType(value);
}

function inputDefinitionLabel(name: string, type: unknown): string {
	if (type === 'channel') return `${name} (Channel ID)`;
	if (type === 'mailbox-watcher') return `${name} (Mailbox Watcher ID)`;
	if (type === 'ai-model') return `${name} (AI Model ID)`;
	if (type === 'null') return `${name} (Null)`;
	return name;
}

export async function getFlowInputFields(
	this: ILoadOptionsFunctions,
): Promise<ResourceMapperFields> {
	let flowId: string;
	try {
		const locator = this.getNodeParameter('flowIdentifier', '') as unknown;
		flowId = getResourceId(locator);
	} catch {
		return { fields: [] };
	}

	if (!flowId) {
		return { fields: [] };
	}

	let flow: any;
	try {
		flow = await puppetflowSearchRequest(this, `/flows/${encodeURIComponent(flowId)}`);
	} catch {
		return { fields: [] };
	}

	const defaultInputs = flow?.default_inputs;
	const inputDefinitions = Array.isArray(flow?.input_definitions) ? flow.input_definitions : [];
	if (
		inputDefinitions.length === 0
		&& (!defaultInputs || typeof defaultInputs !== 'object' || Array.isArray(defaultInputs))
	) {
		return { fields: [], emptyFieldsNotice: 'This flow has no default inputs defined.' };
	}

	const fields = inputDefinitions.length > 0
		? inputDefinitions
			.filter((definition: any) => typeof definition?.name === 'string')
			.map((definition: any) => ({
				id: definition.name,
				displayName: inputDefinitionLabel(definition.name, definition.type),
				required: false,
				defaultMatch: false,
				canBeUsedToMatch: false,
				display: true,
				type: inputDefinitionFieldType(definition.type, definition.default),
			}))
		: Object.entries(defaultInputs).map(([key, value]) => ({
		id: key,
		displayName: key,
		required: false,
		defaultMatch: false,
		canBeUsedToMatch: false,
		display: true,
		type: inferFieldType(value),
		}));

	return { fields };
}
