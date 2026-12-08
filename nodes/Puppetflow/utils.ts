import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { appendQueryString, type QueryValue } from './queryString';

const API_BASE = '/api/v1';

export function getResourceId(resourceLocatorValue: any): string {
	if (typeof resourceLocatorValue === 'string') {
		return resourceLocatorValue;
	}
	if (typeof resourceLocatorValue === 'number') {
		return String(resourceLocatorValue);
	}
	if (resourceLocatorValue?.value !== undefined && resourceLocatorValue?.value !== null) {
		return String(resourceLocatorValue.value);
	}
	throw new Error('Invalid resource locator value');
}

interface ResourceLocatorOptions {
	displayName: string;
	name: string;
	label?: string;
	searchListMethod: string;
	placeholder?: string;
	manualDisplayName?: string;
	manualPlaceholder?: string;
	show?: Record<string, string[]>;
	hide?: Record<string, string[]>;
	required?: boolean;
}

export function newResourceLocator({
	displayName, name, label, searchListMethod, placeholder, manualDisplayName, manualPlaceholder, show, hide, required = true,
}: ResourceLocatorOptions): INodeProperties {
	const properties: INodeProperties = {
		displayName,
		name,
		type: 'resourceLocator',
		required,
		default: { mode: 'list', value: '' },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: placeholder || `Select a ${label || 'item'}...`,
				typeOptions: {
					searchListMethod,
					searchable: true,
				},
			},
			{
				displayName: manualDisplayName || 'By ID',
				name: 'id',
				type: 'string',
				placeholder: manualPlaceholder || 'e.g. flow_k8Zt3xQ9mA2f',
			},
		],
	};

	if (show) {
		properties.displayOptions = { ...properties.displayOptions, show };
	}
	if (hide) {
		properties.displayOptions = { ...properties.displayOptions, hide };
	}

	return properties;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function puppetflowApiRequest(
	this: IExecuteFunctions,
	method: HttpMethod,
	path: string,
	body?: object,
	qs?: Record<string, QueryValue>,
): Promise<unknown> {
	const credentials = await this.getCredentials('puppetflowApi') as {
		instanceUrl?: string;
		apiKey?: string;
	};
	const baseUrl = credentials?.instanceUrl?.replace(/\/$/, '');

	let url = `${baseUrl}${API_BASE}${path}`;

	url = appendQueryString(url, qs);

	const options: IHttpRequestOptions = {
		method,
		url,
		json: true,
		headers: {
			'Content-Type': 'application/json',
			'Accept': 'application/json',
		},
	};

	if (body && Object.keys(body).length > 0) {
		options.body = body;
	}

	return this.helpers.httpRequestWithAuthentication.call(
		this,
		'puppetflowApi',
		options,
	);
}

export async function puppetflowSearchRequest(
	context: { helpers: any; getCredentials: (name: string) => Promise<any> },
	path: string,
	qs?: Record<string, QueryValue>,
): Promise<any> {
	const credentials = await context.getCredentials('puppetflowApi') as {
		instanceUrl?: string;
		apiKey?: string;
	};
	const baseUrl = credentials?.instanceUrl?.replace(/\/$/, '');
	let url = `${baseUrl}${API_BASE}${path}`;

	url = appendQueryString(url, qs);

	const response = await context.helpers.httpRequestWithAuthentication.call(context, 'puppetflowApi', {
		method: 'GET',
		url,
		json: true,
		headers: {
			'Accept': 'application/json',
		},
	});

	return response;
}

export async function puppetflowApiRequestBinary(
	this: IExecuteFunctions,
	path: string,
	qs?: Record<string, QueryValue>,
): Promise<{ body: Buffer; headers: Record<string, string> }> {
	const credentials = await this.getCredentials('puppetflowApi') as {
		instanceUrl?: string;
		apiKey?: string;
	};
	const baseUrl = credentials?.instanceUrl?.replace(/\/$/, '');
	const url = appendQueryString(`${baseUrl}${API_BASE}${path}`, qs);

	const response = await this.helpers.httpRequestWithAuthentication.call(
		this,
		'puppetflowApi',
		{
			method: 'GET',
			url,
			returnFullResponse: true,
			encoding: 'arraybuffer',
			json: false,
		},
	) as { body: Buffer; headers: Record<string, string> };

	return response;
}

export interface MultipartFile {
	field: string;
	filename: string;
	contentType: string;
	data: Buffer;
}

