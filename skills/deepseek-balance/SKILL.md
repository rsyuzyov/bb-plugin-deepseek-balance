---
name: deepseek-balance
description: Inspect DeepSeek's API balance in BB Provider Usage.
---

DeepSeek Balance shows the API account balance in Provider Usage. Choose a
connected machine and press Refresh. It uses the global BB machine environment
variable `DEEPSEEK_API_KEY`. Check presence through masked BB settings and keep
the key out of commands and chat.

For debugging, list the plugin's discoverable RPC methods with
`bb plugin rpc list deepseek-balance`. Its resource calls return monetary
balances in the provider badge and ordinary Provider Usage errors if the query
failed.
