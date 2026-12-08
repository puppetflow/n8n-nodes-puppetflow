import type {
	FieldType,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
	ResourceMapperFields,
} from 'n8n-workflow';
import { getResourceId, puppetflowSearchRequest } from '../../utils';

interface DataTableColumn {
	id: string;
	name: string;
	type: string;
}

function selectedId(ctx: ILoadOptionsFunctions, name: string): string {
	try {
		return getResourceId(ctx.getNodeParameter(name, ''));
	} catch {
		return '';
	}
}

async function workspaceIds(ctx: ILoadOptionsFunctions): Promise<{ id: string; name: string }[]> {
	const selected = selectedId(ctx, 'workspace');
	if (selected) {
		return [{ id: selected, name: '' }];
	}
	const workspaces = await puppetflowSearchRequest(ctx, '/workspaces', { limit: 100 });

	return (Array.isArray(workspaces) ? workspaces : []).map((workspace: any) => ({
		id: workspace.id,
		name: workspace.name || workspace.id,
	}));
}

/** Lists the tables of the selected workspace, or of every workspace the API key can see. */
export async function searchDataTables(
	this: ILoadOptionsFunctions,
	query?: string,
): Promise<INodeListSearchResult> {
	const workspaces = await workspaceIds(this);
	const pages = await Promise.all(workspaces.map(async (workspace) => {
		const page = await puppetflowSearchRequest(this, `/workspaces/${encodeURIComponent(workspace.id)}/data-tables`, {
			per_page: 100,
			search: query || undefined,
		});

		return (Array.isArray(page?.data) ? page.data : []).map((table: any) => ({
			name: workspace.name && workspaces.length > 1 ? `${table.name} (${workspace.name})` : table.name,
			value: table.id,
			description: [table.group, `${table.rows_count ?? 0} rows`].filter(Boolean).join(' · ') || table.id,
		}));
	}));

	return { results: pages.flat() };
}

async function tableColumns(ctx: ILoadOptionsFunctions): Promise<DataTableColumn[]> {
	const tableId = selectedId(ctx, 'dataTable');
	if (!tableId) {
		return [];
	}
	const columns = await puppetflowSearchRequest(ctx, `/data-tables/${encodeURIComponent(tableId)}/columns`);

	return Array.isArray(columns) ? columns : [];
}

export async function searchDataTableColumns(
	this: ILoadOptionsFunctions,
	query?: string,
): Promise<INodeListSearchResult> {
	const needle = (query || '').toLowerCase();

	return {
		results: (await tableColumns(this))
			.filter((column) => !needle || column.name.toLowerCase().includes(needle))
			.map((column) => ({ name: column.name, value: column.id, description: column.type })),
	};
}

export async function getDataTableColumnOptions(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const columns = (await tableColumns(this)).map((column) => ({
		name: column.name,
		value: column.name,
		description: column.type,
	}));

	return [
		...columns,
		{ name: 'ID', value: 'id', description: 'System column' },
		{ name: 'Created At', value: 'created_at', description: 'System column' },
		{ name: 'Updated At', value: 'updated_at', description: 'System column' },
	];
}

function fieldType(type: string): FieldType {
	if (type === 'number') return 'number';
	if (type === 'boolean') return 'boolean';
	if (type === 'datetime') return 'dateTime';
	return 'string';
}

export async function getDataTableColumnFields(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
	return {
		fields: (await tableColumns(this)).map((column) => ({
			id: column.name,
			displayName: column.name,
			required: false,
			defaultMatch: false,
			display: true,
			type: fieldType(column.type),
			canBeUsedToMatch: true,
		})),
	};
}
