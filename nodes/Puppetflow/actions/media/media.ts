import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	compact,
	filenameFromDisposition,
	getResourceId,
	paginationParameters,
	puppetflowApiRequest,
	puppetflowApiRequestBinary,
	puppetflowApiRequestMultipart,
	puppetflowPaginate,
	showFor,
	splitList,
	toItems,
	visibilityField,
	type MultipartFile,
} from '../../utils';
import { workspaceLocator } from '../common';

const MEDIA = 'media';
const FOLDER = 'mediaFolder';

const placementFields: INodeProperties[] = [
	{
		displayName: 'Owner User ID',
		name: 'user_id',
		type: 'string',
		default: '',
		description: 'Member whose personal space receives the item. Cannot be combined with a folder.',
	},
	{
		displayName: 'Team ID',
		name: 'team_id',
		type: 'string',
		default: '',
		description: 'Team space receiving the item, used with the Team visibility. Cannot be combined with a folder.',
	},
	{ ...visibilityField, description: 'Cannot be combined with a folder' },
];

export const mediaOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(MEDIA),
		options: [
			{ name: 'Delete', value: 'delete', description: 'Delete a media file', action: 'Delete a media file' },
			{
				name: 'Delete Many',
				value: 'deleteMany',
				description: 'Delete several media files and folders at once',
				action: 'Delete many media files',
			},
			{ name: 'Download', value: 'download', description: 'Download a media file', action: 'Download a media file' },
			{ name: 'Get', value: 'get', description: 'Get the metadata of a media file', action: 'Get a media file' },
			{ name: 'Get Many', value: 'getMany', description: 'List the media of a workspace', action: 'Get many media files' },
			{
				name: 'Get Text Content',
				value: 'getContent',
				description: 'Read the content of a text media file',
				action: 'Get the text content of a media file',
			},
			{ name: 'Update', value: 'update', description: 'Update the metadata or location of a media file', action: 'Update a media file' },
			{
				name: 'Update Text Content',
				value: 'updateContent',
				description: 'Replace the content of a text media file',
				action: 'Update the text content of a media file',
			},
			{ name: 'Upload', value: 'upload', description: 'Upload binary files as media', action: 'Upload media files' },
		],
		default: 'upload',
	},
];

export const mediaFolderOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(FOLDER),
		options: [
			{ name: 'Create', value: 'create', description: 'Create a media folder', action: 'Create a media folder' },
			{ name: 'Delete', value: 'delete', description: 'Delete a media folder and its content', action: 'Delete a media folder' },
			{ name: 'Get', value: 'get', description: 'Get a media folder', action: 'Get a media folder' },
			{ name: 'Get Many', value: 'getMany', description: 'List the media folders of a workspace', action: 'Get many media folders' },
			{ name: 'Update', value: 'update', description: 'Rename or move a media folder', action: 'Update a media folder' },
		],
		default: 'getMany',
	},
];

