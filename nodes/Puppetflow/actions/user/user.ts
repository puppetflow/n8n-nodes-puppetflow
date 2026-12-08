import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { compact, limitParameter, puppetflowApiRequest, showFor, splitList, toItems } from '../../utils';

const RESOURCE = 'user';

const userFields: INodeProperties[] = [
	{ displayName: 'Can Create Workspace', name: 'can_create_workspace', type: 'boolean', default: false, description: 'Whether the user may create workspaces' },
	{ displayName: 'First Name', name: 'first_name', type: 'string', default: '' },
	{ displayName: 'Last Name', name: 'last_name', type: 'string', default: '' },
	{ displayName: 'Name', name: 'name', type: 'string', default: '', description: 'Display name. Defaults to the first and last names.' },
	{
		displayName: 'Role',
		name: 'role',
		type: 'options',
		default: 'member',
		options: [
			{ name: 'Instance Admin', value: 'admin' },
			{ name: 'Member', value: 'member' },
		],
	},
	{ displayName: 'Team IDs', name: 'team_ids', type: 'string', default: '', description: 'Comma-separated team IDs the user belongs to' },
	{ displayName: 'Timezone', name: 'timezone', type: 'string', default: '', placeholder: 'e.g. Europe/Paris' },
	{
		displayName: 'Workspaces (JSON)',
		name: 'workspaces',
		type: 'json',
		default: '[]',
		hint: 'Format: [{"id": "01J...", "role": "member"}]',
		description: 'Workspace memberships, replacing the current ones',
	},
];

export const userOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(RESOURCE),
		options: [
			{ name: 'Create', value: 'create', description: 'Create a user (instance admins only)', action: 'Create a user' },
			{ name: 'Get', value: 'get', description: 'Get a user', action: 'Get a user' },
			{ name: 'Get Login Link', value: 'getLoginLink', description: 'Issue a one-time sign-in link for a user', action: 'Get a login link for a user' },
			{ name: 'Get Many', value: 'getMany', description: 'List the users of the instance', action: 'Get many users' },
			{ name: 'Update', value: 'update', description: 'Update a user', action: 'Update a user' },
		],
		default: 'getMany',
	},
];

export const userParameters: INodeProperties[] = [
	{
		displayName: 'User ID',
		name: 'userId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(RESOURCE, ['get', 'update', 'getLoginLink']),
	},
	{
		displayName: 'Email',
		name: 'userEmail',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Password',
		name: 'userPassword',
		type: 'string',
		typeOptions: { password: true },
		required: true,
		default: '',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'userAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['create']),
		options: userFields,
	},
	{
		displayName: 'Update Fields',
		name: 'userUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(RESOURCE, ['update']),
		options: [
			{ displayName: 'Email', name: 'email', type: 'string', placeholder: 'name@email.com', default: '' },
			{ displayName: 'Password', name: 'password', type: 'string', typeOptions: { password: true }, default: '' },
			...userFields,
		],
	},
	{
		displayName: 'Workspace ID',
		name: 'loginWorkspaceId',
		type: 'string',
		default: '',
		description: 'Workspace to open after signing in',
		displayOptions: showFor(RESOURCE, ['getLoginLink']),
	},
	{
		displayName: 'Search',
		name: 'userSearch',
		type: 'string',
		default: '',
		description: 'Matches the name or email',
		displayOptions: showFor(RESOURCE, ['getMany']),
	},
	limitParameter(RESOURCE, ['getMany']),
];

function userBody(ctx: IExecuteFunctions, itemIndex: number, fields: IDataObject): IDataObject {
	const body = compact(fields, ['first_name', 'last_name']);
	if (fields.team_ids !== undefined) {
		body.team_ids = splitList(fields.team_ids);
	}
	if (fields.workspaces !== undefined) {
		const workspaces = typeof fields.workspaces === 'string' ? fields.workspaces : JSON.stringify(fields.workspaces);
		try {
			body.workspaces = JSON.parse(workspaces || '[]');
		} catch {
			throw new NodeOperationError(ctx.getNode(), 'Invalid JSON in "Workspaces (JSON)"', { itemIndex });
		}
	}

	return body;
}

export async function executeUserOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const userPath = () => `/users/${encodeURIComponent(this.getNodeParameter('userId', itemIndex) as string)}`;

	switch (operation) {
		case 'getMany': {
			const qs = { search: this.getNodeParameter('userSearch', itemIndex, '') as string, limit: this.getNodeParameter('limit', itemIndex, 50) as number };
			return toItems(await puppetflowApiRequest.call(this, 'GET', '/users', undefined, qs), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', userPath()), itemIndex);
		case 'create': {
			const body = userBody(this, itemIndex, {
				...(this.getNodeParameter('userAdditionalFields', itemIndex, {}) as IDataObject),
				email: this.getNodeParameter('userEmail', itemIndex) as string,
				password: this.getNodeParameter('userPassword', itemIndex) as string,
			});
			return toItems(await puppetflowApiRequest.call(this, 'POST', '/users', body), itemIndex);
		}
		case 'update': {
			const body = userBody(this, itemIndex, this.getNodeParameter('userUpdateFields', itemIndex, {}) as IDataObject);
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', userPath(), body), itemIndex);
		}
		case 'getLoginLink': {
			const workspaceId = this.getNodeParameter('loginWorkspaceId', itemIndex, '') as string;
			const body = workspaceId ? { workspace_id: workspaceId } : {};
			return toItems(await puppetflowApiRequest.call(this, 'POST', `${userPath()}/login-link`, body), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}
