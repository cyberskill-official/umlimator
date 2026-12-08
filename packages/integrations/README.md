# `@cyberskill/umlimator-integrations`

Zero-dependency payload builders and formatters for integrating Umlimator into GitLab Merge Requests, Azure DevOps Pull Requests, Confluence/Jira, and Notion.

## Adapters

- **GitLab (`@cyberskill/umlimator-integrations/gitlab`)**: `formatGitLabMrNote`, `buildGitLabMrNotePayload`, `parseGitLabWebhookEvent`.
- **Azure DevOps (`@cyberskill/umlimator-integrations/azure-devops`)**: `formatAzureDevOpsPrComment`, `buildAzureDevOpsPrThreadPayload`, `buildAzureDevOpsPrStatusPayload`, `parseAzureDevOpsWebhookEvent`.
- **Confluence & Jira (`@cyberskill/umlimator-integrations/confluence-jira`)**: `buildConfluenceStorageMacro`, `getConfluenceForgeManifest`, `buildJiraIssuePanelAdf`.
- **Notion (`@cyberskill/umlimator-integrations/notion`)**: `buildNotionDiagramBlocks`, `buildNotionAppendChildrenPayload`.
