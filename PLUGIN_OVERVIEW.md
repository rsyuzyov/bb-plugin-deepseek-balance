## What you get

The DeepSeek row shows the available API balance in the currency reported by DeepSeek. Use the machine selector and refresh button in Provider Usage to read it on demand. A zero balance and a failed request display different states.

## Setup

Add `DEEPSEEK_API_KEY` under BB’s global Environment variables. Open Provider Usage in BB’s plugin settings or from the sidebar footer.

The key is global to BB, so the row appears only on machines where DeepSeek is actually set up: DSH credentials in `~/.dsh/.credentials.yaml` or a stored OpenCode DeepSeek credential (`opencode auth list`). A newly connected host that merely inherits the key does not show the row.

## Requirements

The selected machine needs Node.js 18 or later and network access to the [DeepSeek balance API](https://api-docs.deepseek.com/api/get-user-balance/). The plugin uses a short-lived terminal on that machine to read the key from BB’s environment and request the balance. The panel receives the amount and currency.
