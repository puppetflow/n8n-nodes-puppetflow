import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	compact,
	getResourceId,
	limitParameter,
	parseJsonParameter,
	puppetflowApiRequest,
	showFor,
	splitList,
	toItems,
} from '../../utils';
import { workspaceLocator } from '../common';

const WORKSPACE = 'workspace';
const MEMBER = 'workspaceMember';
const TEAM = 'team';

const ROLE_OPTIONS = [
	{ name: 'Admin', value: 'admin' },
	{ name: 'Manager', value: 'manager' },
	{ name: 'Member', value: 'member' },
];

const workspaceFields: INodeProperties[] = [
	{ displayName: 'Default Language', name: 'default_language', type: 'string', default: '', placeholder: 'e.g. fr-FR' },
	{ displayName: 'Default User Agent', name: 'default_user_agent', type: 'string', default: '' },
	{ displayName: 'Expires At', name: 'expires_at', type: 'dateTime', default: '' },
	{
		displayName: 'Lookup Key',
		name: 'lookup_key',
		type: 'string',
		default: '',
		description: 'Your own unique key for the workspace. Creating with an existing key updates that workspace instead.',
	},
	{ displayName: 'Require Two-Factor', name: 'require_two_factor', type: 'boolean', default: false, description: 'Whether members must enable two-factor authentication' },
	{ displayName: 'Viewport Height', name: 'viewport_height', type: 'number', default: 1080, typeOptions: { minValue: 200, maxValue: 2160 } },
	{ displayName: 'Viewport Width', name: 'viewport_width', type: 'number', default: 1920, typeOptions: { minValue: 320, maxValue: 3840 } },
];

export const workspaceOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(WORKSPACE),
		options: [
			{
				name: 'Create or Update',
				value: 'upsert',
				description: 'Create a new record, or update the current one if it already exists (upsert)',
				action: 'Create or update a workspace',
			},
			{ name: 'Get', value: 'get', description: 'Get a workspace', action: 'Get a workspace' },
			{ name: 'Get Many', value: 'getMany', description: 'List the workspaces the API key can access', action: 'Get many workspaces' },
			{ name: 'Update', value: 'update', description: 'Update a workspace', action: 'Update a workspace' },
		],
		default: 'getMany',
	},
];

export const workspaceMemberOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(MEMBER),
		options: [
			{ name: 'Add', value: 'add', description: 'Add or invite a member by email', action: 'Add a workspace member' },
			{ name: 'Get', value: 'get', description: 'Get a workspace member', action: 'Get a workspace member' },
			{ name: 'Get Many', value: 'getMany', description: 'List the members of a workspace', action: 'Get many workspace members' },
			{ name: 'Remove', value: 'remove', description: 'Remove a member from a workspace', action: 'Remove a workspace member' },
			{ name: 'Set Teams', value: 'setTeams', description: 'Replace the teams of a member', action: 'Set the teams of a workspace member' },
			{ name: 'Update Role', value: 'update', description: 'Change the role of a member', action: 'Update a workspace member role' },
		],
		default: 'getMany',
	},
];

export const teamOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(TEAM),
		options: [
			{ name: 'Add Members', value: 'addMembers', description: 'Add members to a team', action: 'Add members to a team' },
			{ name: 'Create', value: 'create', description: 'Create a team in a workspace', action: 'Create a team' },
			{ name: 'Get', value: 'get', description: 'Get a team with its members', action: 'Get a team' },
			{ name: 'Get Many', value: 'getMany', description: 'List the teams of a workspace', action: 'Get many teams' },
			{ name: 'Rename', value: 'update', description: 'Rename a team', action: 'Rename a team' },
			{ name: 'Replace Members', value: 'replaceMembers', description: 'Replace all the members of a team', action: 'Replace the members of a team' },
		],
		default: 'getMany',
	},
];

export const workspaceParameters: INodeProperties[] = [
	workspaceLocator(WORKSPACE, ['get', 'update']),
	{
		displayName: 'Name',
		name: 'workspaceName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(WORKSPACE, ['upsert']),
	},
	{
		displayName: 'Additional Fields',
		name: 'workspaceAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(WORKSPACE, ['upsert']),
		options: workspaceFields,
	},
	{
		displayName: 'Update Fields',
		name: 'workspaceUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(WORKSPACE, ['update']),
		options: [{ displayName: 'Name', name: 'name', type: 'string', default: '' }, ...workspaceFields],
	},
	{
		displayName: 'Additional JSON Settings',
		name: 'workspaceSettingsJson',
		type: 'json',
		default: '{}',
		description: 'Any other workspace setting from the API reference (retention, timeouts, retries, icon...), merged last',
		displayOptions: showFor(WORKSPACE, ['upsert', 'update']),
	},
	{
		displayName: 'Search',
		name: 'workspaceSearch',
		type: 'string',
		default: '',
		description: 'Matches the name, slug, lookup key or ID',
		displayOptions: showFor(WORKSPACE, ['getMany']),
	},
	limitParameter(WORKSPACE, ['getMany']),
];

