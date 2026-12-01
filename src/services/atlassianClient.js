import api, { route } from '@forge/api';

export function isForgeAuthError(err) {
  if (!err) return false;
  const code = err.code || err.statusCode || err.status;
  const msg = String(err.message || '');
  return (
    code === 401 ||
    code === 'NEEDS_AUTHENTICATION_ERR' ||
    msg.includes('NEEDS_AUTHENTICATION_ERR')
  );
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function buildAdfParagraph(text) {
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: String(text || '') }]
      }
    ]
  };
}

function resolveConfluencePageUrl(page, fallbackBaseUrl) {
  const webui = page?._links?.webui || '';
  const linkBase = (page?._links?.base || '').replace(/\/+$/, '');

  if (linkBase && webui) {
    return `${linkBase}${webui.startsWith('/') ? '' : '/'}${webui}`;
  }
  if (fallbackBaseUrl) {
    const cleanBase = fallbackBaseUrl.replace(/\/+$/, '');
    if (webui) {
      return `${cleanBase}/wiki${webui.startsWith('/') ? '' : '/'}${webui}`;
    }
    if (page?.id) {
      return `${cleanBase}/wiki/pages/${page.id}`;
    }
  }
  return null;
}

export async function getCurrentUser() {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`, {
    headers: { Accept: 'application/json' }
  });
  if (res.status === 401) {
    const err = new Error('Jira user consent required');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch current Jira user (${res.status})`);
  }
  const data = await parseJsonSafe(res);
  return {
    accountId: data?.accountId || 'unknown',
    displayName: data?.displayName || 'Workspace User',
    emailAddress: data?.emailAddress || null
  };
}

export async function getSiteInfo() {
  const res = await api.asUser().requestJira(route`/rest/api/3/serverInfo`, {
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    return { baseUrl: '' };
  }
  const data = await parseJsonSafe(res);
  return {
    baseUrl: (data?.baseUrl || '').replace(/\/+$/, '')
  };
}

export async function listJiraProjects() {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/project/search?maxResults=25&orderBy=name`,
    { headers: { Accept: 'application/json' } }
  );
  if (res.status === 401) {
    const err = new Error('Jira authorization required');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Failed to list Jira projects (${res.status})`);
  }
  const data = await parseJsonSafe(res);
  return (data?.values || []).map((project) => ({
    id: project.id,
    key: project.key,
    name: project.name
  }));
}

