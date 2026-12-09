# DeepSeek Balance

Shows the balance for the DeepSeek Harness API account in BB Provider Usage.
Select a machine and refresh the panel to update the balance. Amounts appear in
the provider badge in the currency reported by DeepSeek.

Set `DEEPSEEK_API_KEY` in BB's global Environment variables. The short-lived
balance query runs on the selected host with that environment and sends the
key only to the official [DeepSeek balance API](https://api-docs.deepseek.com/api/get-user-balance/).
The plugin returns the reported balance and currency to BB. It runs on demand
through the panel's existing refresh and cache.

The key is global to BB, so the row is reported only on a machine where
DeepSeek is actually set up: DSH credentials in `~/.dsh/.credentials.yaml` or a
stored OpenCode DeepSeek credential (`opencode auth list`). Machines that merely
inherit the key from BB's global environment are skipped, so a freshly connected
host does not show the balance of an account it never uses.