/** Sends a hand-built multipart body: n8n's request helper only recognises the `form-data` package. */
export async function puppetflowApiRequestMultipart(
	this: IExecuteFunctions,
	path: string,
	fields: Record<string, string>,
	files: MultipartFile[],
): Promise<unknown> {
	const credentials = await this.getCredentials('puppetflowApi') as {
		instanceUrl?: string;
		apiKey?: string;
	};
	const baseUrl = credentials?.instanceUrl?.replace(/\/$/, '');
	const boundary = `----PuppetflowN8n${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
	const quote = (value: string) => value.replace(/"/g, '%22').replace(/\r?\n/g, ' ');
	const chunks: Buffer[] = [];

	for (const [name, value] of Object.entries(fields)) {
		chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"\r\n\r\n${value}\r\n`));
	}
	for (const file of files) {
		chunks.push(Buffer.from(
			`--${boundary}\r\nContent-Disposition: form-data; name="${quote(file.field)}"; filename="${quote(file.filename)}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
		));
		chunks.push(file.data, Buffer.from('\r\n'));
	}
	chunks.push(Buffer.from(`--${boundary}--\r\n`));

	const response = await this.helpers.httpRequestWithAuthentication.call(this, 'puppetflowApi', {
		method: 'POST',
		url: `${baseUrl}${API_BASE}${path}`,
		body: Buffer.concat(chunks),
		json: false,
		headers: {
			'Content-Type': `multipart/form-data; boundary=${boundary}`,
			'Accept': 'application/json',
		},
	});

	const text = Buffer.isBuffer(response) ? response.toString('utf8') : response;
	if (typeof text !== 'string') {
		return text;
	}
	try {
		return JSON.parse(text);
	} catch {
		return { response: text };
	}
}

export async function puppetflowPaginate(
	this: IExecuteFunctions,
	path: string,
	qs: IDataObject,
	itemIndex: number,
): Promise<IDataObject[]> {
	const returnAll = this.getNodeParameter('returnAll', itemIndex, false) as boolean;
	const limit = returnAll ? Infinity : this.getNodeParameter('limit', itemIndex, 50) as number;
	const perPage = returnAll ? 100 : Math.min(100, Math.max(1, limit));
	const results: IDataObject[] = [];

	for (let page = 1; results.length < limit; page++) {
		const response = await puppetflowApiRequest.call(this, 'GET', path, undefined, {
			...qs,
			per_page: perPage,
			page,
		} as Record<string, QueryValue>) as { data?: IDataObject[]; last_page?: number };
		const data = Array.isArray(response?.data) ? response.data : [];
		results.push(...data);

		if (data.length < perPage || !response.last_page || page >= response.last_page) {
			break;
		}
	}

	return results.slice(0, limit);
}

export function toItems(response: unknown, itemIndex: number): INodeExecutionData[] {
	const entries = Array.isArray(response) ? response : [response];

	return entries.map((entry) => ({
		json: (entry && typeof entry === 'object' ? entry : { value: entry }) as IDataObject,
		pairedItem: itemIndex,
	}));
}

export function parseJsonParameter<T>(
	ctx: IExecuteFunctions,
	name: string,
	itemIndex: number,
	fallback: T,
): T {
	const raw = ctx.getNodeParameter(name, itemIndex, fallback) as unknown;
	if (typeof raw !== 'string') {
		return (raw ?? fallback) as T;
	}
	if (!raw.trim()) {
		return fallback;
	}
	try {
		return JSON.parse(raw) as T;
	} catch {
		throw new NodeOperationError(ctx.getNode(), `Invalid JSON in "${name}"`, { itemIndex });
	}
}

/** Comma or newline separated values, or an array coming from an expression. */
export function splitList(value: unknown): string[] {
	const entries = Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/);

	return entries.map((entry) => String(entry).trim()).filter((entry) => entry !== '');
}

/** Drops unset values; listed keys turn an empty string into an explicit `null`. */
export function compact(values: IDataObject, nullableKeys: string[] = []): IDataObject {
	const result: IDataObject = {};
	for (const [key, value] of Object.entries(values)) {
		if (value === '' && nullableKeys.includes(key)) {
			result[key] = null;
		} else if (value !== undefined && value !== '') {
			result[key] = value;
		}
	}

	return result;
}

export function filenameFromDisposition(header: unknown): string | undefined {
	if (typeof header !== 'string') {
		return undefined;
	}
	const encoded = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(header);
	if (encoded) {
		return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ''));
	}

	return /filename=("?)([^";]+)\1/i.exec(header)?.[2].trim();
}

export function showFor(resource: string, operations?: string[], extra: Record<string, unknown[]> = {}) {
	return {
		show: {
			resource: [resource],
			...(operations ? { operation: operations } : {}),
			...extra,
		},
	} as INodeProperties['displayOptions'];
}

export function paginationParameters(resource: string, operations: string[]): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: showFor(resource, operations),
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			description: 'Max number of results to return',
			typeOptions: { minValue: 1 },
			displayOptions: showFor(resource, operations, { returnAll: [false] }),
		},
	];
}

export function limitParameter(resource: string, operations: string[]): INodeProperties {
	return {
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		description: 'Max number of results to return',
		typeOptions: { minValue: 1 },
		displayOptions: showFor(resource, operations),
	};
}

export const visibilityField: INodeProperties = {
	displayName: 'Visibility',
	name: 'visibility',
	type: 'options',
	default: 'owner',
	options: [
		{ name: 'Owner', value: 'owner' },
		{ name: 'Team', value: 'team' },
		{ name: 'Workspace', value: 'workspace' },
	],
};
