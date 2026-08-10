import type { IExecuteFunctions, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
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

export async function puppetflowApiRequest(
	this: IExecuteFunctions,
	method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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
): Promise<{ body: Buffer; headers: Record<string, string> }> {
	const credentials = await this.getCredentials('puppetflowApi') as {
		instanceUrl?: string;
		apiKey?: string;
	};
	const baseUrl = credentials?.instanceUrl?.replace(/\/$/, '');
	const url = `${baseUrl}${API_BASE}${path}`;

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