export const mediaParameters: INodeProperties[] = [
	workspaceLocator(MEDIA, ['getMany', 'upload', 'deleteMany']),
	{
		displayName: 'Media ID',
		name: 'mediaId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(MEDIA, ['get', 'update', 'delete', 'download', 'getContent', 'updateContent']),
	},
	{
		displayName: 'Input Binary Fields',
		name: 'binaryProperties',
		type: 'string',
		required: true,
		default: 'data',
		description: 'Comma-separated names of the input binary fields to upload',
		displayOptions: showFor(MEDIA, ['upload']),
	},
	{
		displayName: 'Options',
		name: 'mediaUploadOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(MEDIA, ['upload']),
		options: [
			{ displayName: 'Folder ID', name: 'folder_id', type: 'string', default: '', description: 'Folder receiving the files' },
			...placementFields,
		],
	},
	{
		displayName: 'Put Output File in Field',
		name: 'binaryProperty',
		type: 'string',
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: showFor(MEDIA, ['download']),
	},
	{
		displayName: 'Content',
		name: 'textContent',
		type: 'string',
		default: '',
		typeOptions: { rows: 6 },
		description: 'New content of the text file',
		displayOptions: showFor(MEDIA, ['updateContent']),
	},
	{
		displayName: 'Media IDs',
		name: 'mediaIds',
		type: 'string',
		default: '',
		description: 'Comma-separated media IDs to delete (up to 200)',
		displayOptions: showFor(MEDIA, ['deleteMany']),
	},
	{
		displayName: 'Folder IDs',
		name: 'mediaFolderIds',
		type: 'string',
		default: '',
		description: 'Comma-separated folder IDs to delete with their content (up to 200)',
		displayOptions: showFor(MEDIA, ['deleteMany']),
	},
	{
		displayName: 'Update Fields',
		name: 'mediaUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(MEDIA, ['update']),
		options: [
			{ displayName: 'Alt Text', name: 'alt_text', type: 'string', default: '' },
			{ displayName: 'Description', name: 'description', type: 'string', default: '', typeOptions: { rows: 3 } },
			{ displayName: 'Folder ID', name: 'folder_id', type: 'string', default: '', description: 'Folder to move the file to. Leave empty to move it out of its folder.' },
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Tags', name: 'tags', type: 'string', default: '', description: 'Comma-separated tags, replacing the current ones' },
			...placementFields,
		],
	},
	{
		displayName: 'Filters',
		name: 'mediaFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(MEDIA, ['getMany']),
		options: [
			{ displayName: 'Folder ID', name: 'folder_id', type: 'string', default: '' },
			{ displayName: 'MIME Type', name: 'mime_type', type: 'string', default: '', placeholder: 'e.g. image/', description: 'MIME type prefix' },
			{ displayName: 'Search', name: 'search', type: 'string', default: '', description: 'Matches the name or the original file name' },
			{ displayName: 'Tag', name: 'tag', type: 'string', default: '' },
			{ displayName: 'Team ID', name: 'team_id', type: 'string', default: '' },
			visibilityField,
		],
	},
	...paginationParameters(MEDIA, ['getMany']),
];

