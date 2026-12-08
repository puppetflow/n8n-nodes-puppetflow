<a href="https://puppetflow.com"><img src="https://www.puppetflow.com/img/puppetflow-promo-banner.png" width="100%" alt="Puppetflow" /></a>

# n8n-nodes-puppetflow

This is an n8n community node. It lets you use the [Puppetflow](https://puppetflow.com/) browser automation API in your n8n workflows.

Puppetflow is a browser automation platform that lets you trigger flows, monitor runs, and retrieve artifacts (screenshots, downloads, recordings).

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation)  
[Operations](#operations)  
[Credentials](#credentials)  
[Compatibility](#compatibility)  
[Usage](#usage)  
[Resources](#resources)  

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

## Operations

> Flow
- Trigger a flow (with optional JSON input), optionally polling until it completes
- Search flows, get a flow, list flow folders
- List, get and restore published versions

> Run
- List runs (paginated, with status filter)
- Get a run
- Get run result (output, timing, status)

> Artifact
- List artifacts (screenshots or downloads)
- Download a specific artifact file
- Download session recording (video/mp4)

> Data Table
- Create, get, list, update and delete tables
- Export the rows as a CSV, JSON or XML file, optionally filtered or limited to row IDs
- Manage columns (create, rename, move, reorder, delete)
- Read, insert (one per item or in bulk), update, upsert and delete rows with filters

> Media
- Upload binary files, download them, read or replace text content
- List, update and delete media, manage media folders

> Workspace, Member, Team, User
- List, get, create or update workspaces (by lookup key)
- Add, update, remove members and set their teams
- Create, rename teams and manage their members
- List, create and update users, issue login links

## Credentials

To use this node, you need:

1. A Puppetflow account at [puppetflow.com](https://puppetflow.com/)
2. Your instance URL (e.g. `https://your-team.puppetflow.com`)
3. An API key generated from your profile page

## Compatibility

This node is compatible with n8n version 1.0.0 and above.

## Usage

1. **Trigger a flow**: Start a browser automation flow by its ID. Optionally pass JSON input data.
2. **Monitor runs**: List all runs for a flow (filter by status), get details of a specific run, or fetch the output of a completed run.
3. **Download artifacts**: Retrieve screenshots, downloaded files, or session recordings from completed runs.

## Development

```bash
npm install
npm link
npm run dev
```

In a separate terminal, link the package into your n8n custom nodes directory:

```bash
cd ~/.n8n
mkdir -p custom && cd custom
npm init -y
npm link n8n-nodes-puppetflow
n8n start
```

## Resources

* [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
* [Puppetflow website](https://puppetflow.com/)
