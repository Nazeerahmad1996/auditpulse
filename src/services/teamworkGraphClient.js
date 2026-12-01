import api from '@forge/api';

const USER_WORK_ITEMS_QUERY = `
  query auditpulse_userWorkItems($userId: ID!) {
    atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
      edges {
        node {
          ... on JiraWorkItem {
            id
            key
            summary
            status {
              name
            }
          }
        }
      }
    }
  }
`;

const PAGE_CONTRIBUTORS_QUERY = `
  query auditpulse_pageContributors($pageId: ID!) {
    confluencePageContributors(id: $pageId, first: 10) {
      edges {
        node {
          ... on AtlassianUser {
            id
            accountId
            name
          }
        }
      }
    }
  }
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTeamworkGraphQuery(query, variables, operationName, attempt = 0) {
  const client = api.asUser();
  if (typeof client.requestTeamworkGraph !== 'function') {
    return {
      ok: false,
      data: null,
      warning: 'Teamwork Graph is unavailable on this site.'
    };
  }

  let res;
  try {
    res = await client.requestTeamworkGraph(query, variables, operationName);
  } catch {
    if (attempt < 1) {
      await sleep(250 + Math.floor(Math.random() * 200));
      return runTeamworkGraphQuery(query, variables, operationName, attempt + 1);
    }
    return {
      ok: false,
      data: null,
      warning: 'Could not load links from Teamwork Graph.'
    };
  }

  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (!res.ok) {
    if ((res.status === 429 || res.status >= 500) && attempt < 1) {
      await sleep(300 + Math.floor(Math.random() * 250));
      return runTeamworkGraphQuery(query, variables, operationName, attempt + 1);
    }
    return {
      ok: false,
      data: null,
      warning: `Teamwork Graph request failed (${res.status}).`
    };
  }

  const hasErrors = Array.isArray(body?.errors) && body.errors.length > 0;
  const data = body?.data || null;

  if (hasErrors && !data) {
    const firstMsg = String(body.errors[0]?.message || '');
    if (
      (firstMsg.includes('RATE_LIMIT') || firstMsg.includes('not permitted')) &&
      attempt < 1
    ) {
      await sleep(300 + Math.floor(Math.random() * 250));
      return runTeamworkGraphQuery(query, variables, operationName, attempt + 1);
    }
    return {
      ok: false,
      data: null,
      warning: 'Could not load links from Teamwork Graph.'
    };
  }

  return {
    ok: true,
    data,
    warning: hasErrors ? 'Some Teamwork Graph nodes were skipped.' : null
  };
}

export async function enrichChainsWithTeamworkGraph({ cloudId, accountId, chains }) {
  const result = {
    available: false,
    indexedIssueKeys: new Set(),
    contributorsByPageId: new Map(),
    warning: null
  };

  if (!Array.isArray(chains) || chains.length === 0) {
    return result;
  }

  const tasks = [];

  if (typeof accountId === 'string' && accountId.trim() && accountId !== 'unknown') {
    const userAri = `ari:cloud:identity::user/${accountId.trim()}`;
    tasks.push(
      runTeamworkGraphQuery(
        USER_WORK_ITEMS_QUERY,
        { userId: userAri },
        'auditpulse_userWorkItems'
      ).then((res) => {
        if (res.ok) {
          result.available = true;
          const edges = res.data?.atlassianUserAssignedJiraWorkItems?.edges || [];
          for (const edge of edges) {
            const key = edge?.node?.key;
            if (key) {
              result.indexedIssueKeys.add(key);
            }
          }
        } else if (!result.warning && res.warning) {
          result.warning = res.warning;
        }
      })
    );
  }

  if (typeof cloudId === 'string' && cloudId.trim()) {
    const cleanCloudId = cloudId.trim();
    const uniquePageIds = Array.from(
      new Set(
        chains
          .map((c) => (c.policy?.pageId ? String(c.policy.pageId).trim() : ''))
          .filter((id) => /^\d+$/.test(id))
      )
    );

    for (const pageId of uniquePageIds) {
      const pageAri = `ari:cloud:confluence:${cleanCloudId}:page/${pageId}`;
      tasks.push(
        runTeamworkGraphQuery(
          PAGE_CONTRIBUTORS_QUERY,
          { pageId: pageAri },
          'auditpulse_pageContributors'
        ).then((res) => {
          if (res.ok) {
            result.available = true;
            const edges = res.data?.confluencePageContributors?.edges || [];
            const names = edges
              .map((edge) => edge?.node?.name)
              .filter(Boolean);
            if (names.length > 0) {
              result.contributorsByPageId.set(pageId, Array.from(new Set(names)));
            }
          } else if (!result.warning && res.warning) {
            result.warning = res.warning;
          }
        })
      );
    }
  }

  await Promise.allSettled(tasks);
  return result;
}
