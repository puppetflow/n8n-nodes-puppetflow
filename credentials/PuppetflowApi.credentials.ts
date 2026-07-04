import {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PuppetflowApi implements ICredentialType {
	name = 'puppetflowApi';
	displayName = 'Puppetflow API';
	icon: Icon = { light: 'file:puppetflow.svg', dark: 'file:puppetflow.svg' };
	documentationUrl = 'https://puppetflow.com/';
	properties: INodeProperties[] = [
		{
			displayName: 'Instance URL',
			name: 'instanceUrl',
			type: 'string',
			required: true,
			typeOptions: {
				url: true,
			},
			default: 'https://your-team.puppetflow.com',
			description: 'Your Puppetflow instance URL (e.g. https://your-team.puppetflow.com)',
			placeholder: 'https://your-team.puppetflow.com',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			required: true,
			default: '',
			description: 'API key generated from your Puppetflow profile page',
			placeholder: 'Enter your API key here',
		},
	];
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'Authorization': '=Bearer {{ $credentials?.apiKey }}',
			},
		},
	};
	test: ICredentialTestRequest = {
		request: {
			method: 'GET',
			baseURL: '={{$credentials?.instanceUrl}}',
			url: '/api/v1/flows',
			ignoreHttpStatusErrors: true,
			skipSslCertificateValidation: true
		},
	};
}
