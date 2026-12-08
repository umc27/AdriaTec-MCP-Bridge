# GitHub repository setup

The first development snapshot is committed locally on branch main. The proposed GitHub repository name is:

https://github.com/umc27/adriatec-mcp-bridge

The repository does not exist on GitHub yet. The GitHub connection available to this workspace can read repositories and create/update files, but it does not expose a repository-creation action.

## Create the empty repository

1. Open https://github.com/new while signed into umc27.
2. Repository name: adriatec-mcp-bridge.
3. Description: Local, least-privilege MCP server for explicitly shared computer resources.
4. Keep it Private during the experimental MVP and security review.
5. Do not initialize it with a README, .gitignore or license; those files already exist in the local repository.

## Push the local commits

The local repository has origin preconfigured. From a terminal:

```bash
cd /home/ugur/Documents/designs/adriatech/products/adriatec-mcp-bridge
git push -u origin main
```

Authenticate using GitHub's supported HTTPS credential flow or SSH key. Never put a personal access token in the remote URL, command history or repository files.

## Public release gate

Do not switch the repository to Public until:
- the rights holder and commercial-license wording have been reviewed;
- the dependency and third-party license notices have been checked;
- an independent security review has examined the filesystem allowlist and threat model;
- integration has been tested against a fresh, non-maintainer OpenAI Platform tunnel and a supported ChatGPT workspace;
- installer and upgrade behaviour are documented.