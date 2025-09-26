import fetch from "node-fetch";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN; // export GITHUB_TOKEN="seu_token"
const USER = process.argv[2]; // exemplo: node fork-commits.js fabriciofx

if (!GITHUB_TOKEN) {
  console.error("❌ Defina a variável de ambiente GITHUB_TOKEN");
  process.exit(1);
}

if (!USER) {
  console.error("❌ Passe o login do usuário como argumento (ex: node fork-commits.js octocat)");
  process.exit(1);
}

const query = `
query($login: String!, $after: String, $id: ID) {
  user(login: $login) {
    id
    repositories(first: 100, after: $after, isFork: true, privacy: PUBLIC) {
      nodes {
        name
        url
        parent {
          nameWithOwner
          url
        }
        defaultBranchRef {
          target {
            ... on Commit {
              history(author: {id: $id}) {
                totalCount
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
}
`;

async function fetchForkCommits() {
  let hasNextPage = true;
  let cursor = null;
  let totalCommits = 0;

  // Primeiro request para obter o ID do usuário
  const resUser = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${GITHUB_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: `query($login: String!) { user(login: $login) { id } }`,
      variables: { login: USER },
    }),
  });
  const userData = await resUser.json();
  const userId = userData.data.user.id;

  console.log(`🔎 Buscando forks do usuário "${USER}" (id=${userId})...\n`);

  while (hasNextPage) {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        Authorization: `bearer ${GITHUB_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        variables: { login: USER, after: cursor, id: userId },
      }),
    });

    const json = await res.json();

    if (!json.data?.user) {
      console.error("❌ Erro na resposta da API:", JSON.stringify(json, null, 2));
      return;
    }

    const repos = json.data.user.repositories.nodes;
    for (const repo of repos) {
      const count = repo.defaultBranchRef?.target?.history?.totalCount || 0;
      totalCommits += count;

      console.log(
        `📂 ${repo.name} (fork de ${repo.parent?.nameWithOwner || "?"}) → ${count} commits`
      );
    }

    hasNextPage = json.data.user.repositories.pageInfo.hasNextPage;
    cursor = json.data.user.repositories.pageInfo.endCursor;
  }

  console.log(`\n✅ Total de commits nos forks: ${totalCommits}`);
}

fetchForkCommits().catch(console.error);