export const mediaFolderParameters: INodeProperties[] = [
	workspaceLocator(FOLDER, ['getMany', 'create']),
	{
		displayName: 'Folder ID',
		name: 'mediaFolderId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(FOLDER, ['get', 'update', 'delete']),
	},
	{
		displayName: 'Name',
		name: 'mediaFolderName',
		type: 'string',
		required: true,
		default: '',
		displayOptions: showFor(FOLDER, ['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'mediaFolderAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(FOLDER, ['create']),
		options: [
			{ displayName: 'Parent Folder ID', name: 'parent_id', type: 'string', default: '' },
			...placementFields,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'mediaFolderUpdateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(FOLDER, ['update']),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Parent Folder ID', name: 'parent_id', type: 'string', default: '', description: 'Leave empty to move the folder to the root' },
			{ displayName: 'Sort Order', name: 'sort_order', type: 'number', default: 0, typeOptions: { minValue: 0 } },
			...placementFields,
		],
	},
	{
		displayName: 'Filters',
		name: 'mediaFolderFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(FOLDER, ['getMany']),
		options: [
			{ displayName: 'Parent Folder ID', name: 'parent_id', type: 'string', default: '' },
			{ displayName: 'Search', name: 'search', type: 'string', default: '' },
			{ displayName: 'Team ID', name: 'team_id', type: 'string', default: '' },
			visibilityField,
		],
	},
	...paginationParameters(FOLDER, ['getMany']),
];

function workspacePath(ctx: IExecuteFunctions, itemIndex: number, suffix: string): string {
	return `/workspaces/${encodeURIComponent(getResourceId(ctx.getNodeParameter('workspace', itemIndex)))}/${suffix}`;
}

export async function executeMediaOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const mediaPath = () => `/media/${encodeURIComponent(this.getNodeParameter('mediaId', itemIndex) as string)}`;

	switch (operation) {
		case 'getMany': {
			const filters = compact(this.getNodeParameter('mediaFilters', itemIndex, {}) as IDataObject);
			return toItems(await puppetflowPaginate.call(this, workspacePath(this, itemIndex, 'media'), filters, itemIndex), itemIndex);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', mediaPath()), itemIndex);
		case 'upload':
			return uploadMedia.call(this, itemIndex);
		case 'update': {
			const fields = this.getNodeParameter('mediaUpdateFields', itemIndex, {}) as IDataObject;
			const body = compact(
				fields.tags === undefined ? fields : { ...fields, tags: splitList(fields.tags) },
				['alt_text', 'description', 'folder_id', 'team_id'],
			);
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', mediaPath(), body), itemIndex);
		}
		case 'delete':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', mediaPath()), itemIndex);
		case 'deleteMany': {
			const ids = splitList(this.getNodeParameter('mediaIds', itemIndex, ''));
			const folderIds = splitList(this.getNodeParameter('mediaFolderIds', itemIndex, ''));
			if (ids.length === 0 && folderIds.length === 0) {
				throw new NodeOperationError(this.getNode(), 'Set at least one media ID or folder ID', { itemIndex });
			}
			const body = {
				...(ids.length > 0 ? { ids } : {}),
				...(folderIds.length > 0 ? { folder_ids: folderIds } : {}),
			};
			return toItems(
				await puppetflowApiRequest.call(this, 'POST', workspacePath(this, itemIndex, 'media/batch-delete'), body),
				itemIndex,
			);
		}
		case 'download': {
			const binaryProperty = this.getNodeParameter('binaryProperty', itemIndex, 'data') as string;
			const response = await puppetflowApiRequestBinary.call(this, `${mediaPath()}/download`);
			const fileName = filenameFromDisposition(response.headers?.['content-disposition'])
				|| String(this.getNodeParameter('mediaId', itemIndex));
			const contentType = String(response.headers?.['content-type'] || 'application/octet-stream').split(';')[0];
			const binaryData = await this.helpers.prepareBinaryData(Buffer.from(response.body), fileName, contentType);
			return [{
				json: { media_id: this.getNodeParameter('mediaId', itemIndex) as string, file_name: fileName },
				binary: { [binaryProperty]: binaryData },
				pairedItem: itemIndex,
			}];
		}
		case 'getContent':
			return toItems(await puppetflowApiRequest.call(this, 'GET', `${mediaPath()}/content`), itemIndex);
		case 'updateContent': {
			const content = this.getNodeParameter('textContent', itemIndex, '') as string;
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', `${mediaPath()}/content`, { content }), itemIndex);
		}
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}

async function uploadMedia(this: IExecuteFunctions, itemIndex: number): Promise<INodeExecutionData[]> {
	const fieldNames = splitList(this.getNodeParameter('binaryProperties', itemIndex, 'data'));
	if (fieldNames.length === 0) {
		throw new NodeOperationError(this.getNode(), 'Set at least one input binary field', { itemIndex });
	}

	const files: MultipartFile[] = [];
	for (const fieldName of fieldNames) {
		const binary = this.helpers.assertBinaryData(itemIndex, fieldName);
		files.push({
			field: 'files[]',
			filename: binary.fileName || fieldName,
			contentType: binary.mimeType || 'application/octet-stream',
			data: await this.helpers.getBinaryDataBuffer(itemIndex, fieldName),
		});
	}

	const options = this.getNodeParameter('mediaUploadOptions', itemIndex, {}) as Record<string, string>;
	const fields = compact(options) as Record<string, string>;
	const response = await puppetflowApiRequestMultipart.call(this, workspacePath(this, itemIndex, 'media'), fields, files) as {
		media?: IDataObject[];
	};

	return toItems(Array.isArray(response?.media) ? response.media : response, itemIndex);
}

export async function executeMediaFolderOperation(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<INodeExecutionData[]> {
	const folderPath = () => `/media-folders/${encodeURIComponent(this.getNodeParameter('mediaFolderId', itemIndex) as string)}`;

	switch (operation) {
		case 'getMany': {
			const filters = compact(this.getNodeParameter('mediaFolderFilters', itemIndex, {}) as IDataObject);
			return toItems(
				await puppetflowPaginate.call(this, workspacePath(this, itemIndex, 'media-folders'), filters, itemIndex),
				itemIndex,
			);
		}
		case 'get':
			return toItems(await puppetflowApiRequest.call(this, 'GET', folderPath()), itemIndex);
		case 'create': {
			const body = compact({
				...(this.getNodeParameter('mediaFolderAdditionalFields', itemIndex, {}) as IDataObject),
				name: this.getNodeParameter('mediaFolderName', itemIndex) as string,
			});
			return toItems(await puppetflowApiRequest.call(this, 'POST', workspacePath(this, itemIndex, 'media-folders'), body), itemIndex);
		}
		case 'update': {
			const fields = this.getNodeParameter('mediaFolderUpdateFields', itemIndex, {}) as IDataObject;
			return toItems(await puppetflowApiRequest.call(this, 'PATCH', folderPath(), compact(fields, ['parent_id', 'team_id'])), itemIndex);
		}
		case 'delete':
			return toItems(await puppetflowApiRequest.call(this, 'DELETE', folderPath()), itemIndex);
		default:
			throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`);
	}
}