export async function getDefaultIssueTypeId(projectKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch issue types for project ${projectKey} (${res.status})`);
  }
  const data = await parseJsonSafe(res);
  const issueTypes = data?.issueTypes || data?.values || [];
  const standardTypes = issueTypes.filter(
    (t) => !t.subtask && (t.hierarchyLevel === 0 || t.hierarchyLevel === undefined)
  );
  const pool = standardTypes.length > 0 ? standardTypes : issueTypes.filter((t) => !t.subtask);

  const byName = (name) => pool.find((t) => t.name?.toLowerCase() === name);
  const preferred = byName('task') || byName('story') || byName('bug') || pool[0];

  if (!preferred?.id) {
    throw new Error(`No creatable issue type found for project ${projectKey}`);
  }
  return preferred.id;
}

export async function createJiraIssue({
  projectKey,
  issueTypeId,
  summary,
  description,
  labels,
  assigneeAccountId
}) {
  const baseFields = {
    project: { key: projectKey },
    issuetype: { id: issueTypeId },
    summary,
    description: buildAdfParagraph(description),
    labels: labels || []
  };

  const hasValidAssignee = Boolean(assigneeAccountId && assigneeAccountId !== 'unknown');
  const fields = hasValidAssignee
    ? { ...baseFields, assignee: { accountId: assigneeAccountId } }
    : baseFields;

  let assigned = hasValidAssignee;
  let res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields })
  });

  if (res.status === 400 && hasValidAssignee) {
    assigned = false;
    res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ fields: baseFields })
    });
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const detail = data?.errorMessages?.join('; ') || JSON.stringify(data?.errors || data);
    throw new Error(`Failed to create Jira issue (${res.status}): ${detail}`);
  }

  return {
    id: data.id,
    key: data.key,
    assigned
  };
}

export async function addJiraRemoteLink({ issueKey, url, title, globalId }) {
  if (!issueKey || !url || !/^https?:\/\//i.test(url)) {
    return { ok: false, skipped: true };
  }

  const body = {
    object: {
      url,
      title: title || 'Linked Confluence Policy'
    }
  };
  if (globalId) {
    body.globalId = globalId;
  }

  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const data = await parseJsonSafe(res);
  return { ok: true, data };
}

export async function addJiraComment({ issueKey, text }) {
  if (!issueKey || !text) return { ok: false, error: 'Missing issueKey or text' };

  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      body: buildAdfParagraph(text)
    })
  });

  if (!res.ok) {
    const data = await parseJsonSafe(res);
    return {
      ok: false,
      error: `Jira comment failed (${res.status}): ${JSON.stringify(data)}`
    };
  }
  return { ok: true };
}

export async function setJiraIssueProperty(issueKey, propertyKey, value, { useApp = false } = {}) {
  if (!issueKey || !propertyKey) return { ok: false };
  try {
    const client = useApp ? api.asApp() : api.asUser();
    const res = await client.requestJira(
      route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`,
      {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(value)
      }
    );
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function deleteJiraIssueProperty(issueKey, propertyKey) {
  if (!issueKey || !propertyKey) return { ok: false };
  try {
    const res = await api.asUser().requestJira(
      route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`,
      {
        method: 'DELETE',
        headers: { Accept: 'application/json' }
      }
    );
    return { ok: res.ok || res.status === 404, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function searchAuditPulseIssueProperties(
  propertyKey = 'auditpulse_chain',
  { allowAppFallback = false } = {}
) {
  const jql = 'labels = "auditpulse-demo" ORDER BY created DESC';
  let res;

  try {
    res = await api.asUser().requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&maxResults=25&fields=summary,status,assignee,updated,labels,project&properties=${propertyKey}`,
      { headers: { Accept: 'application/json' } }
    );
  } catch {
    if (!allowAppFallback) return [];
    res = null;
  }

  if ((!res || res.status === 401) && allowAppFallback) {
    try {
      res = await api.asApp().requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&maxResults=25&fields=summary,status,assignee,updated,labels,project&properties=${propertyKey}`,
        { headers: { Accept: 'application/json' } }
      );
    } catch {
      return [];
    }
  }

  if (!res || !res.ok) {
    return [];
  }

  const data = await parseJsonSafe(res);
  const issues = Array.isArray(data?.issues) ? data.issues : [];
  return issues
    .map((issue) => ({
      id: issue.id,
      key: issue.key,
      projectKey: issue.fields?.project?.key || null,
      projectName: issue.fields?.project?.name || null,
      summary: issue.fields?.summary || issue.key,
      status: issue.fields?.status?.name || 'Unknown',
      assignee: issue.fields?.assignee?.displayName || 'Unassigned',
      updated: issue.fields?.updated || null,
      property: issue.properties?.[propertyKey] || null
    }))
    .filter((item) => item.property && typeof item.property === 'object');
}

export async function getJiraIssue(issueKey, { allowAppFallback = false } = {}) {
  let res;
  let authFallback = false;

  try {
    res = await api.asUser().requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,assignee,updated,labels`,
      { headers: { Accept: 'application/json' } }
    );
  } catch {
    if (!allowAppFallback) return null;
    res = null;
  }

  if ((!res || res.status === 401) && allowAppFallback) {
    try {
      res = await api.asApp().requestJira(
        route`/rest/api/3/issue/${issueKey}?fields=summary,status,assignee,updated,labels`,
        { headers: { Accept: 'application/json' } }
      );
      authFallback = true;
    } catch {
      return null;
    }
  }

  if (!res || !res.ok) {
    return null;
  }
  const data = await parseJsonSafe(res);
  return {
    id: data?.id || null,
    key: data?.key || issueKey,
    summary: data?.fields?.summary || issueKey,
    status: data?.fields?.status?.name || 'Unknown',
    statusCategory: data?.fields?.status?.statusCategory?.key || 'indeterminate',
    assignee: data?.fields?.assignee?.displayName || 'Unassigned',
    updated: data?.fields?.updated || null,
    labels: data?.fields?.labels || [],
    authFallback
  };
}

export async function listConfluenceSpaces() {
  const res = await api.asUser().requestConfluence(
    route`/wiki/api/v2/spaces?limit=25&type=global`,
    { headers: { Accept: 'application/json' } }
  );
  if (res.status === 401) {
    const err = new Error('Confluence authorization required');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Failed to list Confluence spaces (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await parseJsonSafe(res);
  let spaces = data?.results || [];

  if (spaces.length === 0) {
    const fallbackRes = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=25`, {
      headers: { Accept: 'application/json' }
    });
    if (fallbackRes.ok) {
      const fallbackData = await parseJsonSafe(fallbackRes);
      spaces = fallbackData?.results || [];
    }
  }

  return spaces.map((space) => ({
    id: String(space.id),
    key: space.key,
    name: space.name
  }));
}

export async function findOrCreateConfluencePage({ spaceId, title, htmlBody, baseUrl }) {
  const normalizedSpaceId = String(spaceId || '').trim();
  if (!/^\d+$/.test(normalizedSpaceId)) {
    throw new Error(`Invalid Confluence numeric spaceId: "${spaceId}"`);
  }

  const lookupRes = await api.asUser().requestConfluence(
    route`/wiki/api/v2/spaces/${normalizedSpaceId}/pages?title=${title}&status=current&limit=5`,
    { headers: { Accept: 'application/json' } }
  );

  if (lookupRes.ok) {
    const lookupData = await parseJsonSafe(lookupRes);
    const existing = (lookupData?.results || []).find((p) => p.title === title);
    if (existing) {
      return {
        id: String(existing.id),
        title: existing.title,
        url: resolveConfluencePageUrl(existing, baseUrl),
        reused: true
      };
    }
  }

  const createRes = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      spaceId: normalizedSpaceId,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: htmlBody
      }
    })
  });

  const created = await parseJsonSafe(createRes);
  if (!createRes.ok) {
    throw new Error(
      `Failed to create Confluence page "${title}" (${createRes.status}): ${JSON.stringify(created)}`
    );
  }

  return {
    id: String(created.id),
    title: created.title || title,
    url: resolveConfluencePageUrl(created, baseUrl),
    reused: false
  };
}
