---
name: deepseek-balance
description: Inspect DeepSeek's API balance in BB Provider Usage.
---

DeepSeek Balance shows the API account balance in Provider Usage. Choose a
connected machine and press Refresh. Without an API key it uses the local DSH
account sign-in token from `~/.dsh/.credentials.yaml`; otherwise it falls back
to the local DSH `DEEPSEEK_API_KEY` or the global BB `DEEPSEEK_API_KEY`. Keep
keys and tokens out of commands and chat.

For debugging, list the plugin's discoverable RPC methods with
`bb plugin rpc list deepseek-balance`. Its resource calls return monetary
balances in the provider badge and ordinary Provider Usage errors if the query
failed.
