import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { flowOperations, flowParameters, executeFlowOperation } from './actions/flow/flow';
import { searchFlows, getFlowInputFields } from './actions/flow/search';
import { runOperations, runParameters, executeRunOperation } from './actions/run/run';
import { searchRuns } from './actions/run/search';
import { artifactOperations, artifactParameters, executeArtifactOperation } from './actions/artifact/artifact';
import { dataTableOperations, dataTableParameters, executeDataTableOperation } from './actions/dataTable/dataTable';
import {
	dataTableColumnOperations,
	dataTableColumnParameters,
	executeDataTableColumnOperation,
} from './actions/dataTable/column';
import {
	dataTableRowOperations,
	dataTableRowParameters,
	executeBulkRowInsert,
	executeDataTableRowOperation,
} from './actions/dataTable/row';
import {
	getDataTableColumnFields,
	getDataTableColumnOptions,
	searchDataTableColumns,
	searchDataTables,
} from './actions/dataTable/search';
import {
	executeMediaFolderOperation,
	executeMediaOperation,
	mediaFolderOperations,
	mediaFolderParameters,
	mediaOperations,
	mediaParameters,
} from './actions/media/media';
import {
	executeTeamOperation,
	executeWorkspaceMemberOperation,
	executeWorkspaceOperation,
	teamOperations,
	teamParameters,
	workspaceMemberOperations,
	workspaceMemberParameters,
	workspaceOperations,
	workspaceParameters,
} from './actions/workspace/workspace';
import { searchTeams, searchWorkspaces } from './actions/workspace/search';
import { executeUserOperation, userOperations, userParameters } from './actions/user/user';

type OperationExecutor = (
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
) => Promise<INodeExecutionData[]>;

const executors: Record<string, OperationExecutor> = {
	flow: function (itemIndex, operation) {
		return executeFlowOperation.call(this, this.getInputData()[itemIndex], itemIndex, operation);
	},
	run: function (itemIndex, operation) {
		return executeRunOperation.call(this, this.getInputData()[itemIndex], itemIndex, operation);
	},
	artifact: function (itemIndex, operation) {
		return executeArtifactOperation.call(this, this.getInputData()[itemIndex], itemIndex, operation);
	},
	dataTable: executeDataTableOperation,
	dataTableColumn: executeDataTableColumnOperation,
	dataTableRow: executeDataTableRowOperation,
	media: executeMediaOperation,
	mediaFolder: executeMediaFolderOperation,
	workspace: executeWorkspaceOperation,
	workspaceMember: executeWorkspaceMemberOperation,
	team: executeTeamOperation,
	user: executeUserOperation,
};

export class Puppetflow implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Puppetflow',
		name: 'puppetflow',
		// eslint-disable-next-line n8n-nodes-base/node-class-description-icon-not-svg
		icon: 'file:puppetflow.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Trigger browser automation flows, fetch runs and artifacts, and manage data tables, media and workspaces via the Puppetflow API',
		defaults: {
			name: 'Puppetflow',
		},
		inputs: ['main'],
		outputs: ['main'],
		usableAsTool: true,
		credentials: [
			{
				name: 'puppetflowApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Artifact', value: 'artifact' },
					{ name: 'Data Table', value: 'dataTable' },
					{ name: 'Data Table Column', value: 'dataTableColumn' },
					{ name: 'Data Table Row', value: 'dataTableRow' },
					{ name: 'Flow', value: 'flow' },
					{ name: 'Media', value: 'media' },
					{ name: 'Media Folder', value: 'mediaFolder' },
					{ name: 'Run', value: 'run' },
					{ name: 'Team', value: 'team' },
					{ name: 'User', value: 'user' },
					{ name: 'Workspace', value: 'workspace' },
					{ name: 'Workspace Member', value: 'workspaceMember' },
				],
				default: 'flow',
			},
			...flowOperations,
			...runOperations,
			...artifactOperations,
			...dataTableOperations,
			...dataTableColumnOperations,
			...dataTableRowOperations,
			...mediaOperations,
			...mediaFolderOperations,
			...workspaceOperations,
			...workspaceMemberOperations,
			...teamOperations,
			...userOperations,
			...flowParameters,
			...runParameters,
			...artifactParameters,
			...dataTableParameters,
			...dataTableColumnParameters,
			...dataTableRowParameters,
			...mediaParameters,
			...mediaFolderParameters,
			...workspaceParameters,
			...workspaceMemberParameters,
			...teamParameters,
			...userParameters,
		],
	};

	methods = {
		listSearch: {
			searchFlows,
			searchRuns,
			searchWorkspaces,
			searchTeams,
			searchDataTables,
			searchDataTableColumns,
		},
		loadOptions: {
			getDataTableColumnOptions,
		},
		resourceMapping: {
			getFlowInputFields,
			getDataTableColumnFields,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0, 'flow') as string;
		const execute = executors[resource];

		if (!execute) {
			throw new NodeOperationError(this.getNode(), `Unsupported resource: ${resource}`);
		}

		if (resource === 'dataTableRow' && this.getNodeParameter('operation', 0, '') === 'insertMany') {
			try {
				return [await executeBulkRowInsert.call(this)];
			} catch (error) {
				if (this.continueOnFail()) {
					return [items.map((_, item) => ({ json: { error: (error as Error).message }, pairedItem: item }))];
				}
				throw error;
			}
		}

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i, '') as string;
				returnData.push(...await execute.call(this, i, operation));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: i,
					});
				} else {
					if ((error as NodeOperationError).context) {
						(error as NodeOperationError).context.itemIndex = i;
						throw error;
					}
					throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				}
			}
		}

		return [returnData];
	}
}
