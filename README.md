# DeepSeek Balance

Shows the balance for the DeepSeek account in BB Provider Usage. Select a machine
and refresh the panel to update the balance. Amounts appear in the provider
badge in the currency reported by DeepSeek.

No API key is required when DeepSeek Harness is signed in to a DeepSeek account
on the host: the plugin reads the local DSH account token from
`~/.dsh/.credentials.yaml` and sends it as `x-dsh-auth-token` only to the
official [DeepSeek balance API](https://api-docs.deepseek.com/api/get-user-balance/).
It falls back to the local DSH `DEEPSEEK_API_KEY`, then to BB's global
`DEEPSEEK_API_KEY` environment variable when present. The plugin returns the
reported balance and currency to BB. It runs on demand through the panel's
existing refresh and cache.

The row is reported only on a machine where DeepSeek is actually set up:
DSH credentials in `~/.dsh/.credentials.yaml` or a stored OpenCode DeepSeek
credential (`opencode auth list`). Machines that merely inherit the global key
from BB's environment are skipped, so a freshly connected host does not show the
balance of an account it never uses.