export const workspaceMemberParameters: INodeProperties[] = [
	workspaceLocator(MEMBER, ['add', 'get', 'getMany', 'remove', 'setTeams', 'update']),
	{
		displayName: 'Member User ID',
		name: 'memberId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(MEMBER, ['get', 'remove', 'setTeams', 'update']),
	},
	{
		displayName: 'Email',
		name: 'memberEmail',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		displayOptions: showFor(MEMBER, ['add']),
	},
	{
		displayName: 'Role',
		name: 'memberRole',
		type: 'options',
		default: 'member',
		options: ROLE_OPTIONS,
		description: 'Admin and Manager are only available when workspace roles are enabled',
		displayOptions: showFor(MEMBER, ['add', 'update']),
	},
	{
		displayName: 'Team IDs',
		name: 'memberTeamIds',
		type: 'string',
		default: '',
		description: 'Comma-separated team IDs. Leave empty to remove the member from every team.',
		displayOptions: showFor(MEMBER, ['setTeams']),
	},
	{
		displayName: 'Search',
		name: 'memberSearch',
		type: 'string',
		default: '',
		description: 'Matches the name or email',
		displayOptions: showFor(MEMBER, ['getMany']),
	},
	limitParameter(MEMBER, ['getMany']),
];

export const teamParameters: INodeProperties[] = [
	workspaceLocator(TEAM, ['create', 'getMany']),
	{
		displayName: 'Team ID',
		name: 'teamId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(TEAM, ['get', 'update', 'addMembers', 'replaceMembers']),
	},
	{
		displayName: 'Name',
		name: 'teamName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(TEAM, ['create', 'update']),
	},
	{
		displayName: 'Member User IDs',
		name: 'teamMemberIds',
		type: 'string',
		default: '',
		description: 'Comma-separated user IDs of workspace members',
		displayOptions: showFor(TEAM, ['addMembers', 'replaceMembers']),
	},
];

function workspaceId(ctx: IExecuteFunctions, itemIndex: number): string {
	return encodeURIComponent(getResourceId(ctx.getNodeParameter('workspace', itemIndex)));
}

function workspaceBody(ctx: IExecuteFunctions, itemIndex: number, fields: IDataObject): IDataObject {
	const settings = parseJsonParameter<IDataObject>(ctx, 'workspaceSettingsJson', itemIndex, {});

	return { ...compact(fields, ['default_language', 'default_user_agent', 'expires_at', 'lookup_key']), ...settings };
}

export async function executeWorkspaceOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	switch (operation) {
		case 'getMany': {
			const qs = { search: this.getNodeParameter('workspaceSearch', itemIndex, '') as string, limit: this.getNodeParameter('limit', itemIndex, 50) as number };
			return toItems(await puppetflowApiRequest.call(this, 'GET', '/workspaces', undefined, qs), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', `/workspaces/${workspaceId(this, itemIndex)}`), itemIndex);
		case 'upsert': {
			const fields = this.getNodeParameter('workspaceAdditionalFields', itemIndex, {}) as IDataObject;
			const body = workspaceBody(this, itemIndex, { ...fields, name: this.getNodeParameter('workspaceName', itemIndex) as string });
			return toItems(await puppetflowApiRequest.call(this, 'POST', '/workspaces', body), itemIndex);
		}
		case 'update': {
			const fields = this.getNodeParameter('workspaceUpdateFields', itemIndex, {}) as IDataObject;
			const body = workspaceBody(this, itemIndex, fields);
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', `/workspaces/${workspaceId(this, itemIndex)}`, body), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

export async function executeWorkspaceMemberOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const membersPath = `/workspaces/${workspaceId(this, itemIndex)}/members`;
	const memberPath = () => `${membersPath}/${encodeURIComponent(this.getNodeParameter('memberId', itemIndex) as string)}`;
	const role = () => this.getNodeParameter('memberRole', itemIndex, 'member') as string;

	switch (operation) {
		case 'getMany': {
			const qs = { search: this.getNodeParameter('memberSearch', itemIndex, '') as string, limit: this.getNodeParameter('limit', itemIndex, 50) as number };
			return toItems(await puppetflowApiRequest.call(this, 'GET', membersPath, undefined, qs), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', memberPath()), itemIndex);
		case 'add': {
			const body = { email: this.getNodeParameter('memberEmail', itemIndex) as string, role: role() };
			return toItems(await puppetflowApiRequest.call(this, 'POST', membersPath, body), itemIndex);
		}
		case 'update':
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', memberPath(), { role: role() }), itemIndex);
		case 'remove':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', memberPath()), itemIndex);
		case 'setTeams': {
			const teamIds = splitList(this.getNodeParameter('memberTeamIds', itemIndex, ''));
			return toItems(await puppetflowApiRequest.call(this, 'PUT', `${memberPath()}/teams`, { team_ids: teamIds }), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

export async function executeTeamOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const teamPath = () => `/teams/${encodeURIComponent(this.getNodeParameter('teamId', itemIndex) as string)}`;
	const memberIds = () => splitList(this.getNodeParameter('teamMemberIds', itemIndex, ''));

	switch (operation) {
		case 'getMany':
			return toItems(await puppetflowApiRequest.call(this, 'GET', `/workspaces/${workspaceId(this, itemIndex)}/teams`), itemIndex);
		case 'create': {
			const body = { name: this.getNodeParameter('teamName', itemIndex) as string };
			return toItems(await puppetflowApiRequest.call(this, 'POST', `/workspaces/${workspaceId(this, itemIndex)}/teams`, body), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', teamPath()), itemIndex);
		case 'update': {
			const body = { name: this.getNodeParameter('teamName', itemIndex) as string };
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', teamPath(), body), itemIndex);
		}
		case 'addMembers':
			return toItems(await puppetflowApiRequest.call(this, 'POST', `${teamPath()}/members`, { member_ids: memberIds() }), itemIndex);
		case 'replaceMembers':
			return toItems(await puppetflowApiRequest.call(this, 'PUT', `${teamPath()}/members`, { member_ids: memberIds() }), itemIndex);
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}
