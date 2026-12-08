import type { ILoadOptionsFunctions, INodeListSearchResult } from 'n8n-workflow';
import { getResourceId, puppetflowSearchRequest } from '../../utils';

export async function searchWorkspaces(
	this: ILoadOptionsFunctions,
	query?: string,
): Promise<INodeListSearchResult> {
	const workspaces = await puppetflowSearchRequest(this, '/workspaces', {
		limit: 100,
		search: query || undefined,
	});

	return {
		results: (Array.isArray(workspaces) ? workspaces : []).map((workspace: any) => ({
			name: workspace.name || workspace.id,
			value: workspace.id,
			description: workspace.lookup_key || workspace.id,
		})),
	};
}

export async function searchTeams(
	this: ILoadOptionsFunctions,
	query?: string,
): Promise<INodeListSearchResult> {
	let workspaceId = '';
	try {
		workspaceId = getResourceId(this.getNodeParameter('workspace', ''));
	} catch {
		// no workspace selected yet
	}
	if (!workspaceId) {
		return { results: [] };
	}

	const teams = await puppetflowSearchRequest(this, `/workspaces/${encodeURIComponent(workspaceId)}/teams`);
	const needle = (query || '').toLowerCase();

	return {
		results: (Array.isArray(teams) ? teams : [])
			.filter((team: any) => !needle || String(team.name || '').toLowerCase().includes(needle))
			.map((team: any) => ({
				name: team.name || team.id,
				value: team.id,
				description: team.id,
			})),
	};
}
