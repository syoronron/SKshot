---
description: 型チェック・Lint・テストをまとめて実行し、失敗を修正する
allowed-tools: Bash(npx tsc:*), Bash(npm run:*), Bash(npm test:*), Read, Edit
---

以下を順に実行し、失敗があれば原因を特定して修正してください。全て通るまで繰り返します。

1. `npx tsc --noEmit`
2. `npm run lint`
3. `npm test`

最後に各ステップの結果（成功/失敗と修正内容）を簡潔に報告してください。
