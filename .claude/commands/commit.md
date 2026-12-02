---
description: 現在の変更を確認し Conventional Commits 形式でコミットする
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git add:*), Bash(git commit:*), Bash(git log:*)
argument-hint: "[補足メッセージ]"
---

## 現在の状態

- status: !`git status --short`
- diff: !`git diff HEAD --stat`
- 直近のコミット: !`git log --oneline -5`

## 指示

上記の変更内容を確認し、Conventional Commits 形式（`feat:`/`fix:`/`refactor:`/`docs:`/`test:`/`chore:`）で
適切な粒度のコミットを作成してください。秘密情報が含まれていないか確認すること。push はしないこと。

補足: $ARGUMENTS
